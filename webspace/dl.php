<?php
// Öffentliche Download-Seite: /dl/<slug>  (z. B. FL-Studio-Projekte für Producer)
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/public.php';
if (!oz_installed()) { http_response_code(503); exit('Noch nicht eingerichtet.'); }
oz_migrate();

$slug = slugify((string)($_GET['s'] ?? ''));
$d = q_one('SELECT * FROM ' . t('downloads') . ' WHERE slug = ? AND aktiv = 1', [$slug]);
if (!$d) nicht_gefunden();
require __DIR__ . '/lib/mail.php';
// Exklusive Downloads nur mit persönlichem Fan-Schlüssel (?k=…) aus Newsletter oder Belohnungs-Mail
$schluessel = (string)($_GET['k'] ?? $_POST['k'] ?? '');
if ((int)$d['exklusiv']) {
    $berechtigt = $schluessel !== '' && q_val('SELECT id FROM ' . t('fans') . ' WHERE token = ? AND bestaetigt = 1', [$schluessel]);
    if (!$berechtigt) {
        pub_head($d['titel'] . ' – exklusiv', '', (string)$d['cover_url']);
        echo '<p class="kicker">Exklusiv</p><h1>' . h($d['titel']) . '</h1><p class="sub">Das gibt es nur für die Fan-Liste. Trag dich ein – der Link kommt mit der nächsten Mail.</p>' . fan_formular('Exklusiv: ' . $d['titel']);
        pub_foot(); exit;
    }
}
$pfad = oz_wartung_dir() . '/daten/' . basename((string)$d['datei']);
$fehler = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $mail = trim((string)($_POST['email'] ?? ''));
    if ($mail !== '') {
        if (!filter_var($mail, FILTER_VALIDATE_EMAIL)) $fehler = 'Die E-Mail-Adresse sieht nicht richtig aus.';
        elseif (empty($_POST['ok'])) $fehler = 'Bitte bestätige, dass wir dir schreiben dürfen – oder lass das Feld leer.';
        else {
            try {
                $fan = q_one('SELECT * FROM ' . t('fans') . ' WHERE email = ?', [strtolower($mail)]);
                if (!$fan) {
                    q('INSERT INTO ' . t('fans') . ' (email, quelle, interessen, token, ref_code, created) VALUES (?,?,?,?,?,?)', [strtolower($mail), 'Download: ' . $d['titel'], 'producer,releases', fan_token(), fan_ref_code(), now_db()]);
                    $fan = q_one('SELECT * FROM ' . t('fans') . ' WHERE email = ?', [strtolower($mail)]);
                    try { fan_bestaetigungs_mail($fan); } catch (Throwable $e) { /* ohne Absender bleibt er unbestätigt */ }
                }
            } catch (Throwable $e) { /* Download trotzdem ausliefern */ }
        }
    }
    if (!$fehler) {
        if (!is_file($pfad)) { http_response_code(410); $fehler = 'Die Datei ist gerade nicht verfügbar.'; }
        else {
            if (!ist_bot()) q('UPDATE ' . t('downloads') . ' SET anzahl = anzahl + 1 WHERE id = ?', [$d['id']]);
            while (ob_get_level()) ob_end_clean();
            header('Content-Type: application/octet-stream');
            header('Content-Length: ' . filesize($pfad));
            header('Content-Disposition: attachment; filename="' . str_replace('"', '', $d['original_name'] ?: basename($pfad)) . '"; filename*=UTF-8\'\'' . rawurlencode($d['original_name'] ?: basename($pfad)));
            header('Cache-Control: no-store');
            readfile($pfad);
            exit;
        }
    }
}

$mb = $d['groesse'] ? number_format($d['groesse'] / 1048576, 1, ',', '.') . ' MB' : '';
pub_head($d['titel'] . ' – Gratis-Download', $d['beschreibung'] ?: 'Kostenloser Download von ' . setting('kuenstler', 'Ozee'), (string)$d['cover_url']);
if ($d['cover_url']) echo '<img class="cover" src="' . h($d['cover_url']) . '" alt="">';
?>
<p class="kicker">Gratis-Download</p>
<h1><?= h($d['titel']) ?></h1>
<?php if ($d['beschreibung']): ?><p class="sub"><?= nl2br(h($d['beschreibung'])) ?></p><?php endif; ?>
<p class="meta"><?= h($d['original_name']) ?><?= $mb ? ' · ' . h($mb) : '' ?></p>
<?php if ($fehler): ?><p class="fehler"><?= h($fehler) ?></p><?php endif; ?>
<form method="post" class="dlform"><input type="hidden" name="k" value="<?= h($schluessel) ?>">
<?php if ((int)$d['email_feld'] && !(int)$d['exklusiv']): ?>
  <label class="feld">E-Mail <small>(freiwillig – für neue Projekte & Releases)</small>
    <input type="email" name="email" placeholder="du@beispiel.de" value="<?= h($_POST['email'] ?? '') ?>"></label>
  <label class="check"><input type="checkbox" name="ok" value="1">
    <span>Ja, <?= h(setting('kuenstler', 'Ozee')) ?> darf mir gelegentlich per E-Mail über neue Musik und Projektdateien schreiben. Du bekommst dazu eine kurze Bestätigungs-Mail, abmelden geht jederzeit.</span></label>
<?php endif; ?>
  <button class="ziel z-download big"><?= ziel_icon('download') ?><span>Jetzt herunterladen</span></button>
</form>
<?php
$bio = q_one('SELECT slug FROM ' . t('links') . " WHERE slug = 'bio' AND aktiv = 1");
if ($bio) echo '<p class="mehr"><a href="' . h(asset_base()) . 'l/bio">Mehr von ' . h(setting('kuenstler', 'Ozee')) . ' →</a></p>';
pub_foot();
