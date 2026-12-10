<?php
// Ersteinrichtung: Datenbank verbinden, Tabellen anlegen, erstes Konto + Wartungs-Passwort setzen.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/page.php';

$fehler = '';
$fertig = false;
$schonDa = false;
if (oz_installed()) {
    try { oz_migrate(); $schonDa = (int)q_val('SELECT COUNT(*) FROM ' . t('users')) > 0; }
    catch (Throwable $e) { $fehler = 'config.local.php ist vorhanden, aber die Datenbank antwortet nicht: ' . $e->getMessage(); }
}

if (!$schonDa && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $f = fn($k) => trim((string)($_POST[$k] ?? ''));
    try {
        if (!preg_match('/^[a-z0-9._-]{2,64}$/i', $f('login'))) throw new RuntimeException('Benutzername: 2–64 Zeichen, nur Buchstaben, Zahlen, . _ -');
        if (strlen($f('pass')) < 8) throw new RuntimeException('Das Passwort für dein Konto braucht mindestens 8 Zeichen.');
        if (strlen($f('wartung')) < 8) throw new RuntimeException('Das Wartungs-Passwort braucht mindestens 8 Zeichen.');
        if ($f('pass') === $f('wartung')) throw new RuntimeException('Bitte zwei verschiedene Passwörter verwenden.');
        if (!preg_match('/^[a-z0-9_]{1,12}$/i', $f('prefix'))) throw new RuntimeException('Tabellen-Präfix: nur Buchstaben, Zahlen und _');
        $cfg = [
            'db_driver' => $f('driver') === 'sqlite' ? 'sqlite' : 'mysql',
            'db_host' => $f('host') ?: '127.0.0.1',
            'db_name' => $f('name'),
            'db_user' => $f('user'),
            'db_pass' => (string)($_POST['dbpass'] ?? ''),
            'db_prefix' => $f('prefix'),
            'wartung_dir' => '_wartung_' . bin2hex(random_bytes(6)),
            'admin_hash' => password_hash($f('wartung'), PASSWORD_DEFAULT),
            'cron_token' => bin2hex(random_bytes(16)),
        ];
        if ($cfg['db_driver'] === 'sqlite') $cfg['db_file'] = __DIR__ . '/' . $cfg['wartung_dir'] . '/daten/ozee.sqlite';
        oz_config($cfg);
        oz_wartung_dir();
        db();                 // Verbindung testen – wirft bei falschen Zugangsdaten
        oz_migrate();
        $php = "<?php\n// Ozee-Plattform – lokale Einstellungen. Wird von Updates NIE überschrieben.\n"
             . "// Wartungs-Passwort vergessen? Zeile 'admin_hash' löschen – dann fragt admin.php nach einem neuen.\n"
             . 'return ' . var_export($cfg, true) . ";\n";
        if (@file_put_contents(__DIR__ . '/config.local.php', $php) === false) throw new RuntimeException('Konnte config.local.php nicht schreiben – Schreibrechte des Ordners prüfen.');
        q('INSERT INTO ' . t('users') . " (login, name, pass_hash, rolle, created) VALUES (?,?,?,'admin',?)",
            [strtolower($f('login')), $f('anzeigename') ?: $f('login'), password_hash($f('pass'), PASSWORD_DEFAULT), now_db()]);
        meta_set('settings', json_encode(['kuenstler' => 'Ozee', 'checkliste' => default_checklist(), 'personen' => $f('anzeigename') ?: $f('login')]));
        $fertig = true;
    } catch (Throwable $e) {
        $fehler = $e->getMessage();
        // halb angelegten Wartungsordner wieder entfernen (nur wenn noch leer)
        if (!empty($cfg['wartung_dir']) && !is_file(__DIR__ . '/config.local.php')) {
            $d = __DIR__ . '/' . $cfg['wartung_dir'];
            @unlink($d . '/.htaccess');
            foreach (['/backup', '/pakete', '/daten', ''] as $sub) @rmdir($d . $sub);
        }
        if (stripos($fehler, 'Access denied') !== false) $fehler = 'Datenbank-Zugang abgelehnt – Benutzer/Passwort prüfen. (' . $fehler . ')';
    }
}

page_head('Einrichtung');
?>
<div class="solo">
  <div class="solo-brand"><span class="logo-dot"></span> Ozee <b>HQ</b></div>
<?php if ($fertig): ?>
  <h1>Fertig eingerichtet 🎉</h1>
  <p>Datenbank steht, dein Konto ist angelegt. Lösch zur Sicherheit am besten <code>install.php</code> vom Server – sie sperrt sich aber auch von selbst, sobald ein Konto existiert.</p>
  <p><a class="btn primary" href="index.php">Zum Cockpit</a></p>
<?php elseif ($schonDa): ?>
  <h1>Schon eingerichtet</h1>
  <p>Die Plattform hat bereits Konten. Neue Teammitglieder legst du im Cockpit unter <b>Einstellungen → Team</b> an.</p>
  <p><a class="btn primary" href="index.php">Zum Cockpit</a></p>
<?php else: ?>
  <h1>Einrichtung</h1>
  <p class="muted">Einmalig. Danach laufen Updates nur noch über <code>admin.php</code>.</p>
  <?php if ($fehler): ?><div class="alert"><?= h($fehler) ?></div><?php endif; ?>
  <form method="post" class="form">
    <fieldset>
      <legend>Datenbank (Hostinger → hPanel → Datenbanken)</legend>
      <input type="hidden" name="driver" value="<?= h($_POST['driver'] ?? 'mysql') ?>">
      <label>Host <input name="host" value="<?= h($_POST['host'] ?? '127.0.0.1') ?>"></label>
      <label>Datenbank-Name <input name="name" required value="<?= h($_POST['name'] ?? 'u685154932_Musik_App') ?>"></label>
      <label>Benutzer <input name="user" required value="<?= h($_POST['user'] ?? 'u685154932_musik_app') ?>"></label>
      <label>Passwort <input name="dbpass" type="password" autocomplete="off"></label>
      <label>Tabellen-Präfix <input name="prefix" value="<?= h($_POST['prefix'] ?? 'oz_') ?>">
        <small>Mit <code>oz_</code> verträgt sich die Plattform mit der Wunschbox (<code>wb_</code>) in derselben Datenbank.</small></label>
    </fieldset>
    <fieldset>
      <legend>Dein Konto</legend>
      <label>Benutzername <input name="login" required value="<?= h($_POST['login'] ?? '') ?>" autocomplete="username"></label>
      <label>Anzeigename <input name="anzeigename" value="<?= h($_POST['anzeigename'] ?? '') ?>" placeholder="z. B. Fabian"></label>
      <label>Passwort <input name="pass" type="password" required minlength="8" autocomplete="new-password"></label>
    </fieldset>
    <fieldset>
      <legend>Wartungs-Passwort (für Updates in admin.php)</legend>
      <label>Wartungs-Passwort <input name="wartung" type="password" required minlength="8" autocomplete="new-password">
        <small>Nicht dasselbe wie dein Konto-Passwort. Nur wer Updates einspielt, braucht es.</small></label>
    </fieldset>
    <button class="btn primary">Einrichten</button>
  </form>
<?php endif; ?>
</div>
<?php page_foot();
