<?php
// Automatischer Abgleich. Am besten stündlich laufen lassen:
// Hostinger → hPanel → Erweitert → Cron-Jobs → „Benutzerdefiniert“, stündlich:
//   curl -s "https://DEINE-ADRESSE/cron.php?t=TOKEN" >/dev/null   (den fertigen Befehl zeigt das Cockpit unter Verbindungen)
// Jeder Lauf: Postfächer + Kalender + Autopilot. Spotify, YouTube, Insta, TikTok, SoundCloud höchstens alle 6 Stunden.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/sync.php';
require __DIR__ . '/lib/social.php';
require __DIR__ . '/lib/bericht.php';
require __DIR__ . '/lib/mail.php';
require __DIR__ . '/lib/verbindungen.php';
header('Content-Type: text/plain; charset=utf-8');
if (!oz_installed()) { http_response_code(503); exit("nicht eingerichtet\n"); }
$token = PHP_SAPI === 'cli' ? ($argv[1] ?? '') : ($_GET['t'] ?? '');
if (!hash_equals((string)(oz_config()['cron_token'] ?? ''), (string)$token)) { http_response_code(403); exit("falscher Token\n"); }
@set_time_limit(170);
oz_migrate();
meta_set('cron_lauf', now_db());
$out = [];
try { $out['postfaecher'] = mail_sync_alle(); } catch (Throwable $e) { $out['postfaecher'] = ['fehler' => $e->getMessage()]; }
try { $out['kalender'] = kalender_sync_alle(); } catch (Throwable $e) { $out['kalender'] = ['fehler' => $e->getMessage()]; }
$last = meta_get('last_sync');
if (!$last || strtotime($last) < time() - 6 * 3600 || isset($_GET['voll'])) $out['abgleich'] = sync_all();
try { $out['autopilot'] = autopilot(); } catch (Throwable $e) { $out['autopilot'] = ['fehler' => $e->getMessage()]; }
// Montags: Wochenbericht per Mail (falls in den Einstellungen eine Adresse steht)
try { if ($an = bericht_mail_faellig(kennzahlen_liste())) $out['wochenbericht'] = 'gesendet an ' . $an; } catch (Throwable $e) { $out['wochenbericht'] = ['fehler' => $e->getMessage()]; }
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . "\n";
