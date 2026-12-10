<?php
// Verbindet Instagram bzw. TikTok per Login (OAuth). Start: oauth.php?p=instagram|tiktok
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/sync.php';
require __DIR__ . '/lib/social.php';
if (!oz_installed()) { header('Location: install.php'); exit; }
oz_migrate();
$me = current_user();
$zurueck = function (string $msg, bool $ok = true) { header('Location: index.php#/kanaele?' . ($ok ? 'ok' : 'fehler') . '=' . rawurlencode($msg)); exit; };
if (!$me || $me['rolle'] !== 'admin') $zurueck('Nur Admins können Kanäle verbinden – bitte im Cockpit anmelden.', false);

if (isset($_GET['p'])) {
    $p = $_GET['p'] === 'tiktok' ? 'tiktok' : 'instagram';
    if ($p === 'instagram' && (!setting('ig_app_id') || !setting('ig_app_secret'))) $zurueck('Erst Instagram-App-ID und -Secret in den Einstellungen eintragen.', false);
    if ($p === 'tiktok' && (!setting('tt_client_key') || !setting('tt_client_secret'))) $zurueck('Erst TikTok Client Key und Secret in den Einstellungen eintragen.', false);
    $state = bin2hex(random_bytes(12));
    $_SESSION['oauth'] = ['state' => $state, 'p' => $p, 't' => time()];
    header('Location: ' . ($p === 'tiktok' ? tt_oauth_url($state) : ig_oauth_url($state)));
    exit;
}

$o = $_SESSION['oauth'] ?? null;
unset($_SESSION['oauth']);
if (!empty($_GET['error'])) $zurueck('Abgebrochen: ' . ($_GET['error_description'] ?? $_GET['error']), false);
if (!$o || !hash_equals($o['state'], (string)($_GET['state'] ?? '')) || $o['t'] < time() - 900) $zurueck('Sitzung abgelaufen – bitte noch einmal verbinden.', false);
if (empty($_GET['code'])) $zurueck('Keine Freigabe erhalten.', false);
try {
    $name = $o['p'] === 'tiktok' ? tt_oauth_callback((string)$_GET['code']) : ig_oauth_callback((string)$_GET['code']);
    try { $o['p'] === 'tiktok' ? tiktok_sync() : instagram_sync(); } catch (Throwable $e) { /* erster Abgleich darf scheitern */ }
    $zurueck(($o['p'] === 'tiktok' ? 'TikTok' : 'Instagram') . ' verbunden' . ($name ? ": $name" : '') . ' ✓');
} catch (Throwable $e) {
    $zurueck('Verbindung fehlgeschlagen: ' . $e->getMessage(), false);
}
