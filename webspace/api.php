<?php
// JSON-Schnittstelle des Cockpits. Aufruf: api.php?a=<aktion>
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/sync.php';
require __DIR__ . '/lib/playlists.php';
require __DIR__ . '/lib/social.php';
require __DIR__ . '/lib/ki.php';
require __DIR__ . '/lib/mail.php';
require __DIR__ . '/lib/insights.php';
require __DIR__ . '/lib/bericht.php';
require __DIR__ . '/lib/verbindungen.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out($data, int $code = 200): never {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $code = 400): never { out(['fehler' => $msg], $code); }
// Unerwartete Fehler immer als lesbare JSON-Meldung zurückgeben statt als leere Seite
set_exception_handler(function (Throwable $e) {
    error_log('Ozee HQ: ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    if (!headers_sent()) { http_response_code(500); header('Content-Type: application/json; charset=utf-8'); }
    echo json_encode(['fehler' => 'Interner Fehler: ' . $e->getMessage()], JSON_UNESCAPED_UNICODE);
});

if (!oz_installed()) fail('Noch nicht eingerichtet – bitte install.php öffnen.', 503);
try { oz_migrate(); } catch (Throwable $e) { fail('Datenbankfehler: ' . $e->getMessage(), 500); }
oz_session();

$a = $_GET['a'] ?? '';
$in = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $ct = $_SERVER['CONTENT_TYPE'] ?? '';
    $in = str_contains($ct, 'application/json') ? (json_decode(file_get_contents('php://input'), true) ?: []) : $_POST;
}
$v = fn(string $k, $d = '') => is_string($in[$k] ?? null) ? trim($in[$k]) : ($in[$k] ?? $d);
$int = fn(string $k, int $d = 0) => isset($in[$k]) && $in[$k] !== '' ? (int)$in[$k] : $d;
$dateOrNull = function (string $k) use ($in) {
    $s = trim((string)($in[$k] ?? ''));
    return preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) ? $s : null;
};

// ---------- ohne Anmeldung ----------
if ($a === 'login') {
    $u = q_one('SELECT * FROM ' . t('users') . ' WHERE login = ?', [strtolower((string)$v('login'))]);
    if (!$u || !password_verify((string)($in['pass'] ?? ''), $u['pass_hash'])) {
        usleep(700000);
        fail('Benutzername oder Passwort falsch.', 401);
    }
    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$u['id'];
    out(['ok' => true, 'csrf' => $_SESSION['csrf']]);
}

$me = current_user();
if (!$me) fail('Nicht angemeldet', 401);
if ($_SERVER['REQUEST_METHOD'] === 'POST' && !hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF'] ?? '')) fail('Sitzung abgelaufen – bitte neu laden.', 419);
$isAdmin = $me['rolle'] === 'admin';
$needAdmin = function () use ($isAdmin) { if (!$isAdmin) fail('Nur für Admins.', 403); };

$KENNZAHLEN = kennzahlen_liste();

$heute = date('Y-m-d');
$TB = fn($n) => t($n);

switch ($a) {

// ---------- Sitzung ----------
case 'me':
    $kal = hash_hmac('sha256', 'kalender', oz_config()['cron_token'] ?? '');
    out([
        'user' => $me, 'csrf' => $_SESSION['csrf'], 'version' => OZ_VERSION,
        'kennzahlen' => $KENNZAHLEN,
        'personen' => array_values(array_filter(array_map('trim', explode(',', (string)setting('personen', $me['name']))))),
        'kuenstler' => setting('kuenstler', 'Ozee'),
        'base' => base_url(),
        'kalender_url' => base_url() . '/cal.php?t=' . substr($kal, 0, 32),
        'posteingang_neu' => (int)q_val('SELECT COUNT(*) FROM ' . t('mails') . " WHERE status = 'neu'"),
        'hat_postfach' => (bool)array_filter(postfaecher(), fn($p) => !empty($p['aktiv'])),
        'cron_url' => $isAdmin ? base_url() . '/cron.php?t=' . (oz_config()['cron_token'] ?? '') : null,
        'ki' => ki_aktiv(), 'theme' => setting('theme', 'ozee'),
        'dna' => ['kuenstler' => setting('kuenstler', 'Ozee'), 'genre' => setting('dna_genre'), 'vibe' => setting('dna_vibe'), 'referenzen' => setting('dna_referenzen'),
            'zielgruppe' => setting('dna_zielgruppe'), 'usp' => setting('dna_usp'), 'themen' => setting('dna_themen'), 'ton' => setting('dna_ton'), 'labels' => setting('dna_labels'), 'stadt' => setting('dna_stadt'),
            'farben' => (json_decode((string)setting('brand'), true) ?: [])['farben'] ?? []],
        'prefs' => json_decode((string)q_val("SELECT prefs FROM {$TB('users')} WHERE id = ?", [$me['id']])) ?: new stdClass(),
        'kanaele' => ['instagram' => (bool)meta_get('ig_token'), 'tiktok' => (bool)meta_get('tt_token'), 'spotify' => (bool)setting('spotify_artist'), 'youtube' => (bool)setting('youtube_channel')],
    ]);

case 'prefs_save':
    // Persönliche Ansichten speichern (gilt auf allen Geräten dieses Kontos)
    // Roh einlesen, damit leere Objekte {} nicht zu Listen [] werden
    $roh = json_decode((string)file_get_contents('php://input'));
    $json = json_encode($roh->prefs ?? new stdClass(), JSON_UNESCAPED_UNICODE);
    if (strlen($json) > 60000) fail('Zu viele Einstellungen.');
    q("UPDATE {$TB('users')} SET prefs = ? WHERE id = ?", [$json, $me['id']]);
    out(['ok' => true]);

case 'logout':
    $_SESSION = [];
    session_destroy();
    out(['ok' => true]);

// ---------- Dashboard ----------
case 'dashboard':
    // Automatischer Abgleich höchstens alle 12 Stunden
    $last = meta_get('last_sync');
    if ((setting('spotify_artist') || setting('youtube_channel') || meta_get('ig_token') || meta_get('tt_token')) && (!$last || strtotime($last) < time() - 12 * 3600)) {
        @set_time_limit(60);
        sync_all();
    }
    // Autopilot höchstens stündlich (falls kein Cron-Job läuft)
    $ap = meta_get('ap_lauf');
    if (!$ap || strtotime($ap) < time() - 3600) { try { autopilot(); } catch (Throwable $e) { protokoll('fehler', 'Autopilot: ' . $e->getMessage()); } }
    $kpis = [];
    foreach ($KENNZAHLEN as [$p, $k, $pl, $label]) {
        $akt = q_one("SELECT wert, datum FROM {$TB('metrics')} WHERE plattform=? AND kennzahl=? ORDER BY datum DESC LIMIT 1", [$p, $k]);
        if (!$akt) continue;
        $vor = q_one("SELECT wert, datum FROM {$TB('metrics')} WHERE plattform=? AND kennzahl=? AND datum <= ? ORDER BY datum DESC LIMIT 1",
            [$p, $k, date('Y-m-d', strtotime($akt['datum'] . ' -28 days'))]);
        $kpis[] = ['plattform' => $p, 'kennzahl' => $k, 'pl' => $pl, 'label' => $label, 'wert' => (int)$akt['wert'], 'datum' => $akt['datum'],
            'vorher' => $vor ? (int)$vor['wert'] : null, 'vorher_datum' => $vor['datum'] ?? null];
    }
    $hoerer = q_val("SELECT wert FROM {$TB('metrics')} WHERE plattform='spotify' AND kennzahl='hoerer' ORDER BY datum DESC LIMIT 1");
    $foll = q_val("SELECT wert FROM {$TB('metrics')} WHERE plattform='spotify' AND kennzahl='follower' ORDER BY datum DESC LIMIT 1");
    $next = q_one("SELECT * FROM {$TB('releases')} WHERE datum >= ? AND status <> 'verworfen' AND art = 'eigen' ORDER BY datum ASC LIMIT 1", [$heute]);
    // Fällige Release-Aufgaben: von 3 Tagen überfällig bis 10 Tage voraus
    $aufgaben = [];
    foreach (q_all("SELECT tk.*, r.titel AS release_titel, r.datum AS release_datum FROM {$TB('tasks')} tk JOIN {$TB('releases')} r ON r.id = tk.release_id WHERE tk.erledigt = 0 AND r.datum IS NOT NULL AND r.datum >= ?", [date('Y-m-d', strtotime('-60 days'))]) as $tk) {
        $f = date('Y-m-d', strtotime($tk['release_datum'] . ' ' . ($tk['offset_tage'] >= 0 ? '+' : '') . $tk['offset_tage'] . ' days'));
        if ($f <= date('Y-m-d', strtotime('+10 days'))) { $tk['faellig'] = $f; $aufgaben[] = $tk; }
    }
    usort($aufgaben, fn($x, $y) => strcmp($x['faellig'], $y['faellig']));
    $posts = q_all("SELECT * FROM {$TB('posts')} WHERE status <> 'online' AND datum IS NOT NULL AND datum <= ? ORDER BY datum ASC LIMIT 30", [date('Y-m-d', strtotime('+7 days'))]);
    $online30 = (int)q_val("SELECT COUNT(*) FROM {$TB('posts')} WHERE status = 'online' AND datum >= ?", [date('Y-m-d', strtotime('-30 days'))]);
    $klicks = q_all("SELECT l.slug, l.titel, SUM(CASE WHEN c.ziel <> '_view' THEN c.anzahl ELSE 0 END) AS klicks, SUM(CASE WHEN c.ziel = '_view' THEN c.anzahl ELSE 0 END) AS aufrufe FROM {$TB('clicks')} c JOIN {$TB('links')} l ON l.id = c.link_id WHERE c.datum >= ? GROUP BY l.id, l.slug, l.titel ORDER BY klicks DESC LIMIT 5", [date('Y-m-d', strtotime('-30 days'))]);
    $ideen = q_all("SELECT * FROM {$TB('ideas')} WHERE status = 'offen' ORDER BY (wirkung * 2 - aufwand) DESC, id DESC LIMIT 4");
    $verlauf = q_all("SELECT plattform, kennzahl, datum, wert FROM {$TB('metrics')} WHERE datum >= ? AND kennzahl IN ('follower','abonnenten','hoerer') ORDER BY datum", [date('Y-m-d', strtotime('-365 days'))]);
    $letzte = q_val("SELECT MAX(datum) FROM {$TB('metrics')} WHERE quelle = 'manuell'");
    out([
        'kpis' => $kpis,
        'conversion' => ($hoerer && $foll) ? round($foll / $hoerer * 100, 1) : null,
        'naechster_release' => $next,
        'aufgaben' => array_slice($aufgaben, 0, 12),
        'posts' => $posts,
        'online30' => $online30,
        'klicks' => $klicks,
        'ideen' => $ideen,
        'verlauf' => $verlauf,
        'fans' => (int)q_val("SELECT COUNT(*) FROM {$TB('fans')}"),
        'downloads' => (int)q_val("SELECT COALESCE(SUM(anzahl),0) FROM {$TB('downloads')}"),
        'fans_bestaetigt' => (int)q_val("SELECT COUNT(*) FROM {$TB('fans')} WHERE bestaetigt = 1 AND abgemeldet = 0"),
        'letzter_post' => q_val("SELECT MAX(datum) FROM {$TB('posts')} WHERE status = 'online'"),
        'heute_geplant' => (int)q_val("SELECT COUNT(*) FROM {$TB('posts')} WHERE datum = ? AND status <> 'online'", [$heute]),
        'saeulen30' => q_all("SELECT COALESCE(saeule, '') AS saeule, COUNT(*) AS n FROM {$TB('posts')} WHERE datum >= ? AND datum <= ? GROUP BY saeule", [date('Y-m-d', strtotime('-30 days')), date('Y-m-d', strtotime('+7 days'))]),
        'zeiten' => beste_zeiten(),
        'score' => profil_score()['score'],
        'events' => q_all("SELECT * FROM {$TB('events')} WHERE datum >= ? ORDER BY datum LIMIT 3", [$heute]),
        'serie' => posting_serie(),
        'posteingang' => q_all("SELECT kategorie, COUNT(*) AS n FROM {$TB('mails')} WHERE status = 'neu' GROUP BY kategorie"),
        'mails_wichtig' => q_all("SELECT id, von, von_name, betreff, kategorie, hinweis, datum FROM {$TB('mails')} WHERE status = 'neu' AND (kategorie IN ('booking','label','playlist','kollab','presse') OR kontakt_id IS NOT NULL OR bezug IS NOT NULL) ORDER BY datum DESC LIMIT 5"),
        'termine' => q_all("SELECT tm.*, NULL AS kalender FROM {$TB('termine')} tm WHERE tm.start >= ? AND tm.start < ? ORDER BY tm.start LIMIT 12", [$heute, date('Y-m-d', strtotime('+8 days'))]),
        'einnahmen30' => (float)q_val("SELECT COALESCE(SUM(betrag),0) FROM {$TB('revenue')} WHERE datum >= ?", [date('Y-m-d', strtotime('-30 days'))]),
        'artist' => json_decode((string)meta_get('spotify_artist_cache', 'null'), true),
        'sync' => ['zeit' => meta_get('last_sync'), 'ergebnis' => json_decode((string)meta_get('last_sync_result', '{}'), true)],
        'zahlen_alt' => $letzte ? (int)((time() - strtotime($letzte)) / 86400) : null,
        'followups' => array_merge(
            q_all("SELECT 'pitch' AS art, pi.id, pi.release_id, pi.followup, pl.name AS titel, r.titel AS zusatz FROM {$TB('pitches')} pi JOIN {$TB('playlists')} pl ON pl.id = pi.playlist_id JOIN {$TB('releases')} r ON r.id = pi.release_id WHERE pi.followup IS NOT NULL AND pi.followup <= ? AND pi.status = 'angefragt' ORDER BY pi.followup LIMIT 10", [date('Y-m-d', strtotime('+3 days'))]),
            q_all("SELECT 'kontakt' AS art, id, NULL AS release_id, followup, name AS titel, COALESCE(firma, typ) AS zusatz FROM {$TB('contacts')} WHERE followup IS NOT NULL AND followup <= ? ORDER BY followup LIMIT 10", [date('Y-m-d', strtotime('+3 days'))])
        ),
        'pitches_next' => $next ? q_all("SELECT status, COUNT(*) AS n FROM {$TB('pitches')} WHERE release_id = ? GROUP BY status", [$next['id']]) : [],
    ]);

// ---------- Zahlen ----------
case 'metrics_list':
    out(['rows' => q_all("SELECT * FROM {$TB('metrics')} ORDER BY datum DESC, plattform, kennzahl LIMIT 2000")]);

case 'metrics_save':
    $datum = $dateOrNull('datum') ?? $heute;
    $n = 0;
    foreach (($in['werte'] ?? []) as $key => $wert) {
        if ($wert === '' || $wert === null) continue;
        [$p, $k] = array_pad(explode('.', (string)$key, 2), 2, '');
        $ok = false;
        foreach ($KENNZAHLEN as $kz) if ($kz[0] === $p && $kz[1] === $k) $ok = true;
        if (!$ok) continue;
        $zahl = (int)preg_replace('/[^\d]/', '', (string)$wert);
        metric_store($p, $k, $zahl, $datum, 'manuell');
        $n++;
    }
    out(['ok' => true, 'gespeichert' => $n]);

case 'metric_delete':
    q("DELETE FROM {$TB('metrics')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

// ---------- Releases ----------
case 'releases_list':
    $rows = q_all("SELECT r.*, (SELECT COUNT(*) FROM {$TB('tasks')} tk WHERE tk.release_id = r.id) AS aufgaben, (SELECT COUNT(*) FROM {$TB('tasks')} tk WHERE tk.release_id = r.id AND tk.erledigt = 1) AS erledigt, (SELECT l.slug FROM {$TB('links')} l WHERE l.release_id = r.id LIMIT 1) AS link_slug FROM {$TB('releases')} r ORDER BY (r.datum IS NULL) DESC, r.datum DESC, r.id DESC");
    out(['rows' => $rows, 'spotify_sync' => meta_get('spotify_last_sync')]);

case 'release_get':
    $r = q_one("SELECT * FROM {$TB('releases')} WHERE id = ?", [$int('id', (int)($_GET['id'] ?? 0))]);
    if (!$r) fail('Release nicht gefunden', 404);
    $r['tasks'] = q_all("SELECT * FROM {$TB('tasks')} WHERE release_id = ? ORDER BY offset_tage, id", [$r['id']]);
    $r['posts'] = q_all("SELECT id, titel, plattform, status, datum FROM {$TB('posts')} WHERE release_id = ? ORDER BY datum", [$r['id']]);
    $r['link'] = q_one("SELECT id, slug FROM {$TB('links')} WHERE release_id = ? LIMIT 1", [$r['id']]);
    $r['soundcloud'] = $r['soundcloud_url'] ? q_one("SELECT views, likes, kommentare, shares FROM {$TB('social')} WHERE plattform = 'soundcloud' AND permalink = ?", [$r['soundcloud_url']]) : null;
    $r['supports'] = q_all("SELECT * FROM {$TB('supports')} WHERE release_id = ? ORDER BY datum DESC, id DESC", [$r['id']]);
    $r['pitch_stand'] = q_all("SELECT status, COUNT(*) AS n FROM {$TB('pitches')} WHERE release_id = ? GROUP BY status", [$r['id']]);
    out($r);

case 'release_save':
    $titel = (string)$v('titel');
    if ($titel === '') fail('Titel fehlt');
    $web = in_array($v('website'), ['auto', 'ankuendigen', 'nein'], true) ? $v('website') : 'auto';
    $f = [$titel, $v('artists'), $v('label'), $v('typ') ?: 'single', $dateOrNull('datum'), $v('status') ?: 'geplant', $v('cover_url'), $v('spotify_url'), $v('notizen'), $v('art') === 'erscheint_in' ? 'erscheint_in' : 'eigen', $v('soundcloud_url'), $web];
    if ($id = $int('id')) {
        q("UPDATE {$TB('releases')} SET titel=?, artists=?, label=?, typ=?, datum=?, status=?, cover_url=?, spotify_url=?, notizen=?, art=?, soundcloud_url=?, website=? WHERE id=?", [...$f, $id]);
    } else {
        q("INSERT INTO {$TB('releases')} (titel, artists, label, typ, datum, status, cover_url, spotify_url, notizen, art, soundcloud_url, website, created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", [...$f, now_db()]);
        $id = (int)db()->lastInsertId();
        if (!empty($in['checkliste'])) {
            foreach (explode("\n", (string)setting('checkliste', default_checklist())) as $zeile) {
                if (!preg_match('/^\s*([+-]?\d+)\s*\|\s*(.+)$/', $zeile, $m)) continue;
                q("INSERT INTO {$TB('tasks')} (release_id, titel, offset_tage) VALUES (?,?,?)", [$id, trim($m[2]), (int)$m[1]]);
            }
        }
    }
    out(['ok' => true, 'id' => $id]);

case 'release_delete':
    $id = $int('id');
    q("DELETE FROM {$TB('tasks')} WHERE release_id = ?", [$id]);
    q("UPDATE {$TB('posts')} SET release_id = NULL WHERE release_id = ?", [$id]);
    q("UPDATE {$TB('links')} SET release_id = NULL WHERE release_id = ?", [$id]);
    q("DELETE FROM {$TB('releases')} WHERE id = ?", [$id]);
    out(['ok' => true]);

case 'task_save':
    if ($id = $int('id')) {
        $set = []; $p = [];
        foreach (['titel' => 's', 'offset_tage' => 'i', 'erledigt' => 'i', 'person' => 's'] as $k => $typ) {
            if (!array_key_exists($k, $in)) continue;
            $set[] = "$k = ?"; $p[] = $typ === 'i' ? (int)$in[$k] : trim((string)$in[$k]);
        }
        if ($set) q("UPDATE {$TB('tasks')} SET " . implode(', ', $set) . ' WHERE id = ?', [...$p, $id]);
    } else {
        if ($v('titel') === '') fail('Aufgabe fehlt');
        q("INSERT INTO {$TB('tasks')} (release_id, titel, offset_tage, person) VALUES (?,?,?,?)", [$int('release_id'), $v('titel'), $int('offset_tage'), $v('person')]);
        $id = (int)db()->lastInsertId();
    }
    out(['ok' => true, 'id' => $id]);

case 'task_delete':
    q("DELETE FROM {$TB('tasks')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

case 'spotify_sync':
    try { out(['ok' => true] + spotify_sync()); } catch (Throwable $e) { fail($e->getMessage()); }

case 'youtube_sync':
    try { out(['ok' => true] + youtube_sync()); } catch (Throwable $e) { fail($e->getMessage()); }

// ---------- Content-Plan ----------
case 'posts_list':
    out(['rows' => q_all("SELECT p.*, r.titel AS release_titel FROM {$TB('posts')} p LEFT JOIN {$TB('releases')} r ON r.id = p.release_id ORDER BY (p.datum IS NULL), p.datum, p.id")]);

case 'post_save':
    $titel = (string)$v('titel');
    if ($titel === '') fail('Titel fehlt');
    $zahl = fn($k) => isset($in[$k]) && trim((string)$in[$k]) !== '' ? (int)preg_replace('/[^\d]/', '', (string)$in[$k]) : null;
    $f = [$titel, $v('plattform'), $v('format'), $v('status') ?: 'idee', $dateOrNull('datum'), $v('person'), $int('release_id') ?: null, $v('hook'), $v('caption'), $v('notizen'), $v('url'),
        $zahl('views'), $zahl('likes'), $zahl('kommentare'), $zahl('shares'), $zahl('saves'), $v('vorlage') ?: null, $v('saeule') ?: null,
        is_array($in['checkliste'] ?? null) ? json_encode($in['checkliste'], JSON_UNESCAPED_UNICODE) : (($in['checkliste'] ?? null) ?: null), now_db()];
    if ($id = $int('id')) {
        q("UPDATE {$TB('posts')} SET titel=?, plattform=?, format=?, status=?, datum=?, person=?, release_id=?, hook=?, caption=?, notizen=?, url=?, views=?, likes=?, kommentare=?, shares=?, saves=?, vorlage=?, saeule=?, checkliste=?, updated=? WHERE id=?", [...$f, $id]);
    } else {
        q("INSERT INTO {$TB('posts')} (titel, plattform, format, status, datum, person, release_id, hook, caption, notizen, url, views, likes, kommentare, shares, saves, vorlage, saeule, checkliste, updated, created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [...$f, now_db()]);
        $id = (int)db()->lastInsertId();
    }
    out(['ok' => true, 'id' => $id]);

case 'post_move':
    $felder = ['status = ?', 'updated = ?']; $p = [$v('status'), now_db()];
    if (array_key_exists('datum', $in)) { $felder[] = 'datum = ?'; $p[] = $dateOrNull('datum'); }
    q("UPDATE {$TB('posts')} SET " . implode(', ', $felder) . ' WHERE id = ?', [...$p, $int('id')]);
    out(['ok' => true]);

case 'post_delete':
    q("DELETE FROM {$TB('posts')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

// ---------- Ideen ----------
case 'ideas_list':
    out(['rows' => q_all("SELECT * FROM {$TB('ideas')} ORDER BY (status = 'offen') DESC, (wirkung * 2 - aufwand) DESC, id DESC")]);

case 'idea_save':
    if ($v('titel') === '') fail('Titel fehlt');
    $f = [$v('titel'), $v('beschreibung'), $v('format'), $v('plattform'), max(1, min(5, $int('wirkung', 3))), max(1, min(5, $int('aufwand', 3))), $v('status') ?: 'offen', $v('person')];
    if ($id = $int('id')) q("UPDATE {$TB('ideas')} SET titel=?, beschreibung=?, format=?, plattform=?, wirkung=?, aufwand=?, status=?, person=? WHERE id=?", [...$f, $id]);
    else { q("INSERT INTO {$TB('ideas')} (titel, beschreibung, format, plattform, wirkung, aufwand, status, person, created) VALUES (?,?,?,?,?,?,?,?,?)", [...$f, now_db()]); $id = (int)db()->lastInsertId(); }
    out(['ok' => true, 'id' => $id]);

case 'idea_delete':
    q("DELETE FROM {$TB('ideas')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

case 'idea_to_post':
    $i = q_one("SELECT * FROM {$TB('ideas')} WHERE id = ?", [$int('id')]);
    if (!$i) fail('Idee nicht gefunden', 404);
    q("INSERT INTO {$TB('posts')} (titel, plattform, format, status, datum, person, notizen, created, updated) VALUES (?,?,?,'skript',?,?,?,?,?)",
        [$i['titel'], $i['plattform'], $i['format'], $dateOrNull('datum'), $i['person'] ?: $me['name'], $i['beschreibung'], now_db(), now_db()]);
    $postId = (int)db()->lastInsertId();
    q("UPDATE {$TB('ideas')} SET status = 'geplant' WHERE id = ?", [$i['id']]);
    out(['ok' => true, 'post_id' => $postId]);

// ---------- Smart Links ----------
case 'links_list':
    $seit = date('Y-m-d', strtotime('-30 days'));
    $rows = q_all("SELECT l.*, r.titel AS release_titel, r.datum AS release_datum,
        (SELECT COALESCE(SUM(anzahl),0) FROM {$TB('clicks')} c WHERE c.link_id = l.id AND c.ziel = '_view') AS aufrufe,
        (SELECT COALESCE(SUM(anzahl),0) FROM {$TB('clicks')} c WHERE c.link_id = l.id AND c.ziel <> '_view') AS klicks,
        (SELECT COALESCE(SUM(anzahl),0) FROM {$TB('clicks')} c WHERE c.link_id = l.id AND c.ziel <> '_view' AND c.datum >= ?) AS klicks30
        FROM {$TB('links')} l LEFT JOIN {$TB('releases')} r ON r.id = l.release_id ORDER BY (l.slug = 'bio') DESC, l.id DESC", [$seit]);
    foreach ($rows as &$r) $r['ziele'] = json_decode((string)$r['ziele'], true) ?: [];
    out(['rows' => $rows]);

case 'link_stats':
    $id = $int('id', (int)($_GET['id'] ?? 0));
    out([
        'tage' => q_all("SELECT datum, SUM(CASE WHEN ziel = '_view' THEN anzahl ELSE 0 END) AS aufrufe, SUM(CASE WHEN ziel <> '_view' THEN anzahl ELSE 0 END) AS klicks FROM {$TB('clicks')} WHERE link_id = ? AND datum >= ? GROUP BY datum ORDER BY datum", [$id, date('Y-m-d', strtotime('-90 days'))]),
        'ziele' => q_all("SELECT ziel, SUM(anzahl) AS anzahl FROM {$TB('clicks')} WHERE link_id = ? AND ziel <> '_view' GROUP BY ziel ORDER BY anzahl DESC", [$id]),
        'quellen' => q_all("SELECT quelle, SUM(aufrufe) AS aufrufe, SUM(klicks) AS klicks FROM {$TB('quellen')} WHERE link_id = ? AND datum >= ? GROUP BY quelle ORDER BY aufrufe DESC", [$id, date('Y-m-d', strtotime('-90 days'))]),
        'quellen_namen' => LINK_QUELLEN_NAMEN,
    ]);

case 'link_save':
    $slug = slugify((string)($v('slug') ?: $v('titel')));
    if ($v('titel') === '') fail('Titel fehlt');
    $ziele = [];
    foreach (($in['ziele'] ?? []) as $z) {
        $url = trim((string)($z['url'] ?? ''));
        if ($url === '') continue;
        if (!preg_match('~^https?://~i', $url)) $url = 'https://' . $url;
        $key = preg_replace('/[^a-z0-9_]/', '', strtolower((string)($z['key'] ?? 'link'))) ?: 'link';
        $ziele[] = ['key' => substr($key, 0, 30), 'label' => trim((string)($z['label'] ?? '')), 'url' => $url];
    }
    $id = $int('id');
    if (q_val("SELECT id FROM {$TB('links')} WHERE slug = ? AND id <> ?", [$slug, $id])) fail("Die Adresse „{$slug}“ ist schon vergeben.");
    $f = [$slug, $v('titel'), $v('untertitel'), $v('cover_url'), $int('release_id') ?: null, json_encode($ziele, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $int('aktiv', 1)];
    if ($id) q("UPDATE {$TB('links')} SET slug=?, titel=?, untertitel=?, cover_url=?, release_id=?, ziele=?, aktiv=? WHERE id=?", [...$f, $id]);
    else { q("INSERT INTO {$TB('links')} (slug, titel, untertitel, cover_url, release_id, ziele, aktiv, created) VALUES (?,?,?,?,?,?,?,?)", [...$f, now_db()]); $id = (int)db()->lastInsertId(); }
    out(['ok' => true, 'id' => $id, 'slug' => $slug]);

case 'link_delete':
    q("DELETE FROM {$TB('clicks')} WHERE link_id = ?", [$int('id')]);
    q("DELETE FROM {$TB('quellen')} WHERE link_id = ?", [$int('id')]);
    q("DELETE FROM {$TB('links')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

// ---------- Downloads & Fans ----------
case 'downloads_list':
    out(['rows' => q_all("SELECT * FROM {$TB('downloads')} ORDER BY id DESC"),
         'max_upload' => min(ini_bytes(ini_get('upload_max_filesize')), ini_bytes(ini_get('post_max_size')))]);

case 'download_save':
    if ($v('titel') === '') fail('Titel fehlt');
    $id = $int('id');
    $slug = slugify((string)($v('slug') ?: $v('titel')));
    if (q_val("SELECT id FROM {$TB('downloads')} WHERE slug = ? AND id <> ?", [$slug, $id])) fail("Die Adresse „{$slug}“ ist schon vergeben.");
    $datei = null;
    if (!empty($_FILES['datei']['name'])) {
        $fl = $_FILES['datei'];
        if ($fl['error'] !== UPLOAD_ERR_OK) fail($fl['error'] === UPLOAD_ERR_INI_SIZE || $fl['error'] === UPLOAD_ERR_FORM_SIZE ? 'Datei ist größer als der Server erlaubt.' : 'Upload fehlgeschlagen (Code ' . $fl['error'] . ').');
        $ext = strtolower(pathinfo($fl['name'], PATHINFO_EXTENSION));
        $erlaubt = ['zip', 'rar', '7z', 'flp', 'fxp', 'fst', 'nmsv', 'wav', 'mp3', 'flac', 'aif', 'aiff', 'mid', 'midi', 'pdf', 'png', 'jpg'];
        if (!in_array($ext, $erlaubt, true)) fail('Dateityp .' . $ext . ' ist nicht erlaubt. Erlaubt: ' . implode(', ', $erlaubt));
        $ziel = 'dl_' . bin2hex(random_bytes(8)) . '.' . $ext;
        if (!move_uploaded_file($fl['tmp_name'], oz_wartung_dir() . '/daten/' . $ziel)) fail('Konnte die Datei nicht speichern.');
        $datei = [$ziel, basename($fl['name']), (int)$fl['size']];
    }
    $f = [$slug, $v('titel'), $v('beschreibung'), $v('cover_url'), $int('email_feld', 1), $int('aktiv', 1), $int('exklusiv', 0)];
    if ($id) {
        if ($datei) {
            $alt = q_val("SELECT datei FROM {$TB('downloads')} WHERE id = ?", [$id]);
            if ($alt) @unlink(oz_wartung_dir() . '/daten/' . basename($alt));
            q("UPDATE {$TB('downloads')} SET datei=?, original_name=?, groesse=? WHERE id=?", [...$datei, $id]);
        }
        q("UPDATE {$TB('downloads')} SET slug=?, titel=?, beschreibung=?, cover_url=?, email_feld=?, aktiv=?, exklusiv=? WHERE id=?", [...$f, $id]);
    } else {
        if (!$datei) fail('Bitte eine Datei auswählen.');
        q("INSERT INTO {$TB('downloads')} (slug, titel, beschreibung, cover_url, email_feld, aktiv, exklusiv, datei, original_name, groesse, created) VALUES (?,?,?,?,?,?,?,?,?,?,?)", [...$f, ...$datei, now_db()]);
        $id = (int)db()->lastInsertId();
    }
    out(['ok' => true, 'id' => $id, 'slug' => $slug]);

case 'download_delete':
    $alt = q_val("SELECT datei FROM {$TB('downloads')} WHERE id = ?", [$int('id')]);
    if ($alt) @unlink(oz_wartung_dir() . '/daten/' . basename($alt));
    q("DELETE FROM {$TB('downloads')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

case 'fans_list':
    out(['rows' => q_all("SELECT * FROM {$TB('fans')} ORDER BY id DESC")]);

case 'fans_csv':
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="ozee-fans-' . $heute . '.csv"');
    echo "\xEF\xBB\xBF" . "E-Mail;Quelle;Eingetragen\n";
    foreach (q_all("SELECT * FROM {$TB('fans')} ORDER BY id") as $r) echo $r['email'] . ';' . str_replace(';', ',', (string)$r['quelle']) . ';' . $r['created'] . "\n";
    exit;

case 'fan_delete':
    q("DELETE FROM {$TB('fans')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);


// ---------- Posteingang ----------
case 'posteingang':
    $where = []; $p = [];
    $status = (string)($_GET['status'] ?? 'offen');
    if ($status === 'offen') $where[] = "m.status IN ('neu','gelesen')";
    elseif (in_array($status, ['neu', 'gelesen', 'erledigt'], true)) { $where[] = 'm.status = ?'; $p[] = $status; }
    if (($k = (string)($_GET['kat'] ?? '')) !== '') {
        if ($k === 'wichtig') $where[] = "(m.kategorie IN ('booking','label','playlist','kollab','presse','fan') OR m.kontakt_id IS NOT NULL OR m.bezug IS NOT NULL)";
        else { $where[] = 'm.kategorie = ?'; $p[] = $k; }
    }
    if (($kt = (string)($_GET['konto'] ?? '')) !== '') { $where[] = 'm.konto = ?'; $p[] = $kt; }
    if (mb_strlen($qq = trim((string)($_GET['q'] ?? ''))) >= 2) {
        $like = '%' . str_replace(['\\', '%', '_'], '', $qq) . '%';
        $where[] = '(m.betreff LIKE ? OR m.von LIKE ? OR m.von_name LIKE ? OR m.text LIKE ?)'; array_push($p, $like, $like, $like, $like);
    }
    $rows = q_all("SELECT m.id, m.konto, m.von, m.von_name, m.betreff, m.datum, m.kategorie, m.status, m.kontakt_id, m.bezug, m.hinweis, m.anhaenge, SUBSTR(m.text, 1, 400) AS vorschau FROM {$TB('mails')} m" . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY m.datum DESC LIMIT 200', $p);
    foreach ($rows as &$r) { $r['vorschau'] = mb_substr(trim(preg_replace('/\s+/', ' ', preg_replace('/^>.*$/m', '', (string)$r['vorschau']))), 0, 160); }
    unset($r);
    $konten = [];
    foreach (postfaecher() as $pf) { $st = postfach_status($pf['id']); $konten[] = ['id' => $pf['id'], 'name' => $pf['name'] ?: $pf['email'], 'email' => $pf['email'], 'aktiv' => !empty($pf['aktiv']), 'abruf' => $st['abruf'] ?? null, 'fehler' => $st['fehler'] ?? null]; }
    out(['rows' => $rows, 'kategorien' => MAIL_KATEGORIEN,
        'zaehler' => q_all("SELECT kategorie, COUNT(*) AS n, SUM(CASE WHEN status = 'neu' THEN 1 ELSE 0 END) AS neu FROM {$TB('mails')} WHERE status IN ('neu','gelesen') GROUP BY kategorie"),
        'konten' => $konten, 'neu' => (int)q_val("SELECT COUNT(*) FROM {$TB('mails')} WHERE status = 'neu'")]);

case 'mail_get':
    $m = q_one("SELECT * FROM {$TB('mails')} WHERE id = ?", [$int('id', (int)($_GET['id'] ?? 0))]);
    if (!$m) fail('Mail nicht gefunden', 404);
    $m['war_neu'] = $m['status'] === 'neu';
    if ($m['war_neu']) { q("UPDATE {$TB('mails')} SET status = 'gelesen' WHERE id = ?", [$m['id']]); $m['status'] = 'gelesen'; }
    $pf = null; foreach (postfaecher() as $x) if ($x['id'] === $m['konto']) $pf = $x;
    $m['konto_name'] = $pf ? ($pf['name'] ?: $pf['email']) : $m['konto'];
    $m['konto_email'] = $pf['email'] ?? '';
    $m['webmail'] = $pf ? webmail_link($pf, $m) : '';
    $m['kontakt'] = $m['kontakt_id'] ? q_one("SELECT id, name, typ, firma FROM {$TB('contacts')} WHERE id = ?", [$m['kontakt_id']]) : null;
    $m['pitch'] = null;
    if (preg_match('/^pitch:(\d+)$/', (string)$m['bezug'], $bm)) $m['pitch'] = q_one("SELECT pi.id, pi.status, pi.release_id, pl.name AS playlist, r.titel FROM {$TB('pitches')} pi JOIN {$TB('playlists')} pl ON pl.id = pi.playlist_id JOIN {$TB('releases')} r ON r.id = pi.release_id WHERE pi.id = ?", [(int)$bm[1]]);
    $m['termin'] = datum_im_text($m['betreff'] . "\n" . $m['text']);
    $m['verlauf'] = $m['von'] ? q_all("SELECT id, betreff, datum, status FROM {$TB('mails')} WHERE von = ? AND id <> ? ORDER BY datum DESC LIMIT 6", [$m['von'], $m['id']]) : [];
    out($m);

case 'mail_status':
    $st = (string)$v('status');
    if (!in_array($st, ['neu', 'gelesen', 'erledigt'], true)) fail('Unbekannter Status');
    $ids = array_map('intval', (array)($in['ids'] ?? [$int('id')]));
    foreach ($ids as $id) q("UPDATE {$TB('mails')} SET status = ? WHERE id = ?", [$st, $id]);
    out(['ok' => true, 'neu' => (int)q_val("SELECT COUNT(*) FROM {$TB('mails')} WHERE status = 'neu'")]);

case 'mail_kategorie':
    $kat = (string)$v('kategorie');
    if (!isset(MAIL_KATEGORIEN[$kat])) fail('Unbekannte Kategorie');
    $m = q_one("SELECT * FROM {$TB('mails')} WHERE id = ?", [$int('id')]);
    if (!$m) fail('Mail nicht gefunden', 404);
    q("UPDATE {$TB('mails')} SET kategorie = ? WHERE id = ?", [$kat, $m['id']]);
    $n = 0;
    if (in_array($v('regel'), ['absender', 'domain'], true) && $m['von']) {
        $regeln = json_decode((string)meta_get('mail_regeln', '{}'), true) ?: [];
        $domain = substr(strrchr($m['von'], '@') ?: '', 1);
        $key = $v('regel') === 'absender' ? 'absender:' . $m['von'] : 'domain:' . $domain;
        $regeln[$key] = $kat;
        meta_set('mail_regeln', json_encode($regeln, JSON_UNESCAPED_UNICODE));
        $st = $v('regel') === 'absender' ? q("UPDATE {$TB('mails')} SET kategorie = ? WHERE von = ? AND status <> 'erledigt'", [$kat, $m['von']]) : q("UPDATE {$TB('mails')} SET kategorie = ? WHERE von LIKE ? AND status <> 'erledigt'", [$kat, '%@' . $domain]);
        $n = $st->rowCount();
    }
    out(['ok' => true, 'weitere' => max(0, $n - 1)]);

case 'mail_regeln':
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $regeln = json_decode((string)meta_get('mail_regeln', '{}'), true) ?: [];
        unset($regeln[(string)$v('key')]);
        meta_set('mail_regeln', json_encode($regeln, JSON_UNESCAPED_UNICODE));
    }
    out(['regeln' => json_decode((string)meta_get('mail_regeln', '{}'), true) ?: new stdClass()]);

case 'mail_sync':
    @set_time_limit(120);
    $auto = !empty($in['auto']);
    $r = mail_sync_alle($auto);
    out(['ok' => true, 'ergebnis' => $r, 'neu' => (int)q_val("SELECT COUNT(*) FROM {$TB('mails')} WHERE status = 'neu'")]);

case 'mail_aufraeumen':
    $kat = (string)$v('kategorie');
    $st = isset(MAIL_KATEGORIEN[$kat]) ? q("UPDATE {$TB('mails')} SET status = 'erledigt' WHERE kategorie = ? AND status <> 'erledigt'", [$kat]) : q("UPDATE {$TB('mails')} SET status = 'erledigt' WHERE status <> 'erledigt'");
    out(['ok' => true, 'n' => $st->rowCount()]);

case 'mail_antwort':
    $m = q_one("SELECT * FROM {$TB('mails')} WHERE id = ?", [$int('id')]);
    if (!$m) fail('Mail nicht gefunden', 404);
    $ziel = trim((string)$v('ziel')) ?: 'freundlich und professionell antworten';
    $prompt = "Du schreibst E-Mails für den Künstler " . setting('kuenstler', 'Ozee') . ".\n" . ki_kontext() . "\n\nEingegangene Mail (Kategorie: " . (MAIL_KATEGORIEN[$m['kategorie']][1] ?? $m['kategorie']) . ")\nVon: " . ($m['von_name'] ?: $m['von']) . "\nBetreff: " . $m['betreff'] . "\n\n" . mb_substr($m['text'], 0, 6000)
        . "\n\nAufgabe: Schreibe eine Antwort. Ziel: $ziel.\nAntworte in der Sprache der eingegangenen Mail, kurz, natürlich, ohne Floskeln. Gib nur den Mailtext aus (ohne Betreffzeile). Wo Infos fehlen (Gage, Termine), setze [eckige Klammern].";
    if (ki_aktiv()) { try { out(['text' => ki_anfrage($prompt, 900), 'ki' => true]); } catch (Throwable $e) { out(['prompt' => $prompt, 'ki' => false, 'fehler' => $e->getMessage()]); } }
    out(['prompt' => $prompt, 'ki' => false]);

case 'mail_auftritt':
    $m = q_one("SELECT * FROM {$TB('mails')} WHERE id = ?", [$int('id')]);
    if (!$m) fail('Mail nicht gefunden', 404);
    if ($v('titel') === '') fail('Titel fehlt');
    q("INSERT INTO {$TB('events')} (titel, ort, stadt, datum, zeit, notiz, oeffentlich, created) VALUES (?,?,?,?,?,?,?,?)",
        [$v('titel'), $v('ort'), $v('stadt'), $dateOrNull('datum'), $v('zeit'), trim('Anfrage von ' . ($m['von_name'] ?: $m['von']) . ' (' . $m['von'] . ")\nBetreff: " . $m['betreff'] . "\n" . $v('notiz')), $int('oeffentlich', 0), now_db()]);
    $eid = (int)db()->lastInsertId();
    q("UPDATE {$TB('mails')} SET bezug = ? WHERE id = ?", ['event:' . $eid, $m['id']]);
    protokoll('mail', 'Auftritt „' . $v('titel') . '“ aus Mail angelegt', '#/events');
    out(['ok' => true, 'id' => $eid]);

// ---------- Postfächer (nur Admins) ----------
case 'postfaecher_get':
    $needAdmin();
    $l = [];
    foreach (postfaecher() as $pf) { $st = postfach_status($pf['id']); $pf['pass'] = !empty($pf['pass']) ? '••••••••' : ''; $l[] = $pf + ['status' => $st, 'anzahl' => (int)q_val("SELECT COUNT(*) FROM {$TB('mails')} WHERE konto = ?", [$pf['id']])]; }
    out(['rows' => $l, 'openssl' => function_exists('openssl_encrypt')]);

case 'postfach_save':
    $needAdmin();
    $email = strtolower(trim((string)$v('email')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Bitte eine gültige Mail-Adresse.');
    $l = postfaecher(); $id = (string)$v('id'); $idx = null;
    foreach ($l as $i => $x) if ($x['id'] === $id) $idx = $i;
    $vg = postfach_vorgabe($email);
    $pf = $idx !== null ? $l[$idx] : ['id' => substr(bin2hex(random_bytes(6)), 0, 10), 'pass' => ''];
    $pf['name'] = mb_substr((string)$v('name'), 0, 60) ?: $email;
    $pf['email'] = $email;
    $pf['host'] = preg_replace('/[^a-z0-9.-]/i', '', (string)$v('host')) ?: $vg['host'];
    $pf['port'] = $int('port', 993) ?: 993;
    $pf['user'] = trim((string)$v('user')) ?: $email;
    $pf['ordner'] = trim((string)$v('ordner')) ?: 'INBOX';
    $pf['aktiv'] = $int('aktiv', 1) ? 1 : 0;
    $pass = (string)($in['pass'] ?? '');
    if ($pass !== '' && $pass !== '••••••••') $pf['pass'] = geheim_zu(str_contains($pf['host'], 'gmail') ? str_replace(' ', '', $pass) : $pass);
    if ($pf['pass'] === '') fail('Passwort fehlt.');
    // Erst testen, dann speichern
    try {
        $imap = new ImapVerbindung($pf['host'], (int)$pf['port']);
        $imap->befehl('LOGIN ' . imap_q($pf['user']) . ' ' . imap_q(geheim_auf($pf['pass'])));
        $anz = null; foreach ($imap->befehl('EXAMINE ' . imap_q($pf['ordner'])) as $z) if (preg_match('/^\* (\d+) EXISTS/i', $z['text'], $mm)) $anz = (int)$mm[1];
        $imap->abmelden();
    } catch (Throwable $e) { fail('Verbindung klappt noch nicht: ' . $e->getMessage()); }
    if ($idx !== null) $l[$idx] = $pf; else $l[] = $pf;
    postfaecher_speichern($l);
    protokoll('verbindung', 'Postfach ' . $email . ' verbunden');
    $r = null;
    if (!empty($in['abrufen'])) { try { $r = postfach_abrufen($pf); } catch (Throwable $e) { $r = ['fehler' => $e->getMessage()]; } }
    out(['ok' => true, 'id' => $pf['id'], 'im_postfach' => $anz, 'abruf' => $r ? ['neu' => $r['neu'] ?? 0, 'fehler' => $r['fehler'] ?? null] : null]);

case 'postfach_delete':
    $needAdmin();
    $id = (string)$v('id');
    postfaecher_speichern(array_filter(postfaecher(), fn($x) => $x['id'] !== $id));
    meta_set('pf_' . $id, '{}');
    if (!empty($in['mails'])) q("DELETE FROM {$TB('mails')} WHERE konto = ?", [$id]);
    out(['ok' => true]);

// ---------- Kalender-Import ----------
case 'kalender_get':
    $l = [];
    foreach (kalender_liste() as $k) { $st = json_decode((string)meta_get('kal_' . $k['id'], '{}'), true) ?: []; if (!$isAdmin) unset($k['url']); else $k['url_kurz'] = preg_replace('~^(https://[^/]+/).{10,}(.{6})$~', '$1…$2', $k['url']); $l[] = $k + ['status' => $st]; }
    out(['rows' => $l]);

case 'kalender_save':
    $needAdmin();
    $url = trim((string)$v('url'));
    $url = preg_replace('~^webcals?://~i', 'https://', $url);
    $l = kalender_liste(); $id = (string)$v('id'); $idx = null;
    foreach ($l as $i => $x) if ($x['id'] === $id) $idx = $i;
    $k = $idx !== null ? $l[$idx] : ['id' => substr(bin2hex(random_bytes(6)), 0, 10)];
    if ($url !== '' && !str_contains($url, '…')) {
        if (!preg_match('~^https://~i', $url)) fail('Die Kalender-Adresse muss mit https:// beginnen.');
        $k['url'] = $url;
    }
    if (empty($k['url'])) fail('Kalender-Adresse fehlt.');
    $k['name'] = mb_substr((string)$v('name'), 0, 60) ?: 'Kalender';
    $k['art'] = $v('art') === 'auftritte' ? 'auftritte' : 'termine';
    $k['oeffentlich'] = $int('oeffentlich', 1) ? 1 : 0;
    try { $r = kalender_abgleichen($k); } catch (Throwable $e) { fail($e->getMessage()); }
    if ($idx !== null) $l[$idx] = $k; else $l[] = $k;
    kalender_liste_speichern($l);
    meta_set('kal_' . $k['id'], json_encode(['abruf' => now_db(), 'fehler' => null] + $r, JSON_UNESCAPED_UNICODE));
    protokoll('verbindung', 'Kalender „' . $k['name'] . '“ verbunden (' . $r['termine'] . ' Termine)');
    out(['ok' => true] + $r);

case 'kalender_delete':
    $needAdmin();
    $id = (string)$v('id');
    kalender_liste_speichern(array_filter(kalender_liste(), fn($x) => $x['id'] !== $id));
    q("DELETE FROM {$TB('termine')} WHERE quelle = ?", [$id]);
    q("UPDATE {$TB('events')} SET kal_uid = NULL WHERE kal_uid LIKE ?", [$id . ':%']);
    out(['ok' => true]);

case 'kalender_sync':
    out(['ok' => true, 'ergebnis' => kalender_sync_alle()]);

case 'termine':
    $von = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($_GET['von'] ?? '')) ? $_GET['von'] : date('Y-m-d', strtotime('-7 days'));
    $bis = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($_GET['bis'] ?? '')) ? $_GET['bis'] : date('Y-m-d', strtotime('+60 days'));
    $namen = []; foreach (kalender_liste() as $k) $namen[$k['id']] = $k['name'];
    $rows = q_all("SELECT * FROM {$TB('termine')} WHERE start >= ? AND start < ? ORDER BY start LIMIT 500", [$von, date('Y-m-d', strtotime($bis . ' +1 day'))]);
    foreach ($rows as &$r) $r['kalender'] = $namen[$r['quelle']] ?? '';
    unset($r);
    out(['rows' => $rows]);

// ---------- Verbindungen: Überblick ----------
case 'verbindungen':
    $sync = json_decode((string)meta_get('last_sync_result', '{}'), true) ?: [];
    $kz = fn($p) => q_one("SELECT MAX(datum) AS d FROM {$TB('metrics')} WHERE plattform = ? AND quelle = 'auto'", [$p])['d'] ?? null;
    $ig = ig_token(); $tt = tt_token();
    $pfs = []; foreach (postfaecher() as $pf) { $st = postfach_status($pf['id']); $pfs[] = ['id' => $pf['id'], 'name' => $pf['name'], 'email' => $pf['email'], 'aktiv' => !empty($pf['aktiv']), 'abruf' => $st['abruf'] ?? null, 'fehler' => $st['fehler'] ?? null]; }
    $kals = []; foreach (kalender_liste() as $k) { $st = json_decode((string)meta_get('kal_' . $k['id'], '{}'), true) ?: []; $kals[] = ['id' => $k['id'], 'name' => $k['name'], 'art' => $k['art'] ?? 'termine', 'abruf' => $st['abruf'] ?? null, 'fehler' => $st['fehler'] ?? null, 'termine' => $st['termine'] ?? null]; }
    out([
        'spotify' => ['an' => (bool)(setting('spotify_client_id') && setting('spotify_artist')), 'zeit' => meta_get('spotify_last_sync'), 'fehler' => $sync['spotify']['fehler'] ?? null],
        'youtube' => ['an' => (bool)(setting('youtube_key') && setting('youtube_channel')), 'zeit' => meta_get('youtube_last_sync'), 'fehler' => $sync['youtube']['fehler'] ?? null],
        'instagram' => ['an' => (bool)$ig, 'zeit' => meta_get('ig_last_sync'), 'fehler' => $sync['instagram']['fehler'] ?? null, 'user' => $ig['user'] ?? null],
        'tiktok' => ['an' => (bool)$tt, 'zeit' => meta_get('tt_last_sync'), 'fehler' => $sync['tiktok']['fehler'] ?? null, 'user' => $tt['user'] ?? null],
        'soundcloud' => ['an' => (bool)(setting('sc_client_id') && setting('sc_profil')), 'zeit' => meta_get('sc_last_sync'), 'fehler' => $sync['soundcloud']['fehler'] ?? null],
        'ki' => ['an' => ki_aktiv()],
        'mail_versand' => ['an' => (bool)setting('mail_from'), 'absender' => setting('mail_from')],
        'postfaecher' => $pfs, 'kalender' => $kals,
        'push' => ['an' => trim((string)setting('push_url')) !== '', 'art' => setting('push_art', 'ntfy'), 'themen' => array_values(array_filter(explode(',', (string)setting('push_themen', 'mail_wichtig,release,kalender,fehler')))), 'alle_themen' => PUSH_THEMEN, 'url' => $isAdmin ? setting('push_url') : null],
        'autopilot' => ['link' => setting('autopilot_link', '1') !== '0', 'newsletter' => setting('autopilot_newsletter', '1') !== '0', 'lauf' => meta_get('ap_lauf')],
        'cron' => ['lauf' => meta_get('cron_lauf'), 'url' => $isAdmin ? base_url() . '/cron.php?t=' . (oz_config()['cron_token'] ?? '') : null],
        'website' => ['feed' => base_url() . '/feed.php', 'releases' => (int)q_val("SELECT COUNT(*) FROM {$TB('releases')} WHERE status <> 'verworfen' AND datum IS NOT NULL AND datum <= ? AND COALESCE(website,'auto') <> 'nein'", [$heute])],
        'kalender_abo' => base_url() . '/cal.php?t=' . substr(hash_hmac('sha256', 'kalender', oz_config()['cron_token'] ?? ''), 0, 32),
        'protokoll' => q_all("SELECT * FROM {$TB('protokoll')} ORDER BY id DESC LIMIT 40"),
    ]);

case 'push_test':
    $needAdmin();
    try { push_senden('✅ Ozee HQ ist verbunden', 'So sehen ab jetzt die Benachrichtigungen aus.', base_url() . '/#/verbindungen', ['url' => (string)$v('url'), 'art' => (string)$v('art') ?: 'ntfy']); }
    catch (Throwable $e) { fail($e->getMessage()); }
    out(['ok' => true]);

case 'autopilot_jetzt':
    out(['ok' => true, 'log' => autopilot()]);

// ---------- Website (ozeemusic.com) ----------
case 'website':
    $feed = website_feed();
    $rows = q_all("SELECT id, titel, artists, datum, art, status, cover_url, COALESCE(website, 'auto') AS website, (SELECT l.slug FROM {$TB('links')} l WHERE l.release_id = r.id LIMIT 1) AS link_slug FROM {$TB('releases')} r WHERE status <> 'verworfen' ORDER BY (datum IS NULL) DESC, datum DESC LIMIT 200");
    out(['feed' => $feed, 'releases' => $rows, 'feed_url' => base_url() . '/feed.php', 'embed_url' => base_url() . '/assets/embed.js?v=' . OZ_VERSION]);

case 'release_website':
    $w = (string)$v('website');
    if (!in_array($w, ['auto', 'ankuendigen', 'nein'], true)) fail('Ungültig');
    q("UPDATE {$TB('releases')} SET website = ? WHERE id = ?", [$w, $int('id')]);
    out(['ok' => true]);

// ---------- Einstellungen & Team ----------
case 'settings_get':
    $s = settings_all();
    if (!$isAdmin) { unset($s['push_url'], $s['spotify_client_secret'], $s['youtube_key'], $s['anthropic_key'], $s['ig_app_secret'], $s['tt_client_secret'], $s['sc_client_secret']); }
    else {
        // Geheimnisse nie im Klartext zurückschicken
        foreach (['spotify_client_secret', 'youtube_key', 'anthropic_key', 'ig_app_secret', 'tt_client_secret', 'sc_client_secret'] as $k) if (!empty($s[$k])) $s[$k] = '••••••••';
    }
    $s['checkliste'] = $s['checkliste'] ?? default_checklist();
    $s['genre_keywords'] = $s['genre_keywords'] ?? implode(', ', genre_begriffe());
    $s['pitch_vorlage'] = ($s['pitch_vorlage'] ?? '') ?: default_pitch_vorlage();
    out(['settings' => $s, 'spotify_last_sync' => meta_get('spotify_last_sync'), 'youtube_last_sync' => meta_get('youtube_last_sync')]);

case 'settings_save':
    $needAdmin();
    $s = settings_all();
    $felder = ['kuenstler', 'personen', 'spotify_client_id', 'spotify_client_secret', 'spotify_artist', 'youtube_key', 'youtube_channel', 'checkliste',
        'bio_text', 'farbe', 'impressum_url', 'datenschutz_url', 'hashtags', 'genre_keywords', 'pitch_vorlage',
        'dna_genre', 'dna_vibe', 'dna_referenzen', 'dna_zielgruppe', 'dna_usp', 'dna_themen', 'dna_ton', 'dna_labels', 'dna_stadt',
        'bio_kurz', 'bio_lang', 'booking_email', 'booking_name', 'epk_aktiv', 'epk_highlights', 'epk_video', 'brand', 'theme',
        'anthropic_key', 'ki_modell', 'mail_from', 'fan_reward', 'fan_reward_schwelle', 'fan_box_text',
        'ig_app_id', 'ig_app_secret', 'tt_client_key', 'tt_client_secret', 'sc_client_id', 'sc_client_secret', 'sc_profil', 'posts_pro_woche', 'bericht_mail', 'push_url', 'push_art', 'push_themen', 'autopilot_link', 'autopilot_newsletter', 'link_instagram', 'link_tiktok', 'link_youtube', 'link_soundcloud', 'link_beatport', 'link_website'];
    foreach ($felder as $k) {
        if (!array_key_exists($k, $in)) continue;
        $val = trim((string)$in[$k]);
        if (in_array($k, ['spotify_client_secret', 'youtube_key', 'anthropic_key', 'ig_app_secret', 'tt_client_secret', 'sc_client_secret'], true) && $val === '••••••••') continue;
        $s[$k] = $val;
    }
    meta_set('settings', json_encode($s, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    meta_set('spotify_token', '{}');
    out(['ok' => true]);

case 'oauth_status':
    $ig = ig_token(); $tt = tt_token();
    out(['instagram' => $ig ? ['user' => $ig['user'] ?? '', 'bis' => date('Y-m-d', (int)$ig['bis']), 'sync' => meta_get('ig_last_sync')] : null,
         'tiktok' => $tt ? ['user' => $tt['user'] ?? '', 'bis' => date('Y-m-d', (int)($tt['refresh_bis'] ?? 0)), 'sync' => meta_get('tt_last_sync')] : null,
         'soundcloud' => setting('sc_client_id') && setting('sc_profil') ? ['user' => (json_decode((string)meta_get('sc_user', '{}'), true) ?: [])['name'] ?? '', 'sync' => meta_get('sc_last_sync')] : null,
         'redirect' => oauth_redirect_uri()]);

case 'oauth_trennen':
    $needAdmin();
    if ($v('plattform') === 'soundcloud') { $st = settings_all(); unset($st['sc_client_id'], $st['sc_client_secret']); meta_set('settings', json_encode($st, JSON_UNESCAPED_UNICODE)); meta_set('sc_token', '{}'); }
    else meta_set($v('plattform') === 'tiktok' ? 'tt_token' : 'ig_token', '');
    out(['ok' => true]);

case 'ig_token_setzen':
    $needAdmin();
    $tok = trim((string)$v('token'));
    if (strlen($tok) < 30) fail('Das sieht nicht nach einem Instagram-Token aus.');
    ig_token_set($tok, 5184000);
    try { $r = instagram_sync(); out(['ok' => true] + $r); } catch (Throwable $e) { meta_set('ig_token', ''); fail('Instagram: ' . $e->getMessage()); }

case 'social_sync':
    @set_time_limit(120);
    try { out(['ok' => true] + match ((string)$v('plattform')) { 'tiktok' => tiktok_sync(), 'soundcloud' => soundcloud_sync(), default => instagram_sync() }); } catch (Throwable $e) { fail($e->getMessage()); }

case 'social_list':
    $pl = (string)($_GET['plattform'] ?? $v('plattform'));
    $rows = q_all("SELECT s.*, p.id AS post_id, p.titel AS post_titel, p.format AS post_format FROM {$TB('social')} s LEFT JOIN {$TB('posts')} p ON p.social_id = s.id WHERE (? = '' OR s.plattform = ?) ORDER BY s.zeit DESC LIMIT 120", [$pl, $pl]);
    out(['rows' => $rows, 'zeiten' => beste_zeiten()]);

case 'social_import':
    // Post von Instagram/TikTok in den Content-Plan übernehmen (für die Format-Auswertung)
    $sp = q_one("SELECT * FROM {$TB('social')} WHERE id = ?", [$int('id')]);
    if (!$sp) fail('Nicht gefunden', 404);
    if ($pid = q_val("SELECT id FROM {$TB('posts')} WHERE social_id = ?", [$sp['id']])) out(['ok' => true, 'id' => (int)$pid]);
    $titel = trim(mb_substr(preg_replace('/\s+/', ' ', preg_replace('/#\S+/', '', (string)$sp['text'])), 0, 80)) ?: ucfirst($sp['plattform']) . '-Post';
    q("INSERT INTO {$TB('posts')} (titel, plattform, format, status, datum, caption, url, views, likes, kommentare, shares, saves, social_id, saeule, vorlage, created, updated) VALUES (?,?,?,'online',?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [$titel, $sp['plattform'], $v('format') ?: null, substr((string)$sp['zeit'], 0, 10), $sp['text'], $sp['permalink'], $sp['views'], $sp['likes'], $sp['kommentare'], $sp['shares'], $sp['saves'], $sp['id'], $v('saeule') ?: null, $v('vorlage') ?: null, now_db(), now_db()]);
    out(['ok' => true, 'id' => (int)db()->lastInsertId()]);

// ---------- KI ----------
case 'ki_status':
    out(['aktiv' => ki_aktiv(), 'kontext' => ki_kontext()]);

case 'ki_run':
    @set_time_limit(90);
    $prompt = trim((string)($in['prompt'] ?? ''));
    if ($prompt === '' || mb_strlen($prompt) > 12000) fail('Prompt fehlt oder ist zu lang.');
    try { out(['text' => ki_anfrage($prompt, max(300, min(4000, $int('max', 1800))))]); } catch (Throwable $e) { fail($e->getMessage()); }

// ---------- Profil-Score & Kampagnen ----------
case 'profil_score':
    out(profil_score());

case 'kampagne':
    $r = q_one("SELECT * FROM {$TB('releases')} WHERE id = ?", [$int('id', (int)($_GET['id'] ?? 0))]);
    if (!$r) fail('Release nicht gefunden', 404);
    out(kampagne_check($r));

case 'release_ziele_save':
    $z = [];
    foreach (['klicks', 'follower', 'views', 'posts', 'presaves', 'tage'] as $k) if (isset($in[$k]) && $in[$k] !== '') $z[$k] = max(0, (int)$in[$k]);
    q("UPDATE {$TB('releases')} SET ziele = ? WHERE id = ?", [json_encode($z), $int('id')]);
    out(['ok' => true]);

// ---------- Fans & Newsletter ----------
case 'fan_save':
    $mail = strtolower(trim((string)$v('email')));
    if (!filter_var($mail, FILTER_VALIDATE_EMAIL)) fail('E-Mail ungültig.');
    if ($id = $int('id')) q("UPDATE {$TB('fans')} SET email=?, name=?, interessen=? WHERE id=?", [$mail, $v('name'), $v('interessen'), $id]);
    else {
        // Manuell eingetragene Fans (z. B. vom Merch-Stand) brauchen trotzdem eine Bestätigung per Mail
        if (q_val("SELECT id FROM {$TB('fans')} WHERE email = ?", [$mail])) fail('Diese Adresse ist schon drin.');
        q("INSERT INTO {$TB('fans')} (email, name, interessen, quelle, token, ref_code, created) VALUES (?,?,?,?,?,?,?)", [$mail, $v('name'), $v('interessen'), $v('quelle') ?: 'manuell', fan_token(), fan_ref_code(), now_db()]);
        $id = (int)db()->lastInsertId();
    }
    out(['ok' => true, 'id' => $id]);

case 'fans_bestaetigung_senden':
    // Bestätigungs-Mail an alle, die noch nicht bestätigt haben (max. 40 pro Aufruf)
    $rows = q_all("SELECT * FROM {$TB('fans')} WHERE bestaetigt = 0 AND abgemeldet = 0 ORDER BY id LIMIT 40 OFFSET " . max(0, $int('offset')));
    $ok = 0;
    foreach ($rows as $f) {
        if (!$f['token']) { $f['token'] = fan_token(); q("UPDATE {$TB('fans')} SET token = ?, ref_code = COALESCE(ref_code, ?) WHERE id = ?", [$f['token'], fan_ref_code(), $f['id']]); }
        try { if (fan_bestaetigungs_mail($f)) $ok++; } catch (Throwable $e) { fail($e->getMessage()); }
    }
    out(['ok' => true, 'gesendet' => $ok, 'weiter' => count($rows) === 40]);

case 'newsletters_list':
    out(['rows' => q_all("SELECT * FROM {$TB('newsletters')} ORDER BY id DESC"),
         'empfaenger' => (int)q_val("SELECT COUNT(*) FROM {$TB('fans')} WHERE bestaetigt = 1 AND abgemeldet = 0"),
         'interessen' => q_all("SELECT interessen FROM {$TB('fans')} WHERE bestaetigt = 1 AND abgemeldet = 0 AND interessen IS NOT NULL AND interessen <> ''"),
         'mail_from' => setting('mail_from')]);

case 'newsletter_save':
    if ($v('betreff') === '') fail('Betreff fehlt');
    $f = [$v('betreff'), (string)($in['text'] ?? ''), $int('release_id') ?: null, $v('zielgruppe')];
    if ($id = $int('id')) q("UPDATE {$TB('newsletters')} SET betreff=?, text=?, release_id=?, zielgruppe=? WHERE id=? AND gesendet = 0", [...$f, $id]);
    else { q("INSERT INTO {$TB('newsletters')} (betreff, text, release_id, zielgruppe, created) VALUES (?,?,?,?,?)", [...$f, now_db()]); $id = (int)db()->lastInsertId(); }
    out(['ok' => true, 'id' => $id]);

case 'newsletter_delete':
    q("DELETE FROM {$TB('newsletters')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

case 'newsletter_test':
    $nl = q_one("SELECT * FROM {$TB('newsletters')} WHERE id = ?", [$int('id')]);
    if (!$nl) fail('Nicht gefunden', 404);
    try { $ok = mail_senden(mail_absender(), '[TEST] ' . $nl['betreff'], newsletter_text($nl, ['name' => $me['name'], 'token' => 'test', 'ref_code' => 'test'])); }
    catch (Throwable $e) { fail($e->getMessage()); }
    out(['ok' => $ok, 'an' => mail_absender()]);

case 'newsletter_send':
    // Verschickt in Häppchen von 40, damit der Server nicht als Spam-Schleuder auffällt. Das Cockpit ruft wiederholt auf.
    @set_time_limit(120);
    $nl = q_one("SELECT * FROM {$TB('newsletters')} WHERE id = ?", [$int('id')]);
    if (!$nl) fail('Nicht gefunden', 404);
    $ziel = trim((string)$nl['zielgruppe']);
    $sql = "SELECT * FROM {$TB('fans')} WHERE bestaetigt = 1 AND abgemeldet = 0 AND id > ?" . ($ziel ? ' AND interessen LIKE ?' : '') . ' ORDER BY id LIMIT 40';
    $par = [$int('ab')]; if ($ziel) $par[] = '%' . $ziel . '%';
    $rows = q_all($sql, $par);
    $n = 0; $letzte = $int('ab');
    foreach ($rows as $f) {
        $ok = mail_senden($f['email'], $nl['betreff'], newsletter_text($nl, $f), ['List-Unsubscribe: <' . abmelde_link($f) . '>']);
        if ($ok) $n++;
        $letzte = (int)$f['id'];
        usleep(150000);
    }
    q("UPDATE {$TB('newsletters')} SET empfaenger = empfaenger + ?, gesendet = 1, gesendet_am = COALESCE(gesendet_am, ?) WHERE id = ?", [$n, now_db(), $nl['id']]);
    out(['ok' => true, 'gesendet' => $n, 'ab' => $letzte, 'weiter' => count($rows) === 40]);

// ---------- Auftritte ----------
case 'events_list':
    out(['rows' => q_all("SELECT * FROM {$TB('events')} ORDER BY datum DESC")]);
case 'event_save':
    if ($v('titel') === '') fail('Titel fehlt');
    $f = [$v('titel'), $v('ort'), $v('stadt'), $dateOrNull('datum'), $v('zeit'), $v('ticket_url'), $v('notiz'), $int('oeffentlich', 1)];
    if ($id = $int('id')) q("UPDATE {$TB('events')} SET titel=?, ort=?, stadt=?, datum=?, zeit=?, ticket_url=?, notiz=?, oeffentlich=? WHERE id=?", [...$f, $id]);
    else { q("INSERT INTO {$TB('events')} (titel, ort, stadt, datum, zeit, ticket_url, notiz, oeffentlich, created) VALUES (?,?,?,?,?,?,?,?,?)", [...$f, now_db()]); $id = (int)db()->lastInsertId(); }
    out(['ok' => true, 'id' => $id]);
case 'event_delete':
    q("DELETE FROM {$TB('events')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

// ---------- Einnahmen ----------
case 'revenue_list':
    out(['rows' => q_all("SELECT rv.*, r.titel AS release_titel FROM {$TB('revenue')} rv LEFT JOIN {$TB('releases')} r ON r.id = rv.release_id ORDER BY rv.datum DESC, rv.id DESC LIMIT 1000")]);
case 'revenue_save':
    $betrag = (float)str_replace(',', '.', preg_replace('/[^\d,.-]/', '', (string)$v('betrag')));
    if (!$betrag) fail('Betrag fehlt');
    $f = [$dateOrNull('datum') ?? $heute, $v('quelle') ?: 'sonstiges', $betrag, $int('release_id') ?: null, $v('notiz')];
    if ($id = $int('id')) q("UPDATE {$TB('revenue')} SET datum=?, quelle=?, betrag=?, release_id=?, notiz=? WHERE id=?", [...$f, $id]);
    else { q("INSERT INTO {$TB('revenue')} (datum, quelle, betrag, release_id, notiz, created) VALUES (?,?,?,?,?,?)", [...$f, now_db()]); $id = (int)db()->lastInsertId(); }
    out(['ok' => true, 'id' => $id]);
case 'revenue_delete':
    q("DELETE FROM {$TB('revenue')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

// ---------- Medien (Pressefotos, Logos, Cover) ----------
case 'media_list':
    out(['rows' => q_all("SELECT * FROM {$TB('media')} ORDER BY id DESC"), 'max_upload' => min(ini_bytes(ini_get('upload_max_filesize')), ini_bytes(ini_get('post_max_size')))]);
case 'media_upload':
    if (empty($_FILES['datei']['name']) || $_FILES['datei']['error'] !== UPLOAD_ERR_OK) fail('Upload fehlgeschlagen.');
    $ext = strtolower(pathinfo($_FILES['datei']['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf'], true)) fail('Erlaubt: JPG, PNG, WEBP, GIF, PDF');
    $ziel = 'm_' . bin2hex(random_bytes(8)) . '.' . $ext;
    if (!move_uploaded_file($_FILES['datei']['tmp_name'], oz_wartung_dir() . '/daten/' . $ziel)) fail('Konnte nicht speichern.');
    q("INSERT INTO {$TB('media')} (typ, titel, datei, original_name, groesse, oeffentlich, created) VALUES (?,?,?,?,?,?,?)",
        [$v('typ') ?: 'presse', $v('titel') ?: pathinfo($_FILES['datei']['name'], PATHINFO_FILENAME), $ziel, basename($_FILES['datei']['name']), (int)$_FILES['datei']['size'], $int('oeffentlich', 1), now_db()]);
    out(['ok' => true, 'id' => (int)db()->lastInsertId()]);
case 'media_delete':
    $d = q_val("SELECT datei FROM {$TB('media')} WHERE id = ?", [$int('id')]);
    if ($d) @unlink(oz_wartung_dir() . '/daten/' . basename($d));
    q("DELETE FROM {$TB('media')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

case 'sync_all':
    @set_time_limit(90);
    out(['ok' => true, 'ergebnis' => sync_all()]);

case 'users_list':
    out(['rows' => q_all("SELECT id, login, name, rolle, created FROM {$TB('users')} ORDER BY id")]);

case 'user_save':
    $id = $int('id');
    if ($id !== (int)$me['id']) $needAdmin();
    $pass = (string)($in['pass'] ?? '');
    if ($pass !== '' && strlen($pass) < 8) fail('Passwort: mindestens 8 Zeichen.');
    $rolle = $isAdmin && in_array($v('rolle'), ['admin', 'team'], true) ? $v('rolle') : null;
    if ($id) {
        if ($id === (int)$me['id'] && $rolle === 'team' && (int)q_val("SELECT COUNT(*) FROM {$TB('users')} WHERE rolle = 'admin'") < 2) fail('Du bist der letzte Admin.');
        if ($v('name') !== '') q("UPDATE {$TB('users')} SET name = ? WHERE id = ?", [$v('name'), $id]);
        if ($rolle) q("UPDATE {$TB('users')} SET rolle = ? WHERE id = ?", [$rolle, $id]);
        if ($pass !== '') q("UPDATE {$TB('users')} SET pass_hash = ? WHERE id = ?", [password_hash($pass, PASSWORD_DEFAULT), $id]);
    } else {
        $login = strtolower((string)$v('login'));
        if (!preg_match('/^[a-z0-9._-]{2,64}$/', $login)) fail('Benutzername: 2–64 Zeichen, nur Buchstaben, Zahlen, . _ -');
        if ($pass === '') fail('Passwort fehlt.');
        if (q_val("SELECT id FROM {$TB('users')} WHERE login = ?", [$login])) fail('Benutzername ist schon vergeben.');
        q("INSERT INTO {$TB('users')} (login, name, pass_hash, rolle, created) VALUES (?,?,?,?,?)", [$login, $v('name') ?: $login, password_hash($pass, PASSWORD_DEFAULT), $rolle ?: 'team', now_db()]);
        $id = (int)db()->lastInsertId();
    }
    out(['ok' => true, 'id' => $id]);

case 'user_delete':
    $needAdmin();
    if ($int('id') === (int)$me['id']) fail('Du kannst dich nicht selbst löschen.');
    q("DELETE FROM {$TB('users')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

// ---------- Playlist-Finder & Pitches ----------
case 'playlists_search':
    @set_time_limit(120);
    $rid = $int('release_id') ?: null;
    $begriffe = is_array($in['begriffe'] ?? null) ? $in['begriffe'] : explode(',', (string)($in['begriffe'] ?? ''));
    if ($rid) q("UPDATE {$TB('releases')} SET suchbegriffe = ? WHERE id = ?", [mb_substr(implode(', ', array_map('trim', $begriffe)), 0, 250), $rid]);
    try { out(playlist_suche($begriffe, $rid)); } catch (Throwable $e) { fail($e->getMessage()); }

case 'playlists_list':
    // Alle bisher gefundenen Playlists (ohne neue Spotify-Abfrage)
    $rows = q_all("SELECT * FROM {$TB('playlists')} ORDER BY id DESC LIMIT 400");
    out(playlist_liste($rows, genre_begriffe(), $int('release_id', (int)($_GET['release_id'] ?? 0)) ?: null));

case 'playlist_add':
    // Playlist per Spotify-Link hinzufügen (z. B. aus der App kopiert)
    if (!preg_match('~playlist[/:]([A-Za-z0-9]{22})~', (string)$v('url'), $m)) fail('Bitte einen Spotify-Playlist-Link einfügen (open.spotify.com/playlist/…).');
    try {
        $d = spotify_get('playlists/' . $m[1] . '?fields=id,name,description,owner(id,display_name),images,external_urls,followers(total)');
        $pid = playlist_speichern($d, 'manuell');
        q("UPDATE {$TB('playlists')} SET followers = ?, geprueft = ? WHERE id = ?", [isset($d['followers']['total']) ? (int)$d['followers']['total'] : null, now_db(), $pid]);
    } catch (Throwable $e) { fail('Spotify: ' . $e->getMessage()); }
    if ($rid = $int('release_id')) db_upsert('pitches', ['release_id' => $rid, 'playlist_id' => $pid, 'status' => 'vorgemerkt', 'created' => now_db()], ['release_id', 'playlist_id'], ['release_id' => 'neu']);
    out(['ok' => true, 'id' => $pid, 'name' => $d['name'] ?? '']);

case 'playlist_update':
    q("UPDATE {$TB('playlists')} SET kontakt = ? WHERE id = ?", [mb_substr((string)$v('kontakt'), 0, 250), $int('id')]);
    out(['ok' => true]);

case 'pitches_list':
    $rid = $int('release_id', (int)($_GET['release_id'] ?? 0));
    out(['rows' => q_all("SELECT pi.*, pl.name, pl.owner_name, pl.owner_id, pl.followers, pl.url, pl.bild, pl.kontakt, pl.einreichen FROM {$TB('pitches')} pi JOIN {$TB('playlists')} pl ON pl.id = pi.playlist_id WHERE pi.release_id = ? ORDER BY pi.id", [$rid])]);

case 'pitch_save':
    $rid = $int('release_id'); $pid = $int('playlist_id');
    if ($id = $int('id')) {
        $alt = q_one("SELECT * FROM {$TB('pitches')} WHERE id = ?", [$id]);
        if (!$alt) fail('Pitch nicht gefunden', 404);
        $status = array_key_exists('status', $in) ? (string)$v('status') : $alt['status'];
        $datum = $alt['datum']; $followup = array_key_exists('followup', $in) ? $dateOrNull('followup') : $alt['followup'];
        if ($status === 'angefragt' && $alt['status'] !== 'angefragt') { $datum = $heute; if (!array_key_exists('followup', $in)) $followup = date('Y-m-d', strtotime('+7 days')); }
        if (in_array($status, ['drin', 'abgelehnt'], true) && !array_key_exists('followup', $in)) $followup = null;
        $notiz = array_key_exists('notiz', $in) ? (string)$v('notiz') : $alt['notiz'];
        q("UPDATE {$TB('pitches')} SET status = ?, datum = ?, followup = ?, notiz = ? WHERE id = ?", [$status, $datum, $followup, $notiz, $id]);
    } else {
        if (!$rid || !$pid) fail('Release und Playlist nötig.');
        db_upsert('pitches', ['release_id' => $rid, 'playlist_id' => $pid, 'status' => 'vorgemerkt', 'created' => now_db()], ['release_id', 'playlist_id'], ['release_id' => 'neu']);
        $id = (int)q_val("SELECT id FROM {$TB('pitches')} WHERE release_id = ? AND playlist_id = ?", [$rid, $pid]);
    }
    out(['ok' => true, 'id' => $id]);

case 'pitch_delete':
    q("DELETE FROM {$TB('pitches')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

case 'pitch_text':
    $r = q_one("SELECT * FROM {$TB('releases')} WHERE id = ?", [$int('release_id', (int)($_GET['release_id'] ?? 0))]);
    $pl = q_one("SELECT * FROM {$TB('playlists')} WHERE id = ?", [$int('playlist_id', (int)($_GET['playlist_id'] ?? 0))]);
    if (!$r || !$pl) fail('Nicht gefunden', 404);
    preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', (string)$pl['kontakt'], $m);
    out(['text' => pitch_text($r, $pl), 'email' => $m[0] ?? null, 'betreff' => 'Submission: ' . ($r['artists'] ?: setting('kuenstler', 'Ozee')) . ' – ' . $r['titel'] . ' for "' . $pl['name'] . '"']);

case 'release_pitch_save':
    q("UPDATE {$TB('releases')} SET pitch_text = ? WHERE id = ?", [mb_substr((string)$v('pitch_text'), 0, 2000), $int('id')]);
    out(['ok' => true]);

// ---------- DJ-Supports ----------
case 'support_save':
    if ($v('dj') === '') fail('Wer hat gespielt?');
    $f = [$int('release_id'), $v('dj'), $v('wo'), $dateOrNull('datum') ?? $heute, $v('link')];
    if ($id = $int('id')) q("UPDATE {$TB('supports')} SET release_id=?, dj=?, wo=?, datum=?, link=? WHERE id=?", [...$f, $id]);
    else { q("INSERT INTO {$TB('supports')} (release_id, dj, wo, datum, link, created) VALUES (?,?,?,?,?,?)", [...$f, now_db()]); $id = (int)db()->lastInsertId(); }
    out(['ok' => true, 'id' => $id]);

case 'support_delete':
    q("DELETE FROM {$TB('supports')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

// ---------- Kontakte ----------
case 'contacts_list':
    out(['rows' => q_all("SELECT * FROM {$TB('contacts')} ORDER BY (followup IS NULL), followup, name")]);

case 'contact_save':
    if ($v('name') === '') fail('Name fehlt');
    $f = [$v('name'), $v('typ') ?: 'sonstige', $v('firma'), $v('email'), ltrim((string)$v('instagram'), '@'), $v('link'), $v('notizen'), $dateOrNull('letzter_kontakt'), $dateOrNull('followup')];
    if ($id = $int('id')) q("UPDATE {$TB('contacts')} SET name=?, typ=?, firma=?, email=?, instagram=?, link=?, notizen=?, letzter_kontakt=?, followup=? WHERE id=?", [...$f, $id]);
    else { q("INSERT INTO {$TB('contacts')} (name, typ, firma, email, instagram, link, notizen, letzter_kontakt, followup, created) VALUES (?,?,?,?,?,?,?,?,?,?)", [...$f, now_db()]); $id = (int)db()->lastInsertId(); }
    out(['ok' => true, 'id' => $id]);

case 'contact_touch':
    // „Heute kontaktiert“: Datum setzen, nächstes Follow-up in X Tagen (0 = keins)
    $tage = $int('tage', 14);
    q("UPDATE {$TB('contacts')} SET letzter_kontakt = ?, followup = ? WHERE id = ?", [$heute, $tage > 0 ? date('Y-m-d', strtotime("+$tage days")) : null, $int('id')]);
    out(['ok' => true]);

case 'contact_delete':
    q("DELETE FROM {$TB('contacts')} WHERE id = ?", [$int('id')]);
    out(['ok' => true]);

// ---------- Post-Auswertung ----------
case 'posts_stats':
    $rows = q_all("SELECT id, titel, plattform, COALESCE(NULLIF(vorlage, ''), NULLIF(format, '')) AS format, vorlage, datum, url, views, likes, kommentare, shares, saves FROM {$TB('posts')} WHERE status = 'online' AND views IS NOT NULL AND views > 0 ORDER BY datum DESC");
    $gruppe = function (string $feld) use ($rows) {
        $g = [];
        foreach ($rows as $r) {
            $k = $r[$feld] ?: '–';
            $g[$k] ??= ['name' => $k, 'posts' => 0, 'views' => 0, 'interaktionen' => 0, 'shares' => 0, 'best' => null];
            $int = (int)$r['likes'] + (int)$r['kommentare'] + (int)$r['shares'] + (int)$r['saves'];
            $g[$k]['posts']++; $g[$k]['views'] += (int)$r['views']; $g[$k]['interaktionen'] += $int; $g[$k]['shares'] += (int)$r['shares'] + (int)$r['saves'];
            if (!$g[$k]['best'] || (int)$r['views'] > (int)$g[$k]['best']['views']) $g[$k]['best'] = ['titel' => $r['titel'], 'views' => (int)$r['views']];
        }
        foreach ($g as &$x) { $x['avg_views'] = (int)round($x['views'] / $x['posts']); $x['engagement'] = $x['views'] ? round($x['interaktionen'] / $x['views'] * 100, 1) : 0; $x['share_rate'] = $x['views'] ? round($x['shares'] / $x['views'] * 100, 2) : 0; }
        unset($x);
        $g = array_values($g);
        usort($g, fn($a, $b) => $b['avg_views'] <=> $a['avg_views']);
        return $g;
    };
    $avg = $rows ? array_sum(array_column($rows, 'views')) / count($rows) : 0;
    $recycle = array_values(array_filter($rows, fn($r) => $r['datum'] && $r['datum'] <= date('Y-m-d', strtotime('-45 days')) && (int)$r['views'] >= 1.5 * $avg));
    $ohne = (int)q_val("SELECT COUNT(*) FROM {$TB('posts')} WHERE status = 'online' AND (views IS NULL OR views = 0)");
    out(['formate' => $gruppe('format'), 'plattformen' => $gruppe('plattform'), 'anzahl' => count($rows), 'schnitt' => (int)round($avg),
         'top' => array_slice(array_values(array_sort_views($rows)), 0, 5), 'recycle' => array_slice($recycle, 0, 6), 'ohne_zahlen' => $ohne]);


// ---------- Wochenbericht ----------
case 'bericht':
    $w = (string)($_GET['woche'] ?? $v('woche'));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $w)) $w = date('Y-m-d', strtotime('-7 days'));
    $b = wochenbericht($w, $KENNZAHLEN);
    $b['quellen_namen'] = LINK_QUELLEN_NAMEN;
    $b['text'] = bericht_text($b);
    $b['mail'] = setting('bericht_mail');
    out($b);

case 'bericht_senden':
    $an = trim((string)($v('an') ?: setting('bericht_mail')));
    if (!filter_var($an, FILTER_VALIDATE_EMAIL)) fail('Bitte eine gültige E-Mail-Adresse angeben.');
    $b = wochenbericht((string)$v('woche') ?: date('Y-m-d', strtotime('-7 days')), $KENNZAHLEN);
    try { $ok = mail_senden($an, setting('kuenstler', 'Ozee') . ' · Wochenbericht KW ' . $b['kw'], bericht_text($b)); } catch (Throwable $e) { fail($e->getMessage()); }
    out(['ok' => $ok, 'an' => $an]);

// ---------- Globale Suche ----------
case 'suche':
    $such = trim((string)($_GET['q'] ?? $v('q')));
    if (mb_strlen($such) < 2) out(['treffer' => []]);
    $like = '%' . str_replace(['\\', '%', '_'], '', mb_strtolower($such)) . '%';   // Platzhalterzeichen entfernen (MySQL & SQLite)
    $L = fn($col) => "LOWER($col) LIKE ?";
    $treffer = [];
    $add = function (string $art, array $rows, callable $fn) use (&$treffer) { foreach ($rows as $r) $treffer[] = ['art' => $art] + $fn($r); };
    $add('release', q_all("SELECT id, titel, artists, datum, cover_url FROM {$TB('releases')} WHERE {$L('titel')} OR {$L('artists')} OR {$L('label')} ORDER BY datum DESC LIMIT 6", [$like, $like, $like]),
        fn($r) => ['id' => $r['id'], 'titel' => $r['titel'], 'info' => trim(($r['artists'] ?? '') . ' · ' . ($r['datum'] ?? ''), ' ·'), 'bild' => $r['cover_url']]);
    $add('post', q_all("SELECT id, titel, plattform, datum, status FROM {$TB('posts')} WHERE {$L('titel')} OR {$L('hook')} OR {$L('caption')} OR {$L('notizen')} ORDER BY datum DESC LIMIT 8", [$like, $like, $like, $like]),
        fn($r) => ['id' => $r['id'], 'titel' => $r['titel'], 'info' => trim(($r['plattform'] ?? '') . ' · ' . ($r['status'] ?? '') . ' · ' . ($r['datum'] ?? ''), ' ·')]);
    $add('idee', q_all("SELECT id, titel, format FROM {$TB('ideas')} WHERE {$L('titel')} OR {$L('beschreibung')} ORDER BY id DESC LIMIT 6", [$like, $like]),
        fn($r) => ['id' => $r['id'], 'titel' => $r['titel'], 'info' => (string)$r['format']]);
    $add('kontakt', q_all("SELECT id, name, typ, firma FROM {$TB('contacts')} WHERE {$L('name')} OR {$L('firma')} OR {$L('email')} OR {$L('instagram')} OR {$L('notizen')} LIMIT 6", [$like, $like, $like, $like, $like]),
        fn($r) => ['id' => $r['id'], 'titel' => $r['name'], 'info' => trim(($r['typ'] ?? '') . ' · ' . ($r['firma'] ?? ''), ' ·')]);
    $add('playlist', q_all("SELECT id, name, owner_name, followers FROM {$TB('playlists')} WHERE {$L('name')} OR {$L('owner_name')} OR {$L('kontakt')} LIMIT 6", [$like, $like, $like]),
        fn($r) => ['id' => $r['id'], 'titel' => $r['name'], 'info' => trim(($r['owner_name'] ?? '') . ($r['followers'] ? ' · ' . number_format((int)$r['followers'], 0, ',', '.') . ' Follower' : ''), ' ·')]);
    $add('link', q_all("SELECT id, slug, titel FROM {$TB('links')} WHERE {$L('titel')} OR {$L('slug')} LIMIT 5", [$like, $like]),
        fn($r) => ['id' => $r['id'], 'titel' => $r['titel'], 'info' => '/l/' . $r['slug']]);
    $add('event', q_all("SELECT id, titel, ort, stadt, datum FROM {$TB('events')} WHERE {$L('titel')} OR {$L('ort')} OR {$L('stadt')} ORDER BY datum DESC LIMIT 5", [$like, $like, $like]),
        fn($r) => ['id' => $r['id'], 'titel' => $r['titel'], 'info' => trim(($r['stadt'] ?? '') . ' · ' . ($r['datum'] ?? ''), ' ·')]);
    $add('fan', q_all("SELECT id, email, name FROM {$TB('fans')} WHERE {$L('email')} OR {$L('name')} LIMIT 5", [$like, $like]),
        fn($r) => ['id' => $r['id'], 'titel' => $r['email'], 'info' => (string)$r['name']]);
    out(['treffer' => $treffer]);


default:
    fail('Unbekannte Aktion', 404);
}

function ini_bytes($v): int {
    $v = trim((string)$v); $n = (int)$v;
    switch (strtolower(substr($v, -1))) { case 'g': $n *= 1024; case 'm': $n *= 1024; case 'k': $n *= 1024; }
    return $n;
}

function array_sort_views(array $rows): array {
    usort($rows, fn($a, $b) => (int)$b['views'] <=> (int)$a['views']);
    return $rows;
}
