<?php
// Ozee HQ – Wartung: Updates einspielen, Sicherungen, Rücksprung.
// Bewusst eigenständig (bindet nichts aus lib/ ein), damit sie auch dann noch läuft,
// wenn ein Update etwas kaputt gemacht hat.

declare(strict_types=1);
date_default_timezone_set('Europe/Berlin');
const ROOT = __DIR__;
const BACKUPS_BEHALTEN = 8;
const PAKETE_BEHALTEN = 6;
const ERLAUBT = ['php', 'js', 'css', 'html', 'json', 'webmanifest', 'svg', 'png', 'jpg', 'ico', 'woff2', 'txt', 'md', 'htaccess'];

$cfgFile = ROOT . '/config.local.php';
$cfg = is_file($cfgFile) ? (require $cfgFile) : null;
function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function ver_aktuell(): string {
    $s = @file_get_contents(ROOT . '/lib/core.php') ?: '';
    return preg_match("/define\('OZ_VERSION',\s*'([^']+)'\)/", $s, $m) ? $m[1] : '?';
}
function wdir(): string {
    global $cfg;
    $d = ROOT . '/' . ($cfg['wartung_dir'] ?? '_wartung');
    foreach (['', '/backup', '/pakete', '/daten'] as $s) if (!is_dir($d . $s)) @mkdir($d . $s, 0755, true);
    if (!is_file($d . '/.htaccess')) @file_put_contents($d . '/.htaccess', "Require all denied\nDeny from all\n");
    return $d;
}
function cfg_schreiben(array $c): void {
    global $cfgFile;
    $php = "<?php\n// Ozee-Plattform – lokale Einstellungen. Wird von Updates NIE überschrieben.\n"
         . "// Wartungs-Passwort vergessen? Zeile 'admin_hash' löschen – dann fragt admin.php nach einem neuen.\n"
         . 'return ' . var_export($c, true) . ";\n";
    if (file_put_contents($cfgFile, $php) === false) throw new RuntimeException('config.local.php nicht beschreibbar.');
    if (function_exists('opcache_invalidate')) @opcache_invalidate($cfgFile, true);
}
function vcmp(string $a, string $b): int { return version_compare($a, $b); }
function aufraeumen(string $dir, string $muster, int $behalten): void {
    $f = glob($dir . '/' . $muster) ?: [];
    usort($f, fn($a, $b) => filemtime($b) <=> filemtime($a));
    foreach (array_slice($f, $behalten) as $x) @unlink($x);
}

/** Prüft ein Update-Paket und liefert Version, Präfix im ZIP, Dateiliste, Changelog. */
function paket_lesen(string $zipPfad): array {
    $z = new ZipArchive();
    if ($z->open($zipPfad) !== true) throw new RuntimeException('Keine gültige ZIP-Datei.');
    $prefix = null;
    for ($i = 0; $i < $z->numFiles; $i++) {
        $n = $z->getNameIndex($i);
        if (preg_match('~^(?:([^/]+)/)?VERSION$~', $n, $m)) { $prefix = isset($m[1]) && $m[1] !== '' ? $m[1] . '/' : ''; break; }
    }
    if ($prefix === null) throw new RuntimeException('Im Paket fehlt die Datei VERSION – ist das wirklich ein Ozee-HQ-Paket?');
    $version = trim((string)$z->getFromName($prefix . 'VERSION'));
    if (!preg_match('/^\d+\.\d+(\.\d+)?$/', $version)) throw new RuntimeException('Ungültige Versionsnummer im Paket: ' . $version);
    $dateien = [];
    for ($i = 0; $i < $z->numFiles; $i++) {
        $n = $z->getNameIndex($i);
        if (!str_starts_with($n, $prefix . 'webspace/') || str_ends_with($n, '/')) continue;
        $rel = substr($n, strlen($prefix . 'webspace/'));
        if ($rel === '' || str_contains($rel, '..') || str_starts_with($rel, '/') || str_contains($rel, '\\')) throw new RuntimeException('Unsicherer Pfad im Paket: ' . $n);
        if ($rel === 'config.local.php' || str_starts_with($rel, '_wartung')) continue;
        $ext = strtolower(pathinfo($rel, PATHINFO_EXTENSION) ?: ltrim(basename($rel), '.'));
        if (!in_array($ext, ERLAUBT, true)) continue;
        $dateien[$rel] = $i;
    }
    if (!isset($dateien['lib/core.php'], $dateien['index.php'])) throw new RuntimeException('Paket unvollständig (lib/core.php oder index.php fehlt).');
    $changelog = (string)$z->getFromName($prefix . 'CHANGELOG.md');
    $abschnitt = '';
    if ($changelog && preg_match('/^## \[?' . preg_quote($version, '/') . '\]?.*?(?=^## |\z)/ms', $changelog, $m)) $abschnitt = trim($m[0]);
    $z->close();
    return ['version' => $version, 'prefix' => $prefix, 'dateien' => $dateien, 'changelog' => $abschnitt];
}

// ---------- Datenbank-Sicherung ----------
function adb(): ?PDO {
    global $cfg;
    try {
        if (($cfg['db_driver'] ?? '') === 'sqlite') $pdo = new PDO('sqlite:' . $cfg['db_file']);
        else $pdo = new PDO(sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $cfg['db_host'] ?? '127.0.0.1', $cfg['db_name'] ?? ''), $cfg['db_user'] ?? '', $cfg['db_pass'] ?? '');
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        return $pdo;
    } catch (Throwable $e) { return null; }
}
/** Alle Tabellen mit unserem Präfix (die Wunschbox in derselben Datenbank bleibt außen vor). */
function db_tabellen(PDO $pdo): array {
    global $cfg;
    $pre = $cfg['db_prefix'] ?? 'oz_';
    $namen = ($cfg['db_driver'] ?? '') === 'sqlite'
        ? $pdo->query("SELECT name FROM sqlite_master WHERE type = 'table'")->fetchAll(PDO::FETCH_COLUMN)
        : $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    return array_values(array_filter($namen, fn($n) => str_starts_with($n, $pre)));
}
function db_dump(): ?string {
    global $cfg;
    $pdo = adb();
    if (!$pdo) return null;
    $out = ['format' => 'ozee-hq-db-1', 'version' => ver_aktuell(), 'prefix' => $cfg['db_prefix'] ?? 'oz_', 'erstellt' => date('c'), 'tabellen' => []];
    foreach (db_tabellen($pdo) as $t) $out['tabellen'][$t] = $pdo->query('SELECT * FROM ' . $t)->fetchAll();
    return json_encode($out, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
}
/** Spielt einen Dump zurück: leert jede bekannte Tabelle und füllt sie neu – alles oder nichts. */
function db_einspielen(string $json): int {
    $d = json_decode($json, true);
    if (($d['format'] ?? '') !== 'ozee-hq-db-1' || !is_array($d['tabellen'] ?? null)) throw new RuntimeException('Keine gültige Datenbank-Sicherung.');
    global $cfg;
    if (($d['prefix'] ?? '') !== ($cfg['db_prefix'] ?? 'oz_')) throw new RuntimeException('Die Sicherung gehört zu einem anderen Tabellen-Präfix (' . ($d['prefix'] ?? '?') . ').');
    $pdo = adb();
    if (!$pdo) throw new RuntimeException('Datenbank nicht erreichbar.');
    $vorhanden = db_tabellen($pdo);
    $n = 0;
    $pdo->beginTransaction();
    try {
        foreach ($d['tabellen'] as $t => $zeilen) {
            if (!in_array($t, $vorhanden, true)) continue;
            $spalten = array_keys($pdo->query('SELECT * FROM ' . $t . ' LIMIT 0')->fetch() ?: []);
            if (!$spalten) { $st = $pdo->query('SELECT * FROM ' . $t . ' LIMIT 0'); for ($i = 0; $i < $st->columnCount(); $i++) $spalten[] = $st->getColumnMeta($i)['name']; }
            $pdo->exec('DELETE FROM ' . $t);
            foreach ($zeilen as $z) {
                $z = array_intersect_key($z, array_flip($spalten));
                if (!$z) continue;
                $pdo->prepare('INSERT INTO ' . $t . ' (' . implode(',', array_keys($z)) . ') VALUES (' . implode(',', array_fill(0, count($z), '?')) . ')')->execute(array_values($z));
                $n++;
            }
        }
        $pdo->commit();
    } catch (Throwable $e) { $pdo->rollBack(); throw $e; }
    return $n;
}
function zip_hat_db(string $zip): bool {
    $z = new ZipArchive();
    if ($z->open($zip) !== true) return false;
    $ja = $z->locateName('datenbank.json') !== false;
    $z->close();
    return $ja;
}

/** Sichert alle Programmdateien (ohne config.local.php und Wartungsordner) – plus die Datenbank. */
function sichern(string $grund): string {
    $ziel = wdir() . '/backup/backup-' . ver_aktuell() . '-' . date('Ymd-His') . '-' . $grund . '.zip';
    $z = new ZipArchive();
    if ($z->open($ziel, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new RuntimeException('Konnte Sicherung nicht anlegen.');
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(ROOT, FilesystemIterator::SKIP_DOTS));
    foreach ($it as $f) {
        $rel = str_replace('\\', '/', substr($f->getPathname(), strlen(ROOT) + 1));
        if ($rel === 'config.local.php' || str_starts_with($rel, '_wartung') || $rel === 'error_log' || str_ends_with($rel, '.sqlite')) continue;
        $z->addFile($f->getPathname(), 'webspace/' . $rel);
    }
    $z->addFromString('VERSION', ver_aktuell());
    if ($dump = db_dump()) $z->addFromString('datenbank.json', $dump);
    $z->close();
    aufraeumen(wdir() . '/backup', 'backup-*.zip', BACKUPS_BEHALTEN);
    return basename($ziel);
}

/** Schreibt die Dateien aus einem Paket in den Webspace. */
function entpacken(string $zipPfad, bool $adminBehalten = false): int {
    $p = paket_lesen($zipPfad);
    $z = new ZipArchive();
    $z->open($zipPfad);
    $n = 0;
    foreach ($p['dateien'] as $rel => $idx) {
        if ($adminBehalten && $rel === 'admin.php') continue;
        $ziel = ROOT . '/' . $rel;
        if (!is_dir(dirname($ziel)) && !@mkdir(dirname($ziel), 0755, true)) throw new RuntimeException('Ordner nicht anlegbar: ' . dirname($rel));
        $inhalt = $z->getFromIndex($idx);
        if ($inhalt === false) throw new RuntimeException('Konnte ' . $rel . ' nicht lesen.');
        $tmp = $ziel . '.neu-' . bin2hex(random_bytes(3));
        if (file_put_contents($tmp, $inhalt) === false || !rename($tmp, $ziel)) { @unlink($tmp); throw new RuntimeException('Konnte ' . $rel . ' nicht schreiben.'); }
        if (function_exists('opcache_invalidate') && str_ends_with($rel, '.php')) @opcache_invalidate($ziel, true);
        $n++;
    }
    $z->close();
    return $n;
}

// ---------- Sitzung ----------
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
session_name('ozee_admin');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict', 'secure' => $https, 'path' => '/']);
session_start();
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
$csrf = $_SESSION['csrf'];
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($post && !hash_equals($csrf, (string)($_POST['csrf'] ?? ''))) { $post = false; $fehler = 'Sitzung abgelaufen – bitte noch einmal.'; }
$fehler = $fehler ?? '';
$meldung = '';
$vorschau = null;
$akt = $_POST['akt'] ?? '';

if (!$cfg) { header('Location: install.php'); exit; }

// Wartungs-Passwort neu setzen, wenn die Zeile admin_hash gelöscht wurde
if (empty($cfg['admin_hash'])) {
    if ($post && $akt === 'neues_pw') {
        $pw = (string)($_POST['pw'] ?? '');
        if (strlen($pw) < 8) $fehler = 'Mindestens 8 Zeichen.';
        elseif ($pw !== ($_POST['pw2'] ?? '')) $fehler = 'Die beiden Eingaben unterscheiden sich.';
        else { $cfg['admin_hash'] = password_hash($pw, PASSWORD_DEFAULT); cfg_schreiben($cfg); $_SESSION['admin'] = true; $meldung = 'Neues Wartungs-Passwort gesetzt.'; }
    }
} elseif ($post && $akt === 'login') {
    if (password_verify((string)($_POST['pw'] ?? ''), $cfg['admin_hash'])) { session_regenerate_id(true); $_SESSION['admin'] = true; }
    else { usleep(800000); $fehler = 'Falsches Wartungs-Passwort.'; }
}
if ($post && $akt === 'logout') { $_SESSION = []; session_destroy(); header('Location: admin.php'); exit; }

$drin = !empty($_SESSION['admin']) && !empty($cfg['admin_hash']);

if ($drin && $post) {
    try {
        @set_time_limit(180);
        if (!class_exists('ZipArchive')) throw new RuntimeException('Die PHP-Erweiterung „zip“ ist nicht aktiv (hPanel → Erweitert → PHP-Konfiguration → Erweiterungen).');
        if ($akt === 'hochladen') {
            $f = $_FILES['paket'] ?? null;
            if (!$f || $f['error'] !== UPLOAD_ERR_OK) throw new RuntimeException('Upload fehlgeschlagen' . ($f ? ' (Code ' . $f['error'] . ')' : '') . '.');
            if (strtolower(pathinfo($f['name'], PATHINFO_EXTENSION)) !== 'zip') throw new RuntimeException('Bitte die ZIP-Datei unverändert hochladen.');
            $ziel = wdir() . '/pakete/paket-' . date('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '.zip';
            if (!move_uploaded_file($f['tmp_name'], $ziel)) throw new RuntimeException('Konnte das Paket nicht speichern.');
            try { $vorschau = paket_lesen($ziel) + ['datei' => basename($ziel)]; }
            catch (Throwable $e) { @unlink($ziel); throw $e; }
            aufraeumen(wdir() . '/pakete', 'paket-*.zip', PAKETE_BEHALTEN);
        } elseif ($akt === 'installieren') {
            $pfad = wdir() . '/pakete/' . basename((string)($_POST['datei'] ?? ''));
            if (!is_file($pfad)) throw new RuntimeException('Paket nicht mehr da – bitte erneut hochladen.');
            $p = paket_lesen($pfad);
            $alt = ver_aktuell();
            $sich = sichern('vor-' . $p['version']);
            $n = entpacken($pfad);
            @file_put_contents(wdir() . '/update.log', date('c') . " $alt -> {$p['version']} ($n Dateien, Sicherung $sich)\n", FILE_APPEND);
            $meldung = "Version {$p['version']} installiert ($n Dateien). Sicherung von $alt: $sich. Jetzt das Cockpit neu laden – die Datenbank passt sich dabei selbst an.";
        } elseif ($akt === 'zurueck') {
            $pfad = wdir() . '/backup/' . basename((string)($_POST['datei'] ?? ''));
            if (!is_file($pfad)) throw new RuntimeException('Sicherung nicht gefunden.');
            $p = paket_lesen($pfad);
            $alt = ver_aktuell();
            $sich = sichern('vor-ruecksprung');
            $n = entpacken($pfad, true);
            @file_put_contents(wdir() . '/update.log', date('c') . " Rücksprung $alt -> {$p['version']} ($n Dateien, Sicherung $sich)\n", FILE_APPEND);
            $meldung = "Zurück auf Version {$p['version']} ($n Dateien). Die Version davor liegt als $sich in den Sicherungen. admin.php bleibt auf dem neuesten Stand.";
        } elseif ($akt === 'db_laden') {
            $dump = db_dump();
            if (!$dump) throw new RuntimeException('Datenbank nicht erreichbar.');
            header('Content-Type: application/json; charset=utf-8');
            header('Content-Disposition: attachment; filename="ozee-hq-datenbank-' . date('Y-m-d-His') . '.json"');
            header('Cache-Control: no-store');
            echo $dump;
            exit;
        } elseif ($akt === 'db_zurueck') {
            $pfad = wdir() . '/backup/' . basename((string)($_POST['datei'] ?? ''));
            $z = new ZipArchive();
            if (!is_file($pfad) || $z->open($pfad) !== true) throw new RuntimeException('Sicherung nicht gefunden.');
            $json = $z->getFromName('datenbank.json');
            $z->close();
            if ($json === false) throw new RuntimeException('In dieser Sicherung ist keine Datenbank enthalten.');
            $sich = sichern('vor-db-ruecksprung');
            $n = db_einspielen($json);
            @file_put_contents(wdir() . '/update.log', date('c') . " Datenbank aus " . basename($pfad) . " wiederhergestellt ($n Zeilen, Sicherung $sich)\n", FILE_APPEND);
            $meldung = "Datenbank wiederhergestellt ($n Zeilen). Der Stand davor liegt als $sich in den Sicherungen.";
        } elseif ($akt === 'db_hochladen') {
            $f = $_FILES['dump'] ?? null;
            if (!$f || $f['error'] !== UPLOAD_ERR_OK) throw new RuntimeException('Upload fehlgeschlagen.');
            $json = (string)file_get_contents($f['tmp_name']);
            $sich = sichern('vor-db-import');
            $n = db_einspielen($json);
            @file_put_contents(wdir() . '/update.log', date('c') . " Datenbank aus Datei importiert ($n Zeilen, Sicherung $sich)\n", FILE_APPEND);
            $meldung = "Datenbank importiert ($n Zeilen). Der Stand davor liegt als $sich in den Sicherungen.";
        } elseif ($akt === 'sichern') {
            $meldung = 'Sicherung angelegt: ' . sichern('manuell');
        } elseif ($akt === 'pw_aendern') {
            $pw = (string)($_POST['pw'] ?? '');
            if (strlen($pw) < 8) throw new RuntimeException('Mindestens 8 Zeichen.');
            $cfg['admin_hash'] = password_hash($pw, PASSWORD_DEFAULT);
            cfg_schreiben($cfg);
            $meldung = 'Wartungs-Passwort geändert.';
        }
    } catch (Throwable $e) { $fehler = $e->getMessage(); }
}

$cssV = urlencode(ver_aktuell());
?><!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Wartung · Ozee HQ</title>
<link rel="stylesheet" href="assets/fonts.css?v=<?= $cssV ?>"><link rel="stylesheet" href="assets/app.css?v=<?= $cssV ?>">
<style>/* Notfall-Stil, falls app.css fehlt */ body{font-family:system-ui,sans-serif}</style></head>
<body class="plain"><div class="solo" style="max-width:720px">
<div class="solo-brand"><span class="logo-dot"></span> Ozee <b>HQ</b> <span class="muted" style="font-size:14px;font-weight:400">· Wartung</span></div>
<?php if ($fehler): ?><div class="alert" style="margin-bottom:14px"><?= h($fehler) ?></div><?php endif; ?>
<?php if ($meldung): ?><div class="note" style="margin-bottom:14px"><?= h($meldung) ?> <?php if (str_contains($meldung, 'Cockpit')): ?><a href="index.php">Cockpit öffnen →</a><?php endif; ?></div><?php endif; ?>

<?php if (empty($cfg['admin_hash'])): ?>
  <div class="login-card"><h1>Neues Wartungs-Passwort</h1><p class="muted">Die Zeile <code>admin_hash</code> fehlt in config.local.php – leg ein neues Passwort fest.</p>
  <form method="post" class="form"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="neues_pw">
    <label>Passwort <input type="password" name="pw" required minlength="8" autocomplete="new-password"></label>
    <label>Wiederholen <input type="password" name="pw2" required minlength="8" autocomplete="new-password"></label>
    <button class="btn primary">Speichern</button></form></div>

<?php elseif (!$drin): ?>
  <div class="login-card"><h1>Wartung</h1><p class="muted">Mit dem Wartungs-Passwort anmelden (nicht dein normales Konto).</p>
  <form method="post" class="form"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="login">
    <label>Wartungs-Passwort <input type="password" name="pw" required autofocus autocomplete="current-password"></label>
    <button class="btn primary">Anmelden</button></form></div>

<?php else: ?>
  <div class="panel" style="margin-bottom:16px"><div class="ph"><div><h2>Installiert: Version <?= h(ver_aktuell()) ?></h2>
    <span class="muted" style="font-size:13px">PHP <?= h(PHP_VERSION) ?> · zip <?= class_exists('ZipArchive') ? '✓' : '✗ fehlt' ?> · curl <?= function_exists('curl_init') ? '✓' : '✗ fehlt' ?> · Upload max. <?= h(ini_get('upload_max_filesize')) ?></span></div>
    <a class="btn sm" href="index.php">Cockpit</a></div></div>

<?php if ($vorschau): $vgl = vcmp($vorschau['version'], ver_aktuell()); ?>
  <div class="panel" style="margin-bottom:16px;border-color:var(--accent)">
    <h2>Vorschau: <?= h(ver_aktuell()) ?> → <?= h($vorschau['version']) ?></h2>
    <?php if ($vgl < 0): ?><div class="alert">Achtung: Das Paket ist <b>älter</b> als die installierte Version. Für Rücksprünge besser „Frühere Versionen“ unten nutzen.</div>
    <?php elseif ($vgl === 0): ?><div class="note">Gleiche Versionsnummer – das Paket wird einfach noch einmal eingespielt.</div><?php endif; ?>
    <p class="muted"><?= count($vorschau['dateien']) ?> Dateien werden geschrieben. <code>config.local.php</code>, hochgeladene Downloads und die Datenbank bleiben unberührt. Vorher wird automatisch gesichert.</p>
    <?php if ($vorschau['changelog']): ?><pre style="white-space:pre-wrap;background:var(--bg2);padding:12px;border-radius:10px;font-size:13px;max-height:260px;overflow:auto"><?= h($vorschau['changelog']) ?></pre><?php endif; ?>
    <form method="post"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="installieren"><input type="hidden" name="datei" value="<?= h($vorschau['datei']) ?>">
      <button class="btn primary">Jetzt installieren</button> <a class="btn ghost" href="admin.php">Abbrechen</a></form>
  </div>
<?php endif; ?>

  <div class="panel" style="margin-bottom:16px"><h2>Update einspielen</h2>
    <p class="muted" style="font-size:13.5px">Die ZIP-Datei (z. B. <code>ozee-hq-1.1.zip</code>) unverändert hochladen. Du siehst danach erst eine Vorschau.</p>
    <form method="post" enctype="multipart/form-data" class="form" style="grid-template-columns:1fr auto;align-items:end">
      <input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="hochladen">
      <input type="file" name="paket" accept=".zip" required><button class="btn primary">Hochladen & prüfen</button></form>
    <p class="muted" style="font-size:12.5px;margin-bottom:0">Faustregel: nicht direkt vor einem Release-Tag updaten.</p>
  </div>

  <div class="panel" style="margin-bottom:16px"><div class="ph"><h2>Frühere Versionen</h2>
    <form method="post"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="sichern"><button class="btn sm">Jetzt sichern</button></form></div>
    <?php $bk = glob(wdir() . '/backup/backup-*.zip') ?: []; usort($bk, fn($a, $b) => filemtime($b) <=> filemtime($a)); ?>
    <?php if (!$bk): ?><div class="empty">Noch keine Sicherungen – die erste entsteht beim ersten Update.</div><?php else: ?>
    <ul class="list"><?php foreach ($bk as $b): $bn = basename($b); preg_match('/^backup-([\d.]+)-(\d{8})-(\d{6})-?(.*)\.zip$/', $bn, $m); ?>
      <li><div class="grow"><div class="t">Version <?= h($m[1] ?? '?') ?></div><div class="s"><?= isset($m[2]) ? h(date('d.m.Y H:i', strtotime($m[2] . ' ' . $m[3]))) : '' ?> · <?= h(str_replace('-', ' ', $m[4] ?? '')) ?> · <?= h(number_format(filesize($b) / 1024, 0, ',', '.')) ?> KB</div></div>
        <form method="post" onsubmit="return confirm('Programm auf Version <?= h($m[1] ?? '') ?> zurücksetzen? Der aktuelle Stand wird vorher gesichert.')"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="zurueck"><input type="hidden" name="datei" value="<?= h($bn) ?>"><button class="btn sm">Programm zurück</button></form>
        <?php if (zip_hat_db($b)): ?><form method="post" onsubmit="return confirm('Datenbank auf den Stand dieser Sicherung zurücksetzen? Alles, was seitdem eingetragen wurde, ist danach weg. Der aktuelle Stand wird vorher gesichert.')"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="db_zurueck"><input type="hidden" name="datei" value="<?= h($bn) ?>"><button class="btn sm ghost">Daten zurück</button></form><?php endif; ?></li>
    <?php endforeach; ?></ul>
    <p class="muted" style="font-size:12.5px">Die letzten <?= BACKUPS_BEHALTEN ?> bleiben. Jede Sicherung enthält Programm <b>und</b> Datenbank (ab 1.3). „Programm zurück“ lässt deine Daten in Ruhe, „Daten zurück“ setzt nur die Datenbank zurück.</p><?php endif; ?>
  </div>

  <div class="panel" style="margin-bottom:16px"><h2>Datenbank</h2>
    <p class="muted" style="font-size:13.5px">Alle Inhalte (Releases, Posts, Fans, Zahlen …) als eine Datei – z. B. einmal im Monat auf den eigenen Rechner legen.</p>
    <div class="actions"><form method="post"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="db_laden"><button class="btn">Datenbank herunterladen</button></form></div>
    <details style="margin-top:12px"><summary>Aus Datei wiederherstellen</summary>
      <form method="post" enctype="multipart/form-data" class="form" style="grid-template-columns:1fr auto;align-items:end;margin-top:8px" onsubmit="return confirm('Alle aktuellen Daten durch den Inhalt der Datei ersetzen? Vorher wird automatisch gesichert.')">
        <input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="db_hochladen"><input type="file" name="dump" accept=".json" required><button class="btn">Einspielen</button></form></details>
  </div>

  <?php $log = @file_get_contents(wdir() . '/update.log'); if ($log): ?>
  <div class="panel" style="margin-bottom:16px"><h2>Verlauf</h2><pre style="white-space:pre-wrap;font-size:12.5px;margin:0;color:var(--muted)"><?= h(implode("\n", array_reverse(array_slice(array_filter(explode("\n", $log)), -10)))) ?></pre></div>
  <?php endif; ?>

  <div class="panel"><h2>Wartungs-Passwort ändern</h2>
    <form method="post" class="form" style="grid-template-columns:1fr auto;align-items:end"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="pw_aendern">
      <input type="password" name="pw" minlength="8" required placeholder="Neues Wartungs-Passwort" autocomplete="new-password"><button class="btn">Ändern</button></form>
    <form method="post" style="margin-top:14px"><input type="hidden" name="csrf" value="<?= h($csrf) ?>"><input type="hidden" name="akt" value="logout"><button class="btn ghost sm">Abmelden</button></form>
  </div>
<?php endif; ?>
</div><footer class="foot">Ozee HQ · Wartung · Version <?= h(ver_aktuell()) ?></footer></body></html>
