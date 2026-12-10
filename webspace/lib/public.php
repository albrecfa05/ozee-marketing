<?php
// Gemeinsames für die öffentlichen Seiten (Smart Links, Link-in-Bio, Downloads)

const ZIEL_TYPEN = [
    'spotify' => ['Spotify', 'Anhören'], 'presave' => ['Pre-Save', 'Vormerken'], 'apple' => ['Apple Music', 'Anhören'],
    'youtube' => ['YouTube', 'Ansehen'], 'soundcloud' => ['SoundCloud', 'Anhören'], 'beatport' => ['Beatport', 'Kaufen'],
    'amazon' => ['Amazon Music', 'Anhören'], 'deezer' => ['Deezer', 'Anhören'], 'tidal' => ['TIDAL', 'Anhören'],
    'instagram' => ['Instagram', 'Folgen'], 'tiktok' => ['TikTok', 'Folgen'], 'website' => ['Website', 'Öffnen'],
    'download' => ['Download', 'Holen'], 'newsletter' => ['Newsletter', 'Eintragen'], 'tickets' => ['Tickets', 'Sichern'],
    'epk' => ['Presse & Booking', 'Öffnen'], 'link' => ['Link', 'Öffnen'],
];

function ist_bot(): bool {
    return (bool)preg_match('/bot|crawl|spider|slurp|facebookexternalhit|preview|whatsapp|telegram|discord|curl|wget|python|headless/i', $_SERVER['HTTP_USER_AGENT'] ?? '');
}

/** Zählt anonym (kein Cookie, keine IP) – nur Summen pro Tag. */
function zaehle(int $linkId, string $ziel): void {
    if (ist_bot()) return;
    try { db_upsert('clicks', ['link_id' => $linkId, 'ziel' => substr($ziel, 0, 32), 'datum' => date('Y-m-d'), 'anzahl' => 1], ['link_id', 'ziel', 'datum'], ['anzahl' => 'plus']); }
    catch (Throwable $e) { /* Zählen darf eine Seite nie kaputt machen */ }
}

/** Quellen für Smart Links: /l/skyline?q=tt usw. (Namen siehe lib/bericht.php → LINK_QUELLEN_NAMEN). */
/** Ermittelt die Quelle eines Aufrufs: erst ?q=…, sonst aus dem Referrer, sonst „direkt“. */
function link_quelle(): string {
    $q = strtolower(preg_replace('/[^a-z0-9-]/i', '', (string)($_GET['q'] ?? '')));
    if ($q !== '') return substr($q, 0, 24);
    $ref = strtolower((string)parse_url((string)($_SERVER['HTTP_REFERER'] ?? ''), PHP_URL_HOST));
    if ($ref === '') return 'direkt';
    $eigen = strtolower(preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? '')));
    $map = ['tiktok' => 'tt', 'instagram' => 'ig', 'youtube' => 'yt', 'youtu.be' => 'yt', 'soundcloud' => 'sc', 'google.' => 'google', 'facebook' => 'fb', 'fb.' => 'fb',
        't.co' => 'x', 'twitter' => 'x', 'x.com' => 'x', 'whatsapp' => 'wa', 'spotify' => 'spotify', 'ozeemusic' => 'web'];
    if ($eigen && $ref === $eigen) return 'bio';
    foreach ($map as $teil => $q) if (str_contains($ref, $teil)) return $q;
    return 'web';
}
function zaehle_quelle(int $linkId, string $quelle, string $art): void {
    if (ist_bot()) return;
    try {
        db_upsert('quellen', ['link_id' => $linkId, 'quelle' => substr($quelle, 0, 24), 'datum' => date('Y-m-d'), 'aufrufe' => $art === 'klicks' ? 0 : 1, 'klicks' => $art === 'klicks' ? 1 : 0],
            ['link_id', 'quelle', 'datum'], ['aufrufe' => 'plus', 'klicks' => 'plus']);
    } catch (Throwable $e) { /* nie die Seite stören */ }
}

function ziel_icon(string $key): string {
    $p = [
        'spotify' => '<circle cx="12" cy="12" r="10"/><path d="M7 9.5c3.5-1 7-.6 10 1M7.5 12.5c3-.8 5.8-.4 8.3 1M8 15.4c2.4-.6 4.6-.3 6.6.8" fill="none" stroke="var(--bg)" stroke-width="1.6" stroke-linecap="round"/>',
        'youtube' => '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="M10 9l5 3-5 3z" fill="var(--bg)"/>',
        'soundcloud' => '<path d="M3 15v-2M6 16v-5M9 16V9M12 16V7.5c3 0 5 2 5.2 4.2A3 3 0 1 1 19 16z"/>',
        'instagram' => '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.2"/>',
        'tiktok' => '<path d="M14 3v11.5a3.5 3.5 0 1 1-3-3.46V8.6A6.5 6.5 0 1 0 17 14.5V8.8c1.1.8 2.4 1.2 4 1.2V7a4 4 0 0 1-4-4z"/>',
        'download' => '<path d="M12 3v12m0 0l-5-5m5 5l5-5M4 20h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        'tickets' => '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/>',
        'newsletter' => '<path d="M3 5h18v14H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 6l9 7 9-7" fill="none" stroke="currentColor" stroke-width="2"/>',
        'presave' => '<path d="M12 21s-7-4.4-9.3-9A5.3 5.3 0 0 1 12 6.3 5.3 5.3 0 0 1 21.3 12C19 16.6 12 21 12 21z"/>',
    ];
    $inner = $p[$key] ?? '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v10M7 12h10" stroke="currentColor" stroke-width="2"/>';
    return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' . $inner . '</svg>';
}

function pub_head(string $titel, string $beschreibung = '', string $bild = ''): void {
    $brand = json_decode((string)setting('brand'), true) ?: [];
    $farbe = preg_match('/^#[0-9a-f]{6}$/i', (string)setting('farbe')) ? setting('farbe') : (preg_match('/^#[0-9a-f]{6}$/i', (string)($brand['farben'][0] ?? '')) ? $brand['farben'][0] : '#f3ef3d');
    $url = base_url() . ($_SERVER['REQUEST_URI'] ?? '');
    ?><!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= h($titel) ?></title>
<meta name="description" content="<?= h($beschreibung) ?>">
<meta property="og:title" content="<?= h($titel) ?>">
<meta property="og:description" content="<?= h($beschreibung) ?>">
<meta property="og:type" content="music.song">
<?php if ($bild): ?><meta property="og:image" content="<?= h($bild) ?>"><meta name="twitter:card" content="summary_large_image"><?php endif; ?>
<link rel="stylesheet" href="<?= h(asset_base()) ?>assets/fonts.css?v=<?= h(OZ_VERSION) ?>">
<link rel="stylesheet" href="<?= h(asset_base()) ?>assets/public.css?v=<?= h(OZ_VERSION) ?>">
<style>:root{--accent:<?= h($farbe) ?>}</style>
</head><body>
<?php if ($bild): ?><div class="bg" style="background-image:url('<?= h($bild) ?>')"></div><?php endif; ?>
<main class="card"><?php
}

function pub_foot(): void {
    $imp = setting('impressum_url'); $ds = setting('datenschutz_url');
    echo '</main><footer class="pfoot">';
    if ($imp) echo '<a href="' . h($imp) . '">Impressum</a>';
    if ($ds) echo '<a href="' . h($ds) . '">Datenschutz</a>';
    echo '<span>' . h(setting('kuenstler', 'Ozee')) . '</span></footer></body></html>';
}

/** Bei schönen URLs (/l/slug) liegen die Assets eine Ebene höher. */
function asset_base(): string {
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
    return $dir . '/';
}

function nicht_gefunden(): never {
    http_response_code(404);
    pub_head('Nicht gefunden');
    echo '<h1>Hier ist nichts (mehr).</h1><p class="sub">Der Link ist abgelaufen oder falsch geschrieben.</p>';
    $bio = q_one('SELECT slug FROM ' . t('links') . " WHERE slug = 'bio' AND aktiv = 1");
    if ($bio) echo '<a class="ziel" href="' . h(asset_base()) . 'l/bio"><span>Alle Links von ' . h(setting('kuenstler', 'Ozee')) . '</span></a>';
    pub_foot();
    exit;
}

/** Anmeldeformular für die Fan-Liste (Double-Opt-in läuft über fan.php). */
function fan_formular(string $quelle, string $ref = '', bool $kompakt = false): string {
    $k = setting('kuenstler', 'Ozee');
    $int = ['releases' => 'Neue Releases', 'producer' => 'Producer-Content & Projektdateien', 'gigs' => 'Auftritte', 'exklusiv' => 'Previews & Unveröffentlichtes'];
    $h = '<form method="post" action="' . h(asset_base()) . 'fan.php" class="dlform">'
       . '<input type="hidden" name="quelle" value="' . h($quelle) . '"><input type="hidden" name="r" value="' . h($ref) . '">'
       . '<input type="text" name="website" value="" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">'
       . '<label class="feld">E-Mail<input type="email" name="email" required placeholder="du@beispiel.de"></label>';
    if (!$kompakt) {
        $h .= '<label class="feld">Vorname <small>(freiwillig)</small><input name="name" maxlength="60"></label><div class="chips">';
        foreach ($int as $key => $l) $h .= '<label class="chip"><input type="checkbox" name="interessen[]" value="' . $key . '"' . ($key === 'releases' ? ' checked' : '') . '><span>' . h($l) . '</span></label>';
        $h .= '</div>';
    } else {
        $h .= '<input type="hidden" name="interessen[]" value="releases">';
    }
    $ds = setting('datenschutz_url');
    $h .= '<label class="check"><input type="checkbox" name="ok" value="1" required><span>Ja, ' . h($k) . ' darf mir per E-Mail über neue Musik und Projekte schreiben. Abmelden jederzeit über den Link in jeder Mail.'
        . ($ds ? ' <a href="' . h($ds) . '">Datenschutz</a>' : '') . '</span></label>'
        . '<button class="ziel big">' . ziel_icon('newsletter') . '<span>Eintragen</span></button></form>';
    return $h;
}
