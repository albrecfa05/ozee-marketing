<?php
// Verbindungen (ab 1.4): Posteingang per IMAP, Google-Kalender-Import, Benachrichtigungen,
// Release-Autopilot, Website-Feed und das Protokoll „Was lief automatisch?“.

// =====================================================================
// Geheimnisse (Postfach-Passwörter) verschlüsselt ablegen
// =====================================================================
function oz_schluessel(): string {
    $c = oz_config();
    return hash('sha256', 'ozee-hq|' . ($c['cron_token'] ?? '') . '|' . ($c['db_name'] ?? $c['db_file'] ?? ''), true);
}
function geheim_zu(string $klar): string {
    if ($klar === '') return '';
    if (function_exists('openssl_encrypt')) {
        $iv = random_bytes(12); $tag = '';
        $c = openssl_encrypt($klar, 'aes-256-gcm', oz_schluessel(), OPENSSL_RAW_DATA, $iv, $tag);
        if ($c !== false) return 'v1:' . base64_encode($iv . $tag . $c);
    }
    return 'v0:' . base64_encode($klar);
}
function geheim_auf(string $s): string {
    if (str_starts_with($s, 'v1:')) {
        $b = base64_decode(substr($s, 3));
        $k = openssl_decrypt(substr($b, 28), 'aes-256-gcm', oz_schluessel(), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16));
        if ($k === false) throw new RuntimeException('Gespeichertes Passwort lässt sich nicht entschlüsseln – bitte neu eintragen.');
        return $k;
    }
    if (str_starts_with($s, 'v0:')) return (string)base64_decode(substr($s, 3));
    return $s;
}

// =====================================================================
// Protokoll & Benachrichtigungen
// =====================================================================
function protokoll(string $thema, string $text, string $link = ''): void {
    try {
        q('INSERT INTO ' . t('protokoll') . ' (zeit, thema, text, link) VALUES (?,?,?,?)', [now_db(), substr($thema, 0, 24), mb_substr($text, 0, 500), substr($link, 0, 255)]);
        if (random_int(1, 40) === 1) q('DELETE FROM ' . t('protokoll') . ' WHERE zeit < ?', [date('Y-m-d H:i:s', strtotime('-120 days'))]);
    } catch (Throwable $e) { /* Protokoll darf nie stören */ }
}

const PUSH_THEMEN = [
    'mail_wichtig' => 'Wichtige Mails (Booking, Labels, Kuratoren, bekannte Kontakte)',
    'release' => 'Release-Tag & Autopilot',
    'kalender' => 'Neue Auftritte aus dem Kalender',
    'fan' => 'Neue Fans',
    'followup' => 'Fällige Follow-ups (morgens, gesammelt)',
    'fehler' => 'Wenn eine Verbindung nicht mehr klappt',
];

function http_senden(string $url, string $body, array $headers): void {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => $headers, CURLOPT_USERAGENT => 'Ozee-HQ/' . OZ_VERSION]);
    $r = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($r === false) throw new RuntimeException('Benachrichtigung nicht zugestellt: ' . $err);
    if ($code >= 400) throw new RuntimeException("Benachrichtigung abgelehnt (HTTP $code)");
}

/** Schickt eine Nachricht an ntfy (Push aufs Handy), Discord oder einen Webhook (Make, Zapier …). */
function push_senden(string $titel, string $text = '', string $link = '', ?array $cfg = null): void {
    $url = trim((string)($cfg['url'] ?? setting('push_url')));
    if ($url === '') return;
    if (!preg_match('~^https://~i', $url)) throw new RuntimeException('Die Adresse muss mit https:// beginnen.');
    $art = $cfg['art'] ?? setting('push_art', 'ntfy');
    if ($art === 'ntfy') {
        $p = parse_url($url);
        $topic = trim((string)($p['path'] ?? ''), '/');
        if ($topic === '') throw new RuntimeException('Bei ntfy gehört das Thema in die Adresse, z. B. https://ntfy.sh/ozee-hq-x7k2');
        $msg = ['topic' => $topic, 'title' => $titel, 'message' => $text !== '' ? $text : $titel, 'tags' => ['musical_note']];
        if ($link !== '') $msg['click'] = $link;
        http_senden($p['scheme'] . '://' . $p['host'] . (isset($p['port']) ? ':' . $p['port'] : ''), json_encode($msg, JSON_UNESCAPED_UNICODE), ['Content-Type: application/json']);
    } elseif ($art === 'discord') {
        $c = '**' . $titel . '**' . ($text !== '' ? "\n" . $text : '') . ($link !== '' ? "\n" . $link : '');
        http_senden($url, json_encode(['content' => mb_substr($c, 0, 1900), 'username' => setting('kuenstler', 'Ozee') . ' HQ'], JSON_UNESCAPED_UNICODE), ['Content-Type: application/json']);
    } else {
        http_senden($url, json_encode(['titel' => $titel, 'text' => $text, 'link' => $link, 'zeit' => date('c'), 'kuenstler' => setting('kuenstler', 'Ozee'),
            'content' => $titel . ($text !== '' ? "\n" . $text : '')], JSON_UNESCAPED_UNICODE), ['Content-Type: application/json']);
    }
}

function benachrichtigen(string $thema, string $titel, string $text = '', string $link = ''): void {
    protokoll($thema, $titel . ($text !== '' ? ' – ' . $text : ''), $link);
    if (trim((string)setting('push_url')) === '') return;
    $an = array_filter(explode(',', (string)setting('push_themen', 'mail_wichtig,release,kalender,fehler')));
    if (!in_array($thema, $an, true)) return;
    try { push_senden($titel, $text, $link); }
    catch (Throwable $e) { protokoll('fehler', 'Benachrichtigung: ' . $e->getMessage()); }
}

/** Fehler einer Verbindung nur einmal pro Tag melden statt bei jedem Abruf. */
function verbindung_fehler(string $wer, string $msg): void {
    $k = 'fehler_gemeldet_' . substr(md5($wer), 0, 10);
    if (meta_get($k) === date('Y-m-d')) return;
    meta_set($k, date('Y-m-d'));
    benachrichtigen('fehler', $wer . ' klappt gerade nicht', $msg, base_url() . '/#/verbindungen');
}

// =====================================================================
// IMAP – eigener schlanker Client (braucht keine PHP-imap-Erweiterung)
// =====================================================================
final class ImapVerbindung {
    private $s;
    private int $n = 0;

    public function __construct(string $host, int $port = 993, int $timeout = 20) {
        $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'SNI_enabled' => true, 'peer_name' => $host]]);
        $ziel = ($port === 143 ? 'tcp://' : 'ssl://') . $host . ':' . $port;
        $this->s = @stream_socket_client($ziel, $errno, $errstr, $timeout, STREAM_CLIENT_CONNECT, $ctx);
        if (!$this->s) throw new RuntimeException("Keine Verbindung zu $host:$port" . ($errstr ? " ($errstr)" : '') . '.');
        stream_set_timeout($this->s, $timeout);
        $gruss = $this->zeile();
        if (!preg_match('/^\* (OK|PREAUTH)/i', $gruss)) throw new RuntimeException('Unerwartete Antwort vom Mailserver.');
        if ($port === 143) throw new RuntimeException('Bitte Port 993 (verschlüsselt) verwenden.');
    }
    private function zeile(): string {
        $l = fgets($this->s, 65536);
        if ($l === false) {
            $m = stream_get_meta_data($this->s);
            throw new RuntimeException(!empty($m['timed_out']) ? 'Der Mailserver antwortet nicht (Zeitüberschreitung).' : 'Verbindung zum Mailserver abgebrochen.');
        }
        return $l;
    }
    private function lesen(int $n): string {
        $d = '';
        while (strlen($d) < $n) {
            $c = fread($this->s, min(65536, $n - strlen($d)));
            if ($c === false || ($c === '' && feof($this->s))) throw new RuntimeException('Verbindung zum Mailserver abgebrochen.');
            if ($c === '') { $m = stream_get_meta_data($this->s); if (!empty($m['timed_out'])) throw new RuntimeException('Der Mailserver antwortet nicht (Zeitüberschreitung).'); }
            $d .= $c;
        }
        return $d;
    }
    /** Schickt einen Befehl; liefert die ungetaggten Antworten als ['text' => …, 'lit' => [Literale]]. */
    public function befehl(string $cmd): array {
        $tag = 'Z' . (++$this->n);
        if (fwrite($this->s, "$tag $cmd\r\n") === false) throw new RuntimeException('Senden an den Mailserver fehlgeschlagen.');
        $antworten = [];
        while (true) {
            $l = $this->zeile(); $text = ''; $lit = [];
            while (preg_match('/\{(\d+)\}\r?\n$/', $l, $m)) {
                $text .= $l; $lit[] = $this->lesen((int)$m[1]); $l = $this->zeile();
            }
            $text .= $l;
            if (str_starts_with($text, $tag . ' ')) {
                if (!preg_match('/^' . $tag . ' OK/i', $text)) {
                    $msg = trim(substr($text, strlen($tag) + 1));
                    if (preg_match('/AUTHENTICATIONFAILED|Invalid credentials|LOGIN failed|authentication failed|Application-specific password/i', $msg))
                        throw new RuntimeException('Anmeldung abgelehnt – Benutzer/Passwort prüfen. Bei Gmail braucht es ein App-Passwort.');
                    throw new RuntimeException('Mailserver: ' . mb_substr(preg_replace('/^(NO|BAD)\s*/i', '', $msg), 0, 200));
                }
                return $antworten;
            }
            $antworten[] = ['text' => $text, 'lit' => $lit];
        }
    }
    public function abmelden(): void { try { $this->befehl('LOGOUT'); } catch (Throwable $e) { } @fclose($this->s); }
}
function imap_q(string $s): string { return '"' . str_replace(['\\', '"'], ['\\\\', '\\"'], $s) . '"'; }

// ---------- MIME ----------
function zu_utf8(string $s, string $cs = 'UTF-8'): string {
    $cs = strtoupper(trim($cs ?: 'UTF-8', "\"' "));
    if ($cs === '' || in_array($cs, ['UTF-8', 'UTF8', 'US-ASCII', 'ASCII'], true)) {
        return mb_check_encoding($s, 'UTF-8') ? $s : mb_convert_encoding($s, 'UTF-8', 'Windows-1252');
    }
    if (in_array($cs, ['ISO-8859-1', 'LATIN1', 'CP1252', 'WINDOWS-1252'], true)) $cs = 'Windows-1252';
    try { $r = mb_convert_encoding($s, 'UTF-8', $cs); }
    catch (Throwable $e) { $r = function_exists('iconv') ? @iconv($cs, 'UTF-8//IGNORE', $s) : false; if ($r === false) $r = mb_convert_encoding($s, 'UTF-8', 'Windows-1252'); }
    return mb_scrub((string)$r, 'UTF-8');
}
function kopf_dekodieren(string $s): string {
    $s = preg_replace('/(=\?[^?]+\?[BbQq]\?[^?]*\?=)\s+(?==\?)/', '$1', $s);
    $s = preg_replace_callback('/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/', function ($m) {
        $cs = preg_replace('/\*.*$/', '', $m[1]);
        $d = strtoupper($m[2]) === 'B' ? base64_decode($m[3]) : quoted_printable_decode(str_replace('_', ' ', $m[3]));
        return "\x01" . base64_encode(zu_utf8((string)$d, $cs)) . "\x02";
    }, $s);
    $s = zu_utf8($s);
    return trim(preg_replace_callback('/\x01([^\x02]*)\x02/', fn($m) => base64_decode($m[1]), $s));
}
function mime_teilen(string $raw): array {
    $pos = strpos($raw, "\r\n\r\n"); $sep = 4;
    $pos2 = strpos($raw, "\n\n");
    if ($pos === false || ($pos2 !== false && $pos2 < $pos)) { $pos = $pos2; $sep = 2; }
    if (str_starts_with($raw, "\r\n")) { $pos = 0; $sep = 2; }
    if ($pos === false) return [[], $raw];
    $kopf = preg_replace('/\r?\n[ \t]+/', ' ', substr($raw, 0, $pos));
    $h = [];
    foreach (preg_split('/\r?\n/', $kopf) as $z) {
        if (!str_contains($z, ':')) continue;
        [$k, $v] = explode(':', $z, 2);
        $k = strtolower(trim($k));
        if (!isset($h[$k])) $h[$k] = trim($v);
    }
    return [$h, (string)substr($raw, $pos + $sep)];
}
function mime_param(string $wert, string $name): string {
    if (preg_match('/;\s*' . preg_quote($name, '/') . '\s*=\s*(?:"([^"]*)"|([^;\s]+))/i', $wert, $m)) return $m[1] !== '' ? $m[1] : ($m[2] ?? '');
    if (preg_match('/;\s*' . preg_quote($name, '/') . '\*(?:0\*?)?\s*=\s*(?:"([^"]*)"|([^;\s]+))/i', $wert, $m)) return rawurldecode(preg_replace("/^[^']*'[^']*'/", '', $m[1] !== '' ? $m[1] : ($m[2] ?? '')));
    return '';
}
function mime_inhalt(array $h, string $body, array &$erg, int $tiefe = 0): void {
    if ($tiefe > 6) return;
    $ct = $h['content-type'] ?? 'text/plain';
    $typ = strtolower(trim(explode(';', $ct)[0])) ?: 'text/plain';
    $disp = strtolower($h['content-disposition'] ?? '');
    $datei = mime_param($disp, 'filename') ?: mime_param($ct, 'name');
    if (str_starts_with($disp, 'attachment') || ($datei !== '' && !str_starts_with($typ, 'multipart/'))) { $erg['anhaenge']++; return; }
    if (str_starts_with($typ, 'multipart/')) {
        $b = mime_param($ct, 'boundary');
        if ($b === '') return;
        $teile = explode('--' . $b, $body);
        array_shift($teile);
        foreach ($teile as $teil) {
            if (str_starts_with($teil, '--')) break;
            $teil = preg_replace('/^[ \t]*\r?\n/', '', $teil);
            [$th, $tb] = mime_teilen($teil);
            mime_inhalt($th, $tb, $erg, $tiefe + 1);
        }
        return;
    }
    if ($typ === 'message/rfc822') { [$th, $tb] = mime_teilen($body); mime_inhalt($th, $tb, $erg, $tiefe + 1); return; }
    if ($typ !== 'text/plain' && $typ !== 'text/html') { $erg['anhaenge']++; return; }
    $text = $body;
    $enc = strtolower(trim($h['content-transfer-encoding'] ?? ''));
    if ($enc === 'base64') $text = (string)base64_decode(preg_replace('/[^A-Za-z0-9+\/=]/', '', $text));
    elseif ($enc === 'quoted-printable') $text = quoted_printable_decode($text);
    $text = zu_utf8($text, mime_param($ct, 'charset') ?: 'UTF-8');
    $k = $typ === 'text/html' ? 'html' : 'plain';
    if ($erg[$k] === '') $erg[$k] = $text;
}
function html_zu_text(string $html): string {
    $html = preg_replace('~<(script|style|head)\b.*?</\1>~is', '', $html);
    $html = preg_replace('~<a\b[^>]*href=["\'](https?://[^"\']+)["\'][^>]*>(.*?)</a>~is', '$2 ($1)', $html);
    $html = preg_replace('~<(br|/p|/div|/tr|/h[1-6]|li|/li|/table)\b[^>]*>~i', "\n", $html);
    $t = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $t = preg_replace('/[ \t\x{00A0}]+/u', ' ', $t);
    return trim(preg_replace("/\n\s*\n\s*\n+/", "\n\n", $t));
}
function mail_adresse(string $s): array {
    $s = kopf_dekodieren($s);
    if (preg_match('/^(.*?)<([^>]*)>/', $s, $m)) { $name = trim($m[1], " \t\"'"); $roh = $m[2]; } else { $name = ''; $roh = $s; }
    preg_match('/[^\s<>"\',;:]+@[^\s<>"\',;:]+/', $roh, $mm);
    return [strtolower($mm[0] ?? ''), $name];
}
/** Zerlegt eine Rohmail in die Teile, die der Posteingang braucht. */
function mail_zerlegen(string $raw): array {
    [$h, $body] = mime_teilen($raw);
    $erg = ['plain' => '', 'html' => '', 'anhaenge' => 0];
    mime_inhalt($h, $body, $erg);
    $text = trim($erg['plain']) !== '' ? $erg['plain'] : html_zu_text($erg['html']);
    $text = trim(preg_replace("/\r\n?/", "\n", $text));
    [$von, $vonName] = mail_adresse($h['from'] ?? '');
    $zeit = strtotime((string)($h['date'] ?? '')) ?: time();
    if ($zeit > time() + 86400) $zeit = time();
    return [
        'message_id' => mb_substr(trim((string)($h['message-id'] ?? ''), " <>\t"), 0, 250),
        'von' => mb_substr($von, 0, 190), 'von_name' => mb_substr($vonName, 0, 190),
        'antwort_an' => mb_substr(mail_adresse($h['reply-to'] ?? '')[0], 0, 190),
        'an' => mb_substr(mail_adresse($h['to'] ?? '')[0], 0, 190),
        'betreff' => mb_substr(kopf_dekodieren((string)($h['subject'] ?? '')), 0, 250) ?: '(ohne Betreff)',
        'datum' => date('Y-m-d H:i:s', $zeit),
        'text' => mb_substr($text, 0, 20000),
        'anhaenge' => $erg['anhaenge'],
        'massenmail' => isset($h['list-unsubscribe']) || preg_match('/bulk|list|junk/i', (string)($h['precedence'] ?? '')) || isset($h['list-id']),
        'auto' => preg_match('/auto-(generated|replied)/i', (string)($h['auto-submitted'] ?? '')) === 1,
    ];
}

// ---------- Einordnen ----------
const MAIL_KATEGORIEN = [
    'booking' => ['🎧', 'Booking & Gigs'], 'label' => ['💿', 'Labels & Demos'], 'playlist' => ['🎯', 'Playlists & Kuratoren'],
    'kollab' => ['🤝', 'Collabs & Remixe'], 'presse' => ['📰', 'Presse & Radio'], 'fan' => ['💌', 'Fans'],
    'plattform' => ['🔔', 'Plattformen'], 'newsletter' => ['📨', 'Newsletter'], 'werbung' => ['🚫', 'Promo-Angebote'], 'sonstiges' => ['✉️', 'Sonstiges'],
];
const MAIL_WICHTIG = ['booking', 'label', 'playlist', 'kollab', 'presse', 'fan'];
const KONTAKT_ZU_KATEGORIE = ['label' => 'label', 'kurator' => 'playlist', 'presse' => 'presse', 'dj' => 'kollab', 'artist' => 'kollab', 'produzent' => 'kollab', 'veranstalter' => 'booking'];

function mail_stichworte(): array {
    return [
        'booking' => ['booking', 'gig', 'auftritt', 'line-up', 'lineup', 'set time', 'settime', 'gage', ' fee', 'rider', 'dj-set', 'dj set', 'play at', 'perform', 'festival', 'club night', 'clubnacht', 'veranstaltung', 'event am', 'event on', 'availability', 'verfügbar', 'anfrage für', 'b2b', 'warm up', 'warm-up', 'headline', 'support slot'],
        'label' => ['demo', 'a&r', ' label', 'signing', 'sign the', 'sign your', 'release on our', 'vertrag', 'contract', 'licens', 'lizenz', 'release schedule', 'master', 'royalt', 'distribution deal', 'labelradar', 'records'],
        'playlist' => ['playlist', 'curator', 'kurator', 'submission', 'submithub', 'groover', 'added your track', 'added to', 'hinzugefügt', 'feature your track', 'repost', 'spotify list'],
        'kollab' => ['collab', 'kollab', 'collaboration', 'zusammenarbeit', 'vocal', 'topline', 'co-produc', 'remix', 'stems', 'track together', 'zusammen einen track', 'feature on'],
        'presse' => ['interview', 'blog', 'magazin', 'magazine', 'press', 'presse', 'article', 'artikel', 'premiere', 'radio', 'podcast', 'review', 'rezension'],
        'fan' => ['love your', 'liebe deine', 'dein track', 'your track is', 'fan of', 'großer fan', 'mega track', 'hammer track', 'can you send', 'wo kann ich', 'where can i', 'dein set', 'your set'],
    ];
}
function mail_ist_werbung(string $t): bool {
    $p = 0;
    foreach (['guarantee', 'garantiert', 'promotion package', 'promo package', 'our packages', 'pricing', 'price', 'only $', 'for just', 'per stream', 'organic growth', 'real listeners', 'real streams', 'boost your', 'grow your', 'increase your', 'get more streams', 'monthly listeners', 'campaign starting', 'discount', 'rabatt', 'fiverr', 'whatsapp me', 'promote your music', 'promote your song', 'promote your track', 'paid placement', 'placement fee'] as $w) {
        if (str_contains($t, $w)) $p++;
    }
    if (preg_match('/[$€]\s?\d{2,}|\d{2,}\s?(usd|eur|€|\$)/i', $t)) $p++;
    return $p >= 2;
}
const PLATTFORM_DOMAINS = ['spotify.com', 'distrokid.com', 'tunecore.', 'cdbaby.', 'amuse.io', 'routenote.', 'dittomusic.', 'youtube.com', 'google.com', 'instagram.com', 'facebookmail.com', 'meta.com',
    'tiktok.com', 'soundcloud.com', 'beatport.com', 'apple.com', 'paypal.', 'hostinger.', 'github.com', 'linktr.ee', 'bandcamp.com', 'songkick.com', 'bandsintown.com', 'shazam.com', 'deezer.com', 'amazon.', 'traxsource.com', 'believe.', 'symphonic', 'labelgrid', 'fl-studio', 'image-line.com', 'splice.com', 'native-instruments', 'twitch.tv'];

/** Liefert [kategorie, kontakt_id, bezug, hinweis]. */
function mail_einordnen(array $m): array {
    $von = $m['von']; $domain = substr(strrchr($von, '@') ?: '', 1);
    $text = mb_strtolower($m['betreff'] . "\n" . mb_substr($m['text'], 0, 4000));
    $regeln = json_decode((string)meta_get('mail_regeln', '{}'), true) ?: [];
    $kontakt = $von ? q_one('SELECT id, typ, name FROM ' . t('contacts') . ' WHERE LOWER(email) = ?', [$von]) : null;
    $kat = $regeln['absender:' . $von] ?? ($regeln['domain:' . $domain] ?? null);
    $bezug = null; $hinweis = null;

    // Antwort auf einen Playlist-Pitch?
    if ($von) {
        foreach (q_all('SELECT pi.id, pi.status, pl.name, r.titel FROM ' . t('pitches') . ' pi JOIN ' . t('playlists') . ' pl ON pl.id = pi.playlist_id JOIN ' . t('releases') . " r ON r.id = pi.release_id WHERE pi.status IN ('angefragt','vorgemerkt') AND LOWER(pl.kontakt) LIKE ? ORDER BY pi.id DESC LIMIT 1", ['%' . $von . '%']) as $pi) {
            $bezug = 'pitch:' . $pi['id']; $kat = $kat ?? 'playlist';
            $ja = preg_match('/\b(added|hinzugefügt|aufgenommen|accepted|in (my|the|our) playlist|featured|will add|habe .* hinzugefügt|is live in)\b/i', $text);
            $nein = preg_match('/\b(unfortunately|leider|not a (good )?fit|pass on|decline|passt nicht|nicht passend|not for (us|me)|rejected|abgelehnt)\b/i', $text);
            $hinweis = 'Antwort auf deinen Pitch: „' . $pi['titel'] . '“ für „' . $pi['name'] . '“' . ($ja && !$nein ? ' – klingt nach Zusage 🎉' : ($nein ? ' – klingt nach Absage' : ''));
        }
    }
    if (!$kat && $kontakt) $kat = KONTAKT_ZU_KATEGORIE[$kontakt['typ']] ?? null;
    if (!$kat) {
        foreach (PLATTFORM_DOMAINS as $d) if (str_contains($domain, $d)) { $kat = 'plattform'; break; }
        if (str_contains($domain, 'submithub') || str_contains($domain, 'groover')) $kat = 'playlist';
    }
    if (!$kat && mail_ist_werbung($text)) $kat = 'werbung';
    if (!$kat) {
        $punkte = [];
        foreach (mail_stichworte() as $k => $worte) {
            $p = 0;
            foreach ($worte as $w) if (str_contains($text, $w)) $p += str_contains(mb_strtolower($m['betreff']), trim($w)) ? 3 : 1;
            if ($p) $punkte[$k] = $p;
        }
        arsort($punkte);
        $best = array_key_first($punkte);
        if ($m['massenmail'] || preg_match('/^(no-?reply|newsletter|news|info|mailer|marketing|hello|team)@/', $von)) $kat = ($best && $punkte[$best] >= 4 && $best !== 'fan') ? $best : 'newsletter';
        elseif ($best && ($punkte[$best] >= 2 || $best === 'fan')) $kat = $best;
        elseif (preg_match('/@(gmail|googlemail|web|gmx|t-online|yahoo|hotmail|outlook|icloud|me|freenet)\./', $von) && mb_strlen($m['text']) < 1500) $kat = 'fan';
        else $kat = 'sonstiges';
    }
    if ($kontakt && !$hinweis) $hinweis = 'Bekannter Kontakt: ' . $kontakt['name'];
    if ($kat === 'booking' && !$hinweis && ($d = datum_im_text($m['text'] . ' ' . $m['betreff']))) $hinweis = 'Termin im Text gefunden: ' . date('d.m.Y', strtotime($d));
    return [isset(MAIL_KATEGORIEN[$kat]) ? $kat : 'sonstiges', $kontakt['id'] ?? null, $bezug, $hinweis];
}

/** Findet das erste zukünftige Datum in einem Text (12.03.2027, 12.3., 12. März, March 12th …). */
function datum_im_text(string $t): ?string {
    $monate = ['jan' => 1, 'feb' => 2, 'mär' => 3, 'mar' => 3, 'apr' => 4, 'mai' => 5, 'may' => 5, 'jun' => 6, 'jul' => 7, 'aug' => 8, 'sep' => 9, 'okt' => 10, 'oct' => 10, 'nov' => 11, 'dez' => 12, 'dec' => 12];
    $heute = date('Y-m-d'); $kand = [];
    if (preg_match_all('/\b(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?(?!\d)/', $t, $mm, PREG_SET_ORDER)) foreach ($mm as $m) $kand[] = [(int)$m[1], (int)$m[2], $m[3] ?? ''];
    if (preg_match_all('/\b(\d{1,2})\.?\s+(jan|feb|mär|mar|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|dez|dec)[a-zä]*\.?\s*(\d{4})?/iu', $t, $mm, PREG_SET_ORDER)) foreach ($mm as $m) $kand[] = [(int)$m[1], $monate[mb_strtolower(mb_substr($m[2], 0, 3))] ?? 0, $m[3] ?? ''];
    if (preg_match_all('/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?/i', $t, $mm, PREG_SET_ORDER)) foreach ($mm as $m) $kand[] = [(int)$m[2], $monate[strtolower(substr($m[1], 0, 3))] ?? 0, $m[3] ?? ''];
    foreach ($kand as [$d, $mo, $j]) {
        if ($mo < 1 || $mo > 12 || $d < 1 || $d > 31) continue;
        $jahr = $j === '' ? (int)date('Y') : ((int)$j < 100 ? 2000 + (int)$j : (int)$j);
        if (!checkdate($mo, $d, $jahr)) continue;
        $s = sprintf('%04d-%02d-%02d', $jahr, $mo, $d);
        if ($j === '' && $s < $heute) $s = sprintf('%04d-%02d-%02d', $jahr + 1, $mo, $d);
        if ($s >= $heute && $s <= date('Y-m-d', strtotime('+2 years'))) return $s;
    }
    return null;
}

// ---------- Postfächer ----------
function postfaecher(): array { return json_decode((string)meta_get('postfaecher', '[]'), true) ?: []; }
function postfaecher_speichern(array $l): void { meta_set('postfaecher', json_encode(array_values($l), JSON_UNESCAPED_UNICODE)); }
function postfach_status(string $id): array { return json_decode((string)meta_get('pf_' . $id, '{}'), true) ?: []; }
function postfach_status_setzen(string $id, array $s): void { meta_set('pf_' . $id, json_encode($s, JSON_UNESCAPED_UNICODE)); }

/** Vorschläge für die bekannten Anbieter */
function postfach_vorgabe(string $email): array {
    $d = strtolower(substr(strrchr($email, '@') ?: '', 1));
    if (in_array($d, ['gmail.com', 'googlemail.com'], true)) return ['host' => 'imap.gmail.com', 'port' => 993, 'anbieter' => 'gmail'];
    if (in_array($d, ['outlook.com', 'hotmail.com', 'live.com', 'outlook.de', 'hotmail.de'], true)) return ['host' => 'outlook.office365.com', 'port' => 993, 'anbieter' => 'outlook'];
    if (in_array($d, ['gmx.de', 'gmx.net'], true)) return ['host' => 'imap.gmx.net', 'port' => 993, 'anbieter' => 'gmx'];
    if ($d === 'web.de') return ['host' => 'imap.web.de', 'port' => 993, 'anbieter' => 'webde'];
    if (in_array($d, ['icloud.com', 'me.com'], true)) return ['host' => 'imap.mail.me.com', 'port' => 993, 'anbieter' => 'icloud'];
    return ['host' => 'imap.hostinger.com', 'port' => 993, 'anbieter' => 'hostinger'];
}
function webmail_link(array $pf, array $mail): string {
    $host = strtolower($pf['host'] ?? '');
    if (str_contains($host, 'gmail')) return 'https://mail.google.com/mail/u/' . rawurlencode($pf['email']) . '/#search/' . rawurlencode($mail['message_id'] ? 'rfc822msgid:' . $mail['message_id'] : 'from:' . $mail['von']);
    if (str_contains($host, 'hostinger')) return 'https://mail.hostinger.com/';
    if (str_contains($host, 'office365') || str_contains($host, 'outlook')) return 'https://outlook.live.com/mail/';
    return '';
}

/** Holt neue Mails eines Postfachs (nur lesend – Gelesen-Markierungen im Postfach bleiben unverändert). */
function postfach_abrufen(array $pf, int $max = 40): array {
    $id = $pf['id'];
    $st = postfach_status($id);
    $imap = new ImapVerbindung($pf['host'], (int)($pf['port'] ?: 993));
    $neu = 0; $wichtig = []; $gesamt = null;
    try {
        $imap->befehl('LOGIN ' . imap_q($pf['user'] ?: $pf['email']) . ' ' . imap_q(geheim_auf((string)($pf['pass'] ?? ''))));
        $sel = $imap->befehl('EXAMINE ' . imap_q($pf['ordner'] ?: 'INBOX'));
        $uv = 0;
        foreach ($sel as $z) {
            if (preg_match('/UIDVALIDITY (\d+)/i', $z['text'], $m)) $uv = (int)$m[1];
            if (preg_match('/^\* (\d+) EXISTS/i', $z['text'], $m)) $gesamt = (int)$m[1];
        }
        if (($st['uidvalidity'] ?? 0) !== $uv) $st = ['uidvalidity' => $uv, 'letzte_uid' => 0];
        $letzte = (int)($st['letzte_uid'] ?? 0);
        $such = $letzte ? $imap->befehl('UID SEARCH UID ' . ($letzte + 1) . ':*') : $imap->befehl('UID SEARCH SINCE ' . date('d-M-Y', strtotime('-21 days')));
        $uids = [];
        foreach ($such as $z) if (preg_match('/^\* SEARCH(.*)$/is', trim($z['text']), $m)) foreach (preg_split('/\s+/', trim($m[1])) as $u) if (ctype_digit($u) && (int)$u > $letzte) $uids[] = (int)$u;
        sort($uids);
        // Beim ersten Abruf die neuesten, danach lückenlos der Reihe nach
        $uids = $letzte ? array_slice($uids, 0, $max) : array_slice($uids, -$max);
        foreach (array_chunk($uids, 8) as $teil) {
            $antw = $imap->befehl('UID FETCH ' . implode(',', $teil) . ' (UID BODY.PEEK[]<0.60000>)');
            foreach ($antw as $z) {
                if (!preg_match('/UID (\d+)/i', $z['text'], $m) || !$z['lit']) continue;
                $uid = (int)$m[1];
                $r = mail_speichern($pf, $uid, $z['lit'][0]);
                if ($r) { $neu++; if ($r['wichtig']) $wichtig[] = $r; }
                $st['letzte_uid'] = max((int)($st['letzte_uid'] ?? 0), $uid);
            }
            // auch Mails ohne verwertbaren Inhalt nicht erneut holen
            $st['letzte_uid'] = max((int)($st['letzte_uid'] ?? 0), max($teil));
        }
        if (!$uids && !$letzte) {
            // leeres Postfach: höchste UID merken, damit beim nächsten Mal nur Neues kommt
            foreach ($imap->befehl('UID SEARCH ALL') as $z) if (preg_match('/^\* SEARCH(.*)$/is', trim($z['text']), $m)) { $alle = array_filter(preg_split('/\s+/', trim($m[1])), 'ctype_digit'); if ($alle) $st['letzte_uid'] = max(array_map('intval', $alle)); }
        }
    } finally { $imap->abmelden(); }
    $st['abruf'] = now_db(); $st['fehler'] = null; $st['im_postfach'] = $gesamt;
    postfach_status_setzen($id, $st);
    return ['neu' => $neu, 'wichtig' => $wichtig];
}

function mail_speichern(array $pf, int $uid, string $raw): ?array {
    $m = mail_zerlegen($raw);
    if ($m['message_id'] !== '' && q_val('SELECT id FROM ' . t('mails') . ' WHERE message_id = ?', [$m['message_id']])) return null;
    $eigene = array_map(fn($p) => strtolower($p['email']), postfaecher());
    [$kat, $kid, $bezug, $hinweis] = mail_einordnen($m);
    $vonSelbst = in_array($m['von'], $eigene, true);
    $status = ($vonSelbst || in_array($kat, ['werbung', 'newsletter'], true)) ? 'erledigt' : ($kat === 'plattform' ? 'gelesen' : 'neu');
    q('INSERT INTO ' . t('mails') . ' (konto, uid, message_id, von, von_name, antwort_an, an, betreff, datum, text, kategorie, status, kontakt_id, bezug, hinweis, anhaenge, created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [$pf['id'], $uid, $m['message_id'] ?: null, $m['von'], $m['von_name'], $m['antwort_an'], $m['an'], $m['betreff'], $m['datum'], $m['text'], $kat, $status, $kid, $bezug, $hinweis, $m['anhaenge'], now_db()]);
    $id = (int)db()->lastInsertId();
    if ($kid) q('UPDATE ' . t('contacts') . ' SET letzter_kontakt = ? WHERE id = ? AND (letzter_kontakt IS NULL OR letzter_kontakt < ?)', [substr($m['datum'], 0, 10), $kid, substr($m['datum'], 0, 10)]);
    $wichtig = $status === 'neu' && (in_array($kat, MAIL_WICHTIG, true) || $kid || $bezug) && $m['datum'] >= date('Y-m-d H:i:s', strtotime('-3 days'));
    return ['id' => $id, 'kategorie' => $kat, 'von' => $m['von_name'] ?: $m['von'], 'betreff' => $m['betreff'], 'hinweis' => $hinweis, 'wichtig' => $wichtig];
}

/** Alle aktiven Postfächer abrufen. $nurWennFaellig: höchstens alle 10 Minuten. */
function mail_sync_alle(bool $nurWennFaellig = false): array {
    $out = [];
    foreach (postfaecher() as $pf) {
        if (empty($pf['aktiv'])) continue;
        $st = postfach_status($pf['id']);
        if ($nurWennFaellig && !empty($st['abruf']) && strtotime($st['abruf']) > time() - 600) continue;
        try {
            $r = postfach_abrufen($pf);
            $out[$pf['name'] ?: $pf['email']] = ['neu' => $r['neu']];
            foreach (array_slice($r['wichtig'], 0, 5) as $w) {
                $e = MAIL_KATEGORIEN[$w['kategorie']][0] ?? '✉️';
                benachrichtigen('mail_wichtig', $e . ' ' . $w['von'] . ': ' . $w['betreff'], (string)($w['hinweis'] ?? (MAIL_KATEGORIEN[$w['kategorie']][1] ?? '')), base_url() . '/#/posteingang/' . $w['id']);
            }
        } catch (Throwable $e) {
            $st['fehler'] = $e->getMessage(); $st['fehler_zeit'] = now_db();
            postfach_status_setzen($pf['id'], $st);
            $out[$pf['name'] ?: $pf['email']] = ['fehler' => $e->getMessage()];
            verbindung_fehler('Postfach ' . ($pf['email'] ?? ''), $e->getMessage());
        }
    }
    if ($out && random_int(1, 20) === 1) {
        try { q('DELETE FROM ' . t('mails') . " WHERE datum < ? AND status <> 'neu'", [date('Y-m-d', strtotime('-365 days'))]); } catch (Throwable $e) { }
    }
    return $out;
}

// =====================================================================
// Kalender-Import (geheime iCal-Adresse aus Google Kalender, Outlook, iCloud …)
// =====================================================================
function kalender_liste(): array { return json_decode((string)meta_get('kalender_import', '[]'), true) ?: []; }
function kalender_liste_speichern(array $l): void { meta_set('kalender_import', json_encode(array_values($l), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)); }

function http_text(string $url): string {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3, CURLOPT_USERAGENT => 'Ozee-HQ/' . OZ_VERSION, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | CURLPROTO_HTTP]);
    $r = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($r === false) throw new RuntimeException('Kalender nicht erreichbar: ' . $err);
    if ($code === 404 || $code === 403 || $code === 401) throw new RuntimeException('Kalender-Adresse ungültig oder nicht freigegeben (HTTP ' . $code . ').');
    if ($code >= 400) throw new RuntimeException('Kalender antwortet mit HTTP ' . $code);
    return (string)$r;
}
function ics_wert(string $s): string { return trim(strtr($s, ['\\n' => "\n", '\\N' => "\n", '\\,' => ',', '\\;' => ';', '\\\\' => '\\'])); }
function ics_events(string $ics): array {
    $ics = preg_replace("/\r?\n[ \t]/", '', $ics);
    $ev = []; $akt = null; $tiefe = 0;
    foreach (preg_split("/\r?\n/", $ics) as $z) {
        if ($z === 'BEGIN:VEVENT') { $akt = []; continue; }
        if ($z === 'END:VEVENT') { if ($akt !== null) $ev[] = $akt; $akt = null; continue; }
        if ($akt === null) continue;
        if (str_starts_with($z, 'BEGIN:')) { $tiefe++; continue; }   // z. B. VALARM überspringen
        if (str_starts_with($z, 'END:')) { $tiefe--; continue; }
        if ($tiefe > 0 || !str_contains($z, ':')) continue;
        [$kopf, $wert] = explode(':', $z, 2);
        $teile = explode(';', $kopf);
        $name = strtoupper(array_shift($teile));
        $param = [];
        foreach ($teile as $p) if (str_contains($p, '=')) { [$pk, $pv] = explode('=', $p, 2); $param[strtoupper($pk)] = trim($pv, '"'); }
        if ($name === 'EXDATE') { $akt['EXDATE'][] = [$wert, $param]; continue; }
        if (!isset($akt[$name])) $akt[$name] = [$wert, $param];
    }
    return $ev;
}
function ics_zeit(array $w): array {
    [$wert, $p] = $w;
    $ganz = ($p['VALUE'] ?? '') === 'DATE' || preg_match('/^\d{8}$/', $wert);
    $ortTz = new DateTimeZone('Europe/Berlin');
    if ($ganz) return [new DateTimeImmutable(substr($wert, 0, 8) . 'T000000', $ortTz), true];
    if (str_ends_with($wert, 'Z')) $tz = new DateTimeZone('UTC');
    else { try { $tz = new DateTimeZone($p['TZID'] ?? 'Europe/Berlin'); } catch (Throwable $e) { $tz = $ortTz; } }
    $d = DateTimeImmutable::createFromFormat('Ymd\THis', rtrim($wert, 'Z'), $tz) ?: new DateTimeImmutable('now', $tz);
    return [$d->setTimezone($ortTz), false];
}
/** Wiederholungen (täglich/wöchentlich/monatlich/jährlich) im Zeitfenster aufklappen. */
function ics_termine(array $e, DateTimeImmutable $von, DateTimeImmutable $bis): array {
    if (empty($e['DTSTART'])) return [];
    [$start, $ganz] = ics_zeit($e['DTSTART']);
    $ende = !empty($e['DTEND']) ? ics_zeit($e['DTEND'])[0] : ($ganz ? $start->modify('+1 day') : $start->modify('+1 hour'));
    $dauer = max(0, $ende->getTimestamp() - $start->getTimestamp());
    $aus = [];
    foreach ($e['EXDATE'] ?? [] as $x) foreach (explode(',', $x[0]) as $wert) $aus[ics_zeit([$wert, $x[1]])[0]->format('Ymd')] = 1;
    $starts = [];
    if (!empty($e['RRULE'])) {
        $r = [];
        foreach (explode(';', $e['RRULE'][0]) as $t) { if (str_contains($t, '=')) { [$k, $v] = explode('=', $t, 2); $r[strtoupper($k)] = strtoupper($v); } }
        $freq = $r['FREQ'] ?? ''; $iv = max(1, (int)($r['INTERVAL'] ?? 1)); $count = (int)($r['COUNT'] ?? 0);
        $until = isset($r['UNTIL']) ? ics_zeit([$r['UNTIL'], []])[0]->setTime(23, 59, 59) : null;
        $tage = isset($r['BYDAY']) ? array_map(fn($d) => substr(preg_replace('/^[+-]?\d+/', '', $d), 0, 2), explode(',', $r['BYDAY'])) : [];
        $wt = ['MO' => 1, 'TU' => 2, 'WE' => 3, 'TH' => 4, 'FR' => 5, 'SA' => 6, 'SU' => 7];
        $schritt = ['DAILY' => 'day', 'WEEKLY' => 'week', 'MONTHLY' => 'month', 'YEARLY' => 'year'][$freq] ?? null;
        if ($schritt) {
            $n = 0; $basis = $start;
            for ($i = 0; $i < 800; $i++) {
                $kand = [$basis];
                if ($freq === 'WEEKLY' && $tage) {
                    $kand = [];
                    $montag = $basis->modify('-' . ((int)$basis->format('N') - 1) . ' days');
                    foreach ($tage as $d) if (isset($wt[$d])) $kand[] = $montag->modify('+' . ($wt[$d] - 1) . ' days');
                    usort($kand, fn($a, $b) => $a <=> $b);
                }
                foreach ($kand as $k) {
                    if ($k < $start) continue;
                    if ($until && $k > $until) break 2;
                    $n++;
                    if ($count && $n > $count) break 2;
                    if ($k > $bis) break 2;
                    $starts[] = $k;
                }
                $basis = $basis->modify("+$iv $schritt");
            }
        } else $starts[] = $start;
    } else $starts[] = $start;
    $out = [];
    foreach ($starts as $s) {
        if (isset($aus[$s->format('Ymd')])) continue;
        $en = $s->modify("+$dauer seconds");
        if ($en < $von || $s > $bis) continue;
        $out[] = ['start' => $s, 'ende' => $en, 'ganztags' => $ganz];
    }
    return $out;
}
function ort_aufteilen(string $ort): array {
    $teile = array_values(array_filter(array_map('trim', explode(',', $ort))));
    if (!$teile) return ['', ''];
    if (count($teile) === 1) return [mb_substr($teile[0], 0, 190), ''];
    $stadt = '';
    foreach ($teile as $t) if (preg_match('/^\d{4,5}\s+(.+)$/u', $t, $m)) $stadt = $m[1];
    if ($stadt === '' && count($teile) > 1) { $stadt = end($teile); if (preg_match('/^(deutschland|germany|österreich|austria|schweiz|switzerland|nederland|netherlands|france|frankreich)$/i', $stadt)) $stadt = $teile[count($teile) - 2] ?? ''; }
    return [mb_substr($teile[0], 0, 190), mb_substr(preg_replace('/^\d{4,5}\s+/', '', $stadt), 0, 120)];
}

function kalender_abgleichen(array $k): array {
    $ics = http_text($k['url']);
    if (!str_contains($ics, 'BEGIN:VCALENDAR')) throw new RuntimeException('Unter der Adresse liegt kein Kalender (iCal). Bitte die „geheime Adresse im iCal-Format“ nehmen.');
    $von = new DateTimeImmutable('-30 days'); $bis = new DateTimeImmutable('+365 days');
    $roh = ics_events($ics);
    // Einzeln geänderte Termine einer Serie (RECURRENCE-ID) ersetzen den Serientermin
    $ersetzt = [];
    foreach ($roh as $e) if (!empty($e['RECURRENCE-ID']) && !empty($e['UID'])) $ersetzt[$e['UID'][0] . '|' . ics_zeit($e['RECURRENCE-ID'])[0]->format('Ymd')] = 1;
    $termine = [];
    foreach ($roh as $e) {
        if (($e['STATUS'][0] ?? '') === 'CANCELLED') continue;
        $uid = $e['UID'][0] ?? md5(json_encode($e));
        foreach (ics_termine($e, $von, $bis) as $tm) {
            if (empty($e['RECURRENCE-ID']) && isset($ersetzt[$uid . '|' . $tm['start']->format('Ymd')])) continue;
            $termine[] = ['uid' => mb_substr($uid, 0, 190), 'start' => $tm['start']->format('Y-m-d H:i:s'), 'ende' => $tm['ende']->format('Y-m-d H:i:s'), 'ganztags' => $tm['ganztags'] ? 1 : 0,
                'titel' => mb_substr(ics_wert($e['SUMMARY'][0] ?? '(ohne Titel)'), 0, 250), 'ort' => mb_substr(ics_wert($e['LOCATION'][0] ?? ''), 0, 250),
                'beschreibung' => mb_substr(ics_wert($e['DESCRIPTION'][0] ?? ''), 0, 2000)];
        }
    }
    $pdo = db(); $pdo->beginTransaction();
    try {
        q('DELETE FROM ' . t('termine') . ' WHERE quelle = ?', [$k['id']]);
        foreach ($termine as $tm) q('INSERT INTO ' . t('termine') . ' (quelle, uid, start, ende, ganztags, titel, ort, beschreibung) VALUES (?,?,?,?,?,?,?,?)', [$k['id'], $tm['uid'], $tm['start'], $tm['ende'], $tm['ganztags'], $tm['titel'], $tm['ort'], $tm['beschreibung']]);
        $neueGigs = [];
        if (($k['art'] ?? 'termine') === 'auftritte') {
            $gesehen = [];
            foreach ($termine as $tm) {
                if (substr($tm['start'], 0, 10) < date('Y-m-d', strtotime('-1 day'))) continue;
                $kuid = mb_substr($k['id'] . ':' . $tm['uid'] . ':' . substr($tm['start'], 0, 10), 0, 250);
                $gesehen[$kuid] = 1;
                [$ort, $stadt] = ort_aufteilen($tm['ort']);
                $zeit = $tm['ganztags'] ? '' : substr($tm['start'], 11, 5);
                preg_match('~https?://\S+~', $tm['beschreibung'], $tl);
                $alt = q_one('SELECT id FROM ' . t('events') . ' WHERE kal_uid = ?', [$kuid]);
                if (!$alt) {
                    // Von Hand angelegter Auftritt am selben Tag? Verknüpfen statt doppelt anlegen – ab dann gilt der Kalender.
                    $hand = q_one('SELECT id, titel FROM ' . t('events') . ' WHERE kal_uid IS NULL AND datum = ? LIMIT 1', [substr($tm['start'], 0, 10)]);
                    if ($hand) {
                        q('UPDATE ' . t('events') . " SET kal_uid = ?, zeit = COALESCE(NULLIF(zeit, ''), ?), ort = COALESCE(NULLIF(ort, ''), ?), stadt = COALESCE(NULLIF(stadt, ''), ?), ticket_url = COALESCE(NULLIF(ticket_url, ''), ?) WHERE id = ?",
                            [$kuid, $zeit, $ort, $stadt, $tl[0] ?? null, $hand['id']]);
                        continue;
                    }
                }
                if ($alt) q('UPDATE ' . t('events') . ' SET titel=?, ort=?, stadt=?, datum=?, zeit=?, notiz=? WHERE id=?', [$tm['titel'], $ort, $stadt, substr($tm['start'], 0, 10), $zeit, mb_substr($tm['beschreibung'], 0, 1000), $alt['id']]);
                else {
                    q('INSERT INTO ' . t('events') . ' (titel, ort, stadt, datum, zeit, ticket_url, notiz, oeffentlich, kal_uid, created) VALUES (?,?,?,?,?,?,?,?,?,?)',
                        [$tm['titel'], $ort, $stadt, substr($tm['start'], 0, 10), $zeit, $tl[0] ?? null, mb_substr($tm['beschreibung'], 0, 1000), !empty($k['oeffentlich']) ? 1 : 0, $kuid, now_db()]);
                    $neueGigs[] = $tm;
                }
            }
            // Im Kalender gelöschte, zukünftige Auftritte wieder entfernen
            foreach (q_all('SELECT id, kal_uid FROM ' . t('events') . ' WHERE kal_uid LIKE ? AND datum >= ?', [$k['id'] . ':%', date('Y-m-d')]) as $ev) if (!isset($gesehen[$ev['kal_uid']])) q('DELETE FROM ' . t('events') . ' WHERE id = ?', [$ev['id']]);
        }
        $pdo->commit();
    } catch (Throwable $e) { $pdo->rollBack(); throw $e; }
    foreach (array_slice($neueGigs, 0, 5) as $g) benachrichtigen('kalender', '🎧 Neuer Auftritt: ' . $g['titel'], date('d.m.Y', strtotime($g['start'])) . ($g['ort'] ? ' · ' . $g['ort'] : ''), base_url() . '/#/events');
    return ['termine' => count($termine), 'neue_auftritte' => count($neueGigs)];
}
function kalender_sync_alle(bool $nurWennFaellig = false): array {
    $out = [];
    foreach (kalender_liste() as $k) {
        $st = json_decode((string)meta_get('kal_' . $k['id'], '{}'), true) ?: [];
        if ($nurWennFaellig && !empty($st['abruf']) && strtotime($st['abruf']) > time() - 3 * 3600) continue;
        try { $r = kalender_abgleichen($k); $st = ['abruf' => now_db(), 'fehler' => null] + $r; $out[$k['name']] = $r; }
        catch (Throwable $e) { $st['fehler'] = $e->getMessage(); $st['abruf_versuch'] = now_db(); $out[$k['name']] = ['fehler' => $e->getMessage()]; verbindung_fehler('Kalender ' . $k['name'], $e->getMessage()); }
        meta_set('kal_' . $k['id'], json_encode($st, JSON_UNESCAPED_UNICODE));
    }
    return $out;
}

// =====================================================================
// Website-Feed für ozeemusic.com
// =====================================================================
function website_feed(): array {
    $heute = date('Y-m-d');
    $base = base_url();
    $links = [];
    foreach (q_all('SELECT id, slug, release_id, ziele FROM ' . t('links') . ' WHERE aktiv = 1 AND release_id IS NOT NULL') as $l) $links[(int)$l['release_id']] ??= $l;
    $rel = [];
    foreach (q_all('SELECT * FROM ' . t('releases') . " WHERE status <> 'verworfen' AND datum IS NOT NULL AND COALESCE(website, 'auto') <> 'nein' ORDER BY datum DESC, id DESC LIMIT 80") as $r) {
        $bald = $r['datum'] > $heute;
        if ($bald && ($r['website'] ?? 'auto') !== 'ankuendigen') continue;
        $l = $links[(int)$r['id']] ?? null;
        $ziele = [];
        foreach (json_decode((string)($l['ziele'] ?? '[]'), true) ?: [] as $i => $z) {
            if (!in_array($z['key'], ['spotify', 'apple', 'youtube', 'soundcloud', 'beatport', 'amazon', 'deezer', 'tidal', 'presave'], true)) continue;
            if ($z['key'] === 'presave' && !$bald) continue;
            $ziele[] = ['key' => $z['key'], 'url' => $base . '/go.php?l=' . $l['id'] . '&z=' . $i . '&q=web'];
        }
        if (!$ziele && $r['spotify_url'] && !$bald) $ziele[] = ['key' => 'spotify', 'url' => $r['spotify_url']];
        if (!array_filter($ziele, fn($z) => $z['key'] === 'soundcloud') && $r['soundcloud_url'] && !$bald) $ziele[] = ['key' => 'soundcloud', 'url' => $r['soundcloud_url']];
        preg_match('~open\.spotify\.com/(?:intl-[a-z]+/)?(album|track)/([A-Za-z0-9]{22})~', (string)$r['spotify_url'], $sp);
        $rel[] = [
            'id' => (int)$r['id'], 'titel' => $r['titel'], 'artists' => $r['artists'], 'label' => $r['label'], 'typ' => $r['typ'],
            'art' => $r['art'] ?: 'eigen', 'datum' => $r['datum'], 'status' => $bald ? 'bald' : ($r['datum'] >= date('Y-m-d', strtotime('-30 days')) ? 'neu' : 'draussen'),
            'cover' => $r['cover_url'] ?: null, 'link' => $l ? $base . '/l/' . $l['slug'] . '?q=web' : ($r['spotify_url'] ?: null),
            'spotify_embed' => $sp ? 'https://open.spotify.com/embed/' . $sp[1] . '/' . $sp[2] : null,
            'ziele' => $ziele,
        ];
    }
    $events = array_map(fn($e) => ['titel' => $e['titel'], 'ort' => $e['ort'], 'stadt' => $e['stadt'], 'datum' => $e['datum'], 'zeit' => $e['zeit'] ?: null, 'tickets' => $e['ticket_url'] ?: null],
        q_all('SELECT * FROM ' . t('events') . ' WHERE oeffentlich = 1 AND datum >= ? ORDER BY datum, zeit LIMIT 20', [$heute]));
    $profil = ['name' => setting('kuenstler', 'Ozee'), 'bio' => setting('bio_kurz') ?: setting('bio_text'), 'farbe' => preg_match('/^#[0-9a-f]{6}$/i', (string)setting('farbe')) ? setting('farbe') : '#29e3ff', 'links' => []];
    foreach (['instagram', 'tiktok', 'youtube', 'soundcloud', 'beatport'] as $k) if ($u = trim((string)setting('link_' . $k))) $profil['links'][$k] = $u;
    if ($a = json_decode((string)meta_get('spotify_artist_cache', 'null'), true)) { if (!empty($a['url'])) $profil['links']['spotify'] = $a['url']; }
    return ['version' => 1, 'stand' => date('c'), 'profil' => $profil, 'releases' => $rel, 'auftritte' => $events, 'bio_link' => $base . '/l/bio?q=web', 'fans' => $base . '/fans'];
}

// =====================================================================
// Release-Autopilot & tägliche Hinweise
// =====================================================================
function autopilot(): array {
    $heute = date('Y-m-d'); $base = base_url(); $log = [];
    // 1) Release-Tag: Status, Smart Link, Newsletter-Entwurf, Nachricht
    foreach (q_all('SELECT * FROM ' . t('releases') . " WHERE art = 'eigen' AND datum IS NOT NULL AND datum <= ? AND datum >= ? AND status <> 'verworfen'", [$heute, date('Y-m-d', strtotime('-5 days'))]) as $r) {
        if (meta_get('ap_rel_' . $r['id'])) continue;
        meta_set('ap_rel_' . $r['id'], now_db());
        $was = [];
        if (in_array($r['status'], ['geplant', 'produktion', 'label'], true)) { q('UPDATE ' . t('releases') . " SET status = 'veröffentlicht' WHERE id = ?", [$r['id']]); $was[] = 'Status auf „Veröffentlicht“'; }
        if (setting('autopilot_link', '1') !== '0' && ($l = q_one('SELECT * FROM ' . t('links') . ' WHERE release_id = ? LIMIT 1', [$r['id']]))) {
            $z = json_decode((string)$l['ziele'], true) ?: [];
            $hatSpotify = (bool)array_filter($z, fn($x) => $x['key'] === 'spotify');
            $neu = [];
            foreach ($z as $x) {
                if ($x['key'] !== 'presave') { $neu[] = $x; continue; }
                if (!$hatSpotify && $r['spotify_url']) { $neu[] = ['key' => 'spotify', 'label' => '', 'url' => $r['spotify_url']]; $hatSpotify = true; }
            }
            if ($neu !== $z && ($neu || !$z)) { q('UPDATE ' . t('links') . ' SET ziele = ? WHERE id = ?', [json_encode(array_values($neu), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $l['id']]); $was[] = 'Smart Link: Pre-Save raus' . ($hatSpotify ? ', Spotify rein' : ''); }
            elseif (array_filter($z, fn($x) => $x['key'] === 'presave') && !$r['spotify_url']) $was[] = 'Smart Link: Pre-Save bleibt, bis Spotify den Link liefert';
        }
        if (setting('autopilot_newsletter', '1') !== '0' && !q_val('SELECT id FROM ' . t('newsletters') . ' WHERE release_id = ?', [$r['id']])) {
            $l = q_one('SELECT slug FROM ' . t('links') . ' WHERE release_id = ? LIMIT 1', [$r['id']]);
            $link = $l ? $base . '/l/' . $l['slug'] . '?q=nl' : ($r['spotify_url'] ?: $base . '/l/bio?q=nl');
            $text = "Hi {vorname},\n\nes ist so weit: „{$r['titel']}“ ist ab heute überall draußen! 🎉\n\nHier anhören: $link\n\nWenn er dir gefällt: Speichern und in deine Playlists packen hilft enorm – danke dir!\n\n" . setting('kuenstler', 'Ozee');
            q('INSERT INTO ' . t('newsletters') . ' (betreff, text, release_id, zielgruppe, created) VALUES (?,?,?,?,?)', ['Out now: ' . $r['titel'] . ' 🎉', $text, $r['id'], 'alle', now_db()]);
            $was[] = 'Newsletter-Entwurf angelegt';
        }
        benachrichtigen('release', '🎉 Heute erscheint „' . $r['titel'] . '“', $was ? implode(' · ', $was) : 'Viel Erfolg!', $base . '/#/release/' . $r['id']);
        $log[] = $r['titel'] . ': ' . implode(', ', $was);
    }
    // 2) Spotify-Link nachträglich geliefert → im Smart Link ergänzen
    if (setting('autopilot_link', '1') !== '0') {
        foreach (q_all('SELECT l.id, l.ziele, r.spotify_url, r.titel FROM ' . t('links') . ' l JOIN ' . t('releases') . " r ON r.id = l.release_id WHERE r.spotify_url IS NOT NULL AND r.spotify_url <> '' AND r.datum <= ? AND r.datum >= ?", [$heute, date('Y-m-d', strtotime('-30 days'))]) as $l) {
            $z = json_decode((string)$l['ziele'], true) ?: [];
            if (array_filter($z, fn($x) => $x['key'] === 'spotify')) continue;
            $z = array_values(array_filter($z, fn($x) => $x['key'] !== 'presave'));
            array_unshift($z, ['key' => 'spotify', 'label' => '', 'url' => $l['spotify_url']]);
            q('UPDATE ' . t('links') . ' SET ziele = ? WHERE id = ?', [json_encode($z, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $l['id']]);
            protokoll('release', 'Smart Link „' . $l['titel'] . '“: Spotify-Link automatisch ergänzt');
            $log[] = $l['titel'] . ': Spotify im Smart Link ergänzt';
        }
    }
    // 3) Eine Woche vorher erinnern
    foreach (q_all('SELECT * FROM ' . t('releases') . " WHERE art = 'eigen' AND datum = ? AND status <> 'verworfen'", [date('Y-m-d', strtotime('+7 days'))]) as $r) {
        if (meta_get('ap_rel7_' . $r['id'])) continue;
        meta_set('ap_rel7_' . $r['id'], now_db());
        $offen = (int)q_val('SELECT COUNT(*) FROM ' . t('tasks') . ' WHERE release_id = ? AND erledigt = 0 AND offset_tage <= 0', [$r['id']]);
        benachrichtigen('release', '⏳ Noch 7 Tage bis „' . $r['titel'] . '“', $offen ? "$offen Aufgabe(n) vor dem Release offen." : 'Alles vorbereitet – stark!', $base . '/#/release/' . $r['id']);
    }
    // 4) Morgens: fällige Follow-ups gesammelt
    if ((int)date('G') >= 7 && meta_get('ap_fu') !== $heute) {
        meta_set('ap_fu', $heute);
        $n = (int)q_val('SELECT COUNT(*) FROM ' . t('contacts') . ' WHERE followup IS NOT NULL AND followup <= ?', [$heute])
           + (int)q_val('SELECT COUNT(*) FROM ' . t('pitches') . " WHERE followup IS NOT NULL AND followup <= ? AND status = 'angefragt'", [$heute]);
        if ($n) benachrichtigen('followup', "📬 $n Follow-up" . ($n > 1 ? 's' : '') . ' fällig', 'Kuratoren und Kontakte, bei denen du nachhaken wolltest.', $base . '/#/kontakte');
    }
    meta_set('ap_lauf', now_db());
    return $log;
}
