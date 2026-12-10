<?php
// Fan-Liste: Eintragen (mit Double-Opt-in), Bestätigen, Abmelden, persönlicher Teilen-Link mit Belohnung.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/public.php';
require __DIR__ . '/lib/mail.php';
require __DIR__ . '/lib/verbindungen.php';
if (!oz_installed()) { http_response_code(503); exit('Noch nicht eingerichtet.'); }
oz_migrate();
$k = setting('kuenstler', 'Ozee');
$T = fn($n) => t($n);
$INTERESSEN = ['releases' => 'Neue Releases', 'producer' => 'Producer-Content & Projektdateien', 'gigs' => 'Auftritte in meiner Nähe', 'exklusiv' => 'Unveröffentlichtes & Previews'];

function teilen_box(array $fan): string {
    $link = base_url() . '/l/bio?r=' . $fan['ref_code'];
    $schwelle = (int)setting('fan_reward_schwelle', 3);
    $reward = setting('fan_reward') ? q_one('SELECT titel FROM ' . t('downloads') . ' WHERE id = ?', [(int)setting('fan_reward')]) : null;
    $html = '<h2>Teilen & Belohnung holen</h2><p class="sub">Schick deinen persönlichen Link an Freunde.';
    if ($reward) $html .= ' Sobald sich <b>' . $schwelle . '</b> darüber eintragen, bekommst du <b>' . h($reward['titel']) . '</b> exklusiv per Mail.';
    $html .= '</p><div class="teilen"><input readonly value="' . h($link) . '" onclick="this.select()"><button type="button" class="ziel big" onclick="navigator.clipboard.writeText(this.previousElementSibling.value);this.querySelector(\'span\').textContent=\'Kopiert ✓\'"><span>Link kopieren</span></button></div>';
    $html .= '<p class="meta">Bisher: ' . (int)$fan['ref_klicks'] . ' Aufrufe · ' . (int)$fan['ref_anmeldungen'] . ' Anmeldungen über deinen Link</p>';
    return $html;
}

// ---------- Bestätigen ----------
if (!empty($_GET['c'])) {
    $fan = q_one("SELECT * FROM {$T('fans')} WHERE token = ?", [(string)$_GET['c']]);
    if (!$fan) nicht_gefunden();
    if (!(int)$fan['bestaetigt']) {
        q("UPDATE {$T('fans')} SET bestaetigt = 1, abgemeldet = 0, ref_code = COALESCE(ref_code, ?) WHERE id = ?", [fan_ref_code(), $fan['id']]);
        $zahl = (int)q_val("SELECT COUNT(*) FROM {$T('fans')} WHERE bestaetigt = 1 AND abgemeldet = 0");
        benachrichtigen('fan', '💌 Neuer Fan: ' . ($fan['name'] ?: $fan['email']), 'Jetzt ' . $zahl . ' bestätigte Fans' . ($fan['quelle'] ? ' · über ' . $fan['quelle'] : ''), base_url() . '/#/fans');
        // Empfehlung gutschreiben – ggf. Belohnung verschicken
        if ($fan['ref_von']) {
            q("UPDATE {$T('fans')} SET ref_anmeldungen = ref_anmeldungen + 1 WHERE id = ?", [$fan['ref_von']]);
            $werber = q_one("SELECT * FROM {$T('fans')} WHERE id = ?", [$fan['ref_von']]);
            $schwelle = (int)setting('fan_reward_schwelle', 3);
            $dl = setting('fan_reward') ? q_one("SELECT * FROM {$T('downloads')} WHERE id = ? AND aktiv = 1", [(int)setting('fan_reward')]) : null;
            if ($werber && $dl && (int)$werber['ref_anmeldungen'] === $schwelle && (int)$werber['bestaetigt']) {
                try {
                    mail_senden($werber['email'], "Danke fürs Teilen – hier ist dein Geschenk 🎁", "Hi" . ($werber['name'] ? ' ' . $werber['name'] : '') . ",\n\n$schwelle Leute haben sich über deinen Link eingetragen – danke!\n\nDein exklusiver Download „{$dl['titel']}“:\n" . base_url() . '/dl/' . $dl['slug'] . '?k=' . $werber['token'] . "\n\n$k", ['List-Unsubscribe: <' . abmelde_link($werber) . '>']);
                } catch (Throwable $e) { /* Belohnung bei nächster Gelegenheit manuell */ }
            }
        }
        $fan = q_one("SELECT * FROM {$T('fans')} WHERE id = ?", [$fan['id']]);
    }
    pub_head("Du bist dabei – $k");
    echo '<p class="kicker">Bestätigt</p><h1>Willkommen in der Crew 🎉</h1><p class="sub">Du hörst als Erste:r von neuen Releases' . (str_contains((string)$fan['interessen'], 'producer') ? ', Projektdateien' : '') . ' und allem, was ansteht.</p>';
    echo teilen_box($fan);
    echo '<p class="mehr"><a href="' . h(asset_base()) . 'l/bio">Alle Links von ' . h($k) . ' →</a></p>';
    pub_foot();
    exit;
}

// ---------- Abmelden ----------
if (!empty($_GET['u'])) {
    $fan = q_one("SELECT * FROM {$T('fans')} WHERE token = ?", [(string)$_GET['u']]);
    if (!$fan) nicht_gefunden();
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        q("UPDATE {$T('fans')} SET abgemeldet = 1 WHERE id = ?", [$fan['id']]);
        pub_head('Abgemeldet');
        echo '<h1>Du bist abgemeldet.</h1><p class="sub">Keine Mails mehr von ' . h($k) . '. Schade – aber alles gut!</p>';
    } else {
        pub_head('Abmelden');
        echo '<h1>Abmelden?</h1><p class="sub">' . h($fan['email']) . ' bekommt dann keine Mails mehr von ' . h($k) . '.</p><form method="post"><button class="ziel big"><span>Ja, abmelden</span></button></form>';
    }
    pub_foot();
    exit;
}

// ---------- Eintragen ----------
$fehler = ''; $fertig = false;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $mail = strtolower(trim((string)($_POST['email'] ?? '')));
    $name = mb_substr(trim((string)($_POST['name'] ?? '')), 0, 100);
    $int = array_values(array_intersect(array_keys($INTERESSEN), (array)($_POST['interessen'] ?? [])));
    if (!empty($_POST['website'])) { $fertig = true; }                      // Honeypot: Bots füllen das versteckte Feld
    elseif (!filter_var($mail, FILTER_VALIDATE_EMAIL)) $fehler = 'Die E-Mail-Adresse sieht nicht richtig aus.';
    elseif (empty($_POST['ok'])) $fehler = 'Bitte bestätige das Häkchen, damit wir dir schreiben dürfen.';
    else {
        $werber = !empty($_POST['r']) ? q_one("SELECT id FROM {$T('fans')} WHERE ref_code = ?", [(string)$_POST['r']]) : null;
        $fan = q_one("SELECT * FROM {$T('fans')} WHERE email = ?", [$mail]);
        if ($fan) {
            q("UPDATE {$T('fans')} SET name = COALESCE(NULLIF(?, ''), name), interessen = ?, abgemeldet = 0, token = COALESCE(token, ?), ref_code = COALESCE(ref_code, ?) WHERE id = ?",
                [$name, implode(',', $int), fan_token(), fan_ref_code(), $fan['id']]);
        } else {
            q("INSERT INTO {$T('fans')} (email, name, interessen, quelle, token, ref_code, ref_von, created) VALUES (?,?,?,?,?,?,?,?)",
                [$mail, $name, implode(',', $int), mb_substr((string)($_POST['quelle'] ?? 'Fan-Seite'), 0, 110), fan_token(), fan_ref_code(), $werber['id'] ?? null, now_db()]);
        }
        $fan = q_one("SELECT * FROM {$T('fans')} WHERE email = ?", [$mail]);
        if (!(int)$fan['bestaetigt']) { try { fan_bestaetigungs_mail($fan); } catch (Throwable $e) { /* ohne Mail-Absender bleibt der Fan unbestätigt */ } }
        $fertig = true;
    }
}
pub_head("News von $k", "Trag dich ein und hör als Erste:r von neuer Musik von $k.");
if ($fertig): ?>
  <p class="kicker">Fast geschafft</p><h1>Check dein Postfach 📬</h1>
  <p class="sub">Wir haben dir eine Mail geschickt. Ein Klick auf den Link darin – dann bist du dabei. (Schau auch im Spam nach.)</p>
<?php else: ?>
  <p class="kicker">Newsletter</p><h1>Nichts mehr verpassen</h1>
  <p class="sub"><?= h(setting('fan_box_text') ?: "Neue Releases, Projektdateien und Auftritte von $k – direkt in dein Postfach. Kein Spam, versprochen.") ?></p>
  <?php if ($fehler): ?><p class="fehler"><?= h($fehler) ?></p><?php endif; ?>
  <?= fan_formular($_POST['quelle'] ?? 'Fan-Seite', (string)($_POST['r'] ?? $_GET['r'] ?? '')) ?>
<?php endif;
pub_foot();
