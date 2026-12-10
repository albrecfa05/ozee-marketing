<?php
// Ozee Marketing-Plattform – Kern (Datenbank, Einstellungen, Sitzung, Migrationen)
// Die Versionsnummer setzt `python release.py X.Y` – nicht von Hand ändern.
define('OZ_VERSION', '1.4');
define('OZ_ROOT', dirname(__DIR__));

date_default_timezone_set('Europe/Berlin');
mb_internal_encoding('UTF-8');

function oz_config(?array $setzen = null): array {
    static $cfg = null;
    if ($setzen !== null) $cfg = $setzen;   // nur für install.php
    if ($cfg !== null) return $cfg;
    $f = OZ_ROOT . '/config.local.php';
    $cfg = is_file($f) ? (require $f) : [];
    return $cfg;
}

function oz_installed(): bool {
    $c = oz_config();
    return !empty($c['db_driver']);
}

function oz_wartung_dir(): string {
    $c = oz_config();
    $d = OZ_ROOT . '/' . ($c['wartung_dir'] ?? '_wartung');
    foreach (['', '/backup', '/pakete', '/daten'] as $sub) {
        if (!is_dir($d . $sub)) @mkdir($d . $sub, 0755, true);
    }
    if (!is_file($d . '/.htaccess')) {
        @file_put_contents($d . '/.htaccess', "Require all denied\nDeny from all\n");
    }
    return $d;
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = oz_config();
    if (($c['db_driver'] ?? '') === 'sqlite') {
        $pdo = new PDO('sqlite:' . $c['db_file']);
        $pdo->exec('PRAGMA foreign_keys = ON');
    } else {
        $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $c['db_host'] ?? '127.0.0.1', $c['db_name'] ?? '');
        $pdo = new PDO($dsn, $c['db_user'] ?? '', $c['db_pass'] ?? '');
        $pdo->exec("SET time_zone = '+00:00'");
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    return $pdo;
}

function is_sqlite(): bool { return (oz_config()['db_driver'] ?? '') === 'sqlite'; }
function t(string $name): string { return (oz_config()['db_prefix'] ?? 'oz_') . $name; }

function q(string $sql, array $p = []): PDOStatement {
    $st = db()->prepare($sql);
    $st->execute($p);
    return $st;
}
function q_all(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function q_one(string $sql, array $p = []) { $r = q($sql, $p)->fetch(); return $r ?: null; }
function q_val(string $sql, array $p = []) { $v = q($sql, $p)->fetchColumn(); return $v === false ? null : $v; }

/** Zeile einfügen oder (bei vorhandenem Schlüssel) aktualisieren – MySQL und SQLite. */
function db_upsert(string $table, array $row, array $keys, array $update): void {
    $cols = array_keys($row);
    $ph = implode(',', array_fill(0, count($cols), '?'));
    $sql = 'INSERT INTO ' . t($table) . ' (' . implode(',', $cols) . ") VALUES ($ph) ";
    $sets = [];
    foreach ($update as $col => $expr) {
        // $expr: 'neu' = Wert aus dem Insert übernehmen, 'plus' = alten Wert erhöhen
        if (is_sqlite()) $sets[] = $expr === 'plus' ? "$col = $col + excluded.$col" : "$col = excluded.$col";
        else $sets[] = $expr === 'plus' ? "$col = $col + VALUES($col)" : "$col = VALUES($col)";
    }
    if (is_sqlite()) $sql .= 'ON CONFLICT(' . implode(',', $keys) . ') DO UPDATE SET ' . implode(', ', $sets);
    else $sql .= 'ON DUPLICATE KEY UPDATE ' . implode(', ', $sets);
    q($sql, array_values($row));
}

// ---------- Einstellungen (Tabelle meta) ----------
function meta_get(string $k, $default = null) {
    try { $v = q_val('SELECT v FROM ' . t('meta') . ' WHERE k = ?', [$k]); }
    catch (Throwable $e) { return $default; }
    return $v === null ? $default : $v;
}
function meta_set(string $k, $v): void {
    db_upsert('meta', ['k' => $k, 'v' => (string)$v], ['k'], ['v' => 'neu']);
}
function setting(string $k, $default = '') {
    static $cache = null;
    if ($cache === null) {
        $cache = json_decode((string)meta_get('settings', '{}'), true) ?: [];
    }
    return $cache[$k] ?? $default;
}
function settings_all(): array { return json_decode((string)meta_get('settings', '{}'), true) ?: []; }

// ---------- Datenbank-Schema ----------
function oz_migrations(): array {
    $PK = is_sqlite() ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT AUTO_INCREMENT PRIMARY KEY';
    $E = is_sqlite() ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $T = fn($n) => t($n);
    return [
        1 => [
            "CREATE TABLE IF NOT EXISTS {$T('meta')} (k VARCHAR(64) NOT NULL PRIMARY KEY, v MEDIUMTEXT)$E",
            "CREATE TABLE IF NOT EXISTS {$T('users')} (id $PK, login VARCHAR(64) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL, pass_hash VARCHAR(255) NOT NULL, rolle VARCHAR(16) NOT NULL DEFAULT 'team', created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('metrics')} (id $PK, plattform VARCHAR(32) NOT NULL, kennzahl VARCHAR(32) NOT NULL, datum DATE NOT NULL, wert BIGINT NOT NULL, quelle VARCHAR(16) NOT NULL DEFAULT 'manuell', UNIQUE (plattform, kennzahl, datum))$E",
            "CREATE TABLE IF NOT EXISTS {$T('releases')} (id $PK, titel VARCHAR(200) NOT NULL, artists VARCHAR(255), label VARCHAR(120), typ VARCHAR(24), datum DATE, status VARCHAR(24) NOT NULL DEFAULT 'geplant', spotify_id VARCHAR(40) UNIQUE, cover_url VARCHAR(500), spotify_url VARCHAR(500), notizen TEXT, created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('tasks')} (id $PK, release_id INT NOT NULL, titel VARCHAR(255) NOT NULL, offset_tage INT NOT NULL DEFAULT 0, erledigt INT NOT NULL DEFAULT 0, person VARCHAR(64))$E",
            "CREATE TABLE IF NOT EXISTS {$T('posts')} (id $PK, titel VARCHAR(200) NOT NULL, plattform VARCHAR(32), format VARCHAR(64), status VARCHAR(24) NOT NULL DEFAULT 'idee', datum DATE, person VARCHAR(64), release_id INT, hook TEXT, caption TEXT, notizen TEXT, url VARCHAR(500), created DATETIME, updated DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('ideas')} (id $PK, titel VARCHAR(200) NOT NULL, beschreibung TEXT, format VARCHAR(64), plattform VARCHAR(32), wirkung INT NOT NULL DEFAULT 3, aufwand INT NOT NULL DEFAULT 3, status VARCHAR(16) NOT NULL DEFAULT 'offen', person VARCHAR(64), created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('links')} (id $PK, slug VARCHAR(64) NOT NULL UNIQUE, titel VARCHAR(200) NOT NULL, untertitel VARCHAR(255), cover_url VARCHAR(500), release_id INT, ziele MEDIUMTEXT, aktiv INT NOT NULL DEFAULT 1, created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('clicks')} (link_id INT NOT NULL, ziel VARCHAR(32) NOT NULL, datum DATE NOT NULL, anzahl INT NOT NULL DEFAULT 0, PRIMARY KEY (link_id, ziel, datum))$E",
            "CREATE TABLE IF NOT EXISTS {$T('downloads')} (id $PK, slug VARCHAR(64) NOT NULL UNIQUE, titel VARCHAR(200) NOT NULL, beschreibung TEXT, datei VARCHAR(255), original_name VARCHAR(255), groesse BIGINT, cover_url VARCHAR(500), email_feld INT NOT NULL DEFAULT 1, aktiv INT NOT NULL DEFAULT 1, anzahl INT NOT NULL DEFAULT 0, created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('fans')} (id $PK, email VARCHAR(190) NOT NULL UNIQUE, quelle VARCHAR(120), created DATETIME)$E",
        ],
        2 => [
            // Playlist-Finder & Pitches
            "CREATE TABLE IF NOT EXISTS {$T('playlists')} (id $PK, spotify_id VARCHAR(40) UNIQUE, name VARCHAR(255) NOT NULL, owner_name VARCHAR(190), owner_id VARCHAR(120), followers INT, beschreibung TEXT, url VARCHAR(500), bild VARCHAR(500), kontakt VARCHAR(255), einreichen INT NOT NULL DEFAULT 0, suchbegriff VARCHAR(120), geprueft DATETIME, created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('pitches')} (id $PK, release_id INT NOT NULL, playlist_id INT NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'vorgemerkt', datum DATE, followup DATE, notiz TEXT, created DATETIME, UNIQUE (release_id, playlist_id))$E",
            // Kontakte (Labels, Kuratoren, Blogs, DJs, Kollabs)
            "CREATE TABLE IF NOT EXISTS {$T('contacts')} (id $PK, name VARCHAR(190) NOT NULL, typ VARCHAR(32), firma VARCHAR(190), email VARCHAR(190), instagram VARCHAR(120), link VARCHAR(500), notizen TEXT, letzter_kontakt DATE, followup DATE, created DATETIME)$E",
            // DJ-Supports pro Release
            "CREATE TABLE IF NOT EXISTS {$T('supports')} (id $PK, release_id INT NOT NULL, dj VARCHAR(190) NOT NULL, wo VARCHAR(255), datum DATE, link VARCHAR(500), created DATETIME)$E",
            // Post-Performance
            "ALTER TABLE {$T('posts')} ADD COLUMN views INT",
            "ALTER TABLE {$T('posts')} ADD COLUMN likes INT",
            "ALTER TABLE {$T('posts')} ADD COLUMN kommentare INT",
            "ALTER TABLE {$T('posts')} ADD COLUMN shares INT",
            "ALTER TABLE {$T('posts')} ADD COLUMN saves INT",
            // Release: Editorial-Pitch-Text und eigene Suchbegriffe
            "ALTER TABLE {$T('releases')} ADD COLUMN pitch_text TEXT",
            "ALTER TABLE {$T('releases')} ADD COLUMN suchbegriffe VARCHAR(255)",
            // Vorlage + Säule am Post, Verknüpfung zu Instagram/TikTok
            "ALTER TABLE {$T('posts')} ADD COLUMN vorlage VARCHAR(40)",
            "ALTER TABLE {$T('posts')} ADD COLUMN saeule VARCHAR(24)",
            "ALTER TABLE {$T('posts')} ADD COLUMN social_id INT",
            "ALTER TABLE {$T('posts')} ADD COLUMN checkliste TEXT",
            // Posts, die von Instagram/TikTok abgeholt werden
            // Fans: Double-Opt-in, Interessen, Empfehlungslinks
            "ALTER TABLE {$T('fans')} ADD COLUMN name VARCHAR(120)",
            "ALTER TABLE {$T('fans')} ADD COLUMN interessen VARCHAR(255)",
            "ALTER TABLE {$T('fans')} ADD COLUMN bestaetigt INT NOT NULL DEFAULT 0",
            "ALTER TABLE {$T('fans')} ADD COLUMN abgemeldet INT NOT NULL DEFAULT 0",
            "ALTER TABLE {$T('fans')} ADD COLUMN token VARCHAR(40)",
            "ALTER TABLE {$T('fans')} ADD COLUMN ref_code VARCHAR(16)",
            "ALTER TABLE {$T('fans')} ADD COLUMN ref_von INT",
            "ALTER TABLE {$T('fans')} ADD COLUMN ref_klicks INT NOT NULL DEFAULT 0",
            "ALTER TABLE {$T('fans')} ADD COLUMN ref_anmeldungen INT NOT NULL DEFAULT 0",
            "ALTER TABLE {$T('downloads')} ADD COLUMN exklusiv INT NOT NULL DEFAULT 0",
            // Kampagnen-Ziele am Release
            "ALTER TABLE {$T('releases')} ADD COLUMN ziele TEXT",
            // Newsletter, Auftritte, Einnahmen, Medien (Pressefotos, Logos)
            "CREATE TABLE IF NOT EXISTS {$T('newsletters')} (id $PK, betreff VARCHAR(200) NOT NULL, text MEDIUMTEXT, release_id INT, zielgruppe VARCHAR(64), gesendet INT NOT NULL DEFAULT 0, empfaenger INT NOT NULL DEFAULT 0, gesendet_am DATETIME, created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('events')} (id $PK, titel VARCHAR(200) NOT NULL, ort VARCHAR(190), stadt VARCHAR(120), datum DATE, zeit VARCHAR(16), ticket_url VARCHAR(500), notiz TEXT, oeffentlich INT NOT NULL DEFAULT 1, created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('revenue')} (id $PK, datum DATE NOT NULL, quelle VARCHAR(32) NOT NULL, betrag DECIMAL(10,2) NOT NULL, release_id INT, notiz VARCHAR(255), created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('media')} (id $PK, typ VARCHAR(24) NOT NULL, titel VARCHAR(200), datei VARCHAR(255) NOT NULL, original_name VARCHAR(255), groesse INT, oeffentlich INT NOT NULL DEFAULT 1, created DATETIME)$E",
            "CREATE TABLE IF NOT EXISTS {$T('social')} (id $PK, plattform VARCHAR(16) NOT NULL, extern_id VARCHAR(64) NOT NULL, permalink VARCHAR(500), text TEXT, typ VARCHAR(24), zeit DATETIME, bild VARCHAR(1000), views INT, reach INT, likes INT, kommentare INT, shares INT, saves INT, aktualisiert DATETIME, UNIQUE (plattform, extern_id))$E",
        ],
        3 => [
            // Persönliche Einstellungen pro Konto (z. B. mobile Ansichten, Tab-Leiste)
            "ALTER TABLE {$T('users')} ADD COLUMN prefs MEDIUMTEXT",
            // Eigene Releases vs. „Erscheint in“ (Features, Remixe für andere, Compilations)
            "ALTER TABLE {$T('releases')} ADD COLUMN art VARCHAR(16) NOT NULL DEFAULT 'eigen'",
            "UPDATE {$T('releases')} SET art = 'erscheint_in' WHERE typ IN ('feature/remix', 'compilation')",
            "ALTER TABLE {$T('releases')} ADD COLUMN soundcloud_url VARCHAR(500)",
        ],
        4 => [
            // Smart Links: woher kommen Aufrufe und Klicks? (TikTok-Bio, Insta-Story, Newsletter …)
            "CREATE TABLE IF NOT EXISTS {$T('quellen')} (link_id INT NOT NULL, quelle VARCHAR(24) NOT NULL, datum DATE NOT NULL, aufrufe INT NOT NULL DEFAULT 0, klicks INT NOT NULL DEFAULT 0, PRIMARY KEY (link_id, quelle, datum))$E",
        ],
        5 => [
            // Posteingang (IMAP), importierte Kalendertermine, Protokoll der Automatik
            "CREATE TABLE IF NOT EXISTS {$T('mails')} (id $PK, konto VARCHAR(16) NOT NULL, uid BIGINT NOT NULL DEFAULT 0, message_id VARCHAR(250), von VARCHAR(190), von_name VARCHAR(190), antwort_an VARCHAR(190), an VARCHAR(190), betreff VARCHAR(250), datum DATETIME, text MEDIUMTEXT, kategorie VARCHAR(16) NOT NULL DEFAULT 'sonstiges', status VARCHAR(12) NOT NULL DEFAULT 'neu', kontakt_id INT, bezug VARCHAR(40), hinweis VARCHAR(300), anhaenge INT NOT NULL DEFAULT 0, created DATETIME)$E",
            "CREATE INDEX {$T('mails')}_msgid ON {$T('mails')} (message_id)",
            "CREATE INDEX {$T('mails')}_status ON {$T('mails')} (status, datum)",
            "CREATE TABLE IF NOT EXISTS {$T('termine')} (id $PK, quelle VARCHAR(16) NOT NULL, uid VARCHAR(190), start DATETIME NOT NULL, ende DATETIME, ganztags INT NOT NULL DEFAULT 0, titel VARCHAR(250), ort VARCHAR(250), beschreibung TEXT)$E",
            "CREATE INDEX {$T('termine')}_start ON {$T('termine')} (start)",
            "CREATE TABLE IF NOT EXISTS {$T('protokoll')} (id $PK, zeit DATETIME NOT NULL, thema VARCHAR(24), text VARCHAR(500), link VARCHAR(255))$E",
            // Releases auf der Website: auto (ab Release-Tag), ankuendigen (schon vorher mit Pre-Save), nein
            "ALTER TABLE {$T('releases')} ADD COLUMN website VARCHAR(12) NOT NULL DEFAULT 'auto'",
            // Auftritte aus einem importierten Kalender
            "ALTER TABLE {$T('events')} ADD COLUMN kal_uid VARCHAR(250)",
        ],
    ];
}

/** Bringt die Datenbank auf den neuesten Stand. Läuft bei jedem Aufruf, kostet nur eine Abfrage. */
function oz_migrate(): int {
    $ist = 0;
    try { $ist = (int)q_val('SELECT v FROM ' . t('meta') . " WHERE k = 'db_version'"); } catch (Throwable $e) { $ist = 0; }
    $alle = oz_migrations();
    $ziel = max(array_keys($alle));
    if ($ist >= $ziel) return $ist;
    foreach ($alle as $nr => $stmts) {
        if ($nr <= $ist) continue;
        foreach ($stmts as $sql) {
            try { db()->exec($sql); }
            catch (PDOException $e) {
                // Spalte gibt es schon (z. B. abgebrochenes Update) → weiter
                if (stripos($sql, 'ADD COLUMN') !== false && preg_match('/duplicate column/i', $e->getMessage())) continue;
                if (stripos($sql, 'CREATE INDEX') === 0 && preg_match('/already exists|duplicate key name/i', $e->getMessage())) continue;
                throw $e;
            }
        }
        meta_set('db_version', $nr);
    }
    return $ziel;
}

// ---------- Sitzung & Login ----------
function oz_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('ozee_sid');
    session_set_cookie_params(['lifetime' => 60 * 60 * 24 * 30, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    ini_set('session.gc_maxlifetime', (string)(60 * 60 * 24 * 30));
    session_start();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
}
function current_user(): ?array {
    oz_session();
    if (empty($_SESSION['uid'])) return null;
    static $u = false;
    if ($u === false) $u = q_one('SELECT id, login, name, rolle FROM ' . t('users') . ' WHERE id = ?', [$_SESSION['uid']]);
    return $u ?: null;
}

// ---------- Kleinkram ----------
function now_db(): string { return date('Y-m-d H:i:s'); }
function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function base_url(): string {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
    return ($https ? 'https' : 'http') . '://' . $host . $dir;
}
function slugify(string $s): string {
    $s = strtr(mb_strtolower($s), ['ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'ß' => 'ss']);
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    return trim(substr($s, 0, 60), '-') ?: 'link';
}
function http_json(string $url, array $headers = [], ?string $post = null): array {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_HTTPHEADER => $headers, CURLOPT_USERAGENT => 'Ozee-Plattform/' . OZ_VERSION]);
    if ($post !== null) { curl_setopt($ch, CURLOPT_POST, true); curl_setopt($ch, CURLOPT_POSTFIELDS, $post); }
    $body = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($body === false) throw new RuntimeException('Verbindung fehlgeschlagen: ' . $err);
    $data = json_decode($body, true);
    if ($code >= 400) {
        $msg = $data['error']['message'] ?? ($data['error_description'] ?? ($data['error'] ?? 'HTTP ' . $code));
        if (is_array($msg)) $msg = json_encode($msg);
        throw new RuntimeException("HTTP $code: $msg");
    }
    return is_array($data) ? $data : [];
}

/** Alle Kennzahlen: [plattform, kennzahl, Plattform-Name, Bezeichnung] */
function kennzahlen_liste(): array {
    return [
    ['spotify', 'hoerer', 'Spotify', 'Monatliche Hörer'],
    ['spotify', 'follower', 'Spotify', 'Follower'],
    ['spotify', 'streams28', 'Spotify', 'Streams (28 Tage)'],
    ['youtube', 'abonnenten', 'YouTube', 'Abonnenten'],
    ['youtube', 'aufrufe', 'YouTube', 'Aufrufe gesamt'],
    ['instagram', 'follower', 'Instagram', 'Follower'],
    ['tiktok', 'follower', 'TikTok', 'Follower'],
    ['tiktok', 'likes', 'TikTok', 'Likes gesamt'],
    ['soundcloud', 'follower', 'SoundCloud', 'Follower'],
    ['soundcloud', 'plays', 'SoundCloud', 'Plays gesamt'],
    ];
}

/** Standard-Checkliste für Releases. Zeilenformat: Tage relativ zum Release | Aufgabe */
function default_checklist(): string {
    return implode("\n", [
        '-35 | Master + Cover final beim Label / Distributor',
        '-28 | Spotify-Editorial-Pitch über Spotify for Artists einreichen (spätestens 7 Tage vorher)',
        '-21 | Smart Link + Pre-Save-Link anlegen und in Bio setzen',
        '-21 | 3–5 Teaser-Clips schneiden (Drop, Build, Vorher/Nachher)',
        '-14 | Ersten Teaser auf TikTok / Reels / Shorts posten',
        '-10 | Kollaborateure & Label über Promo-Plan informieren',
        '-7 | Zweiten Teaser + „Soll ich das droppen?“-Story',
        '-3 | Countdown-Story, Release-Post vorbereiten',
        '0 | Release-Post auf allen Kanälen + Smart Link teilen',
        '0 | YouTube-Upload (Visualizer) mit Smart Link in der Beschreibung',
        '1 | Playlist-Kuratoren & Blogs anschreiben',
        '3 | Reaktions-/Behind-the-Scenes-Clip posten',
        '7 | FL-Studio-Projekt / Breakdown als Download hochladen',
        '14 | Zahlen eintragen und Rückblick: Was hat funktioniert?',
    ]);
}
