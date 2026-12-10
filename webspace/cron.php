<?php
// Täglicher Abgleich (Spotify-Releases, YouTube-Zahlen).
// Hostinger → hPanel → Erweitert → Cron-Jobs: Typ „PHP“ oder per URL, z. B. täglich 06:00:
//   https://DEINE-ADRESSE/cron.php?t=TOKEN   (den fertigen Link zeigt das Cockpit unter Einstellungen)
// oder als Befehl: /usr/bin/php /home/…/public_html/cron.php TOKEN
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/sync.php';
require __DIR__ . '/lib/social.php';
require __DIR__ . '/lib/bericht.php';
header('Content-Type: text/plain; charset=utf-8');
if (!oz_installed()) { http_response_code(503); exit("nicht eingerichtet\n"); }
$token = PHP_SAPI === 'cli' ? ($argv[1] ?? '') : ($_GET['t'] ?? '');
if (!hash_equals((string)(oz_config()['cron_token'] ?? ''), (string)$token)) { http_response_code(403); exit("falscher Token\n"); }
@set_time_limit(120);
oz_migrate();
$out = sync_all();
// Montags: Wochenbericht per Mail (falls in den Einstellungen eine Adresse steht)
try { if ($an = bericht_mail_faellig(kennzahlen_liste())) $out['wochenbericht'] = 'gesendet an ' . $an; } catch (Throwable $e) { $out['wochenbericht'] = ['fehler' => $e->getMessage()]; }
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . "\n";
