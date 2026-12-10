<?php
// Liefert hochgeladene Bilder (Pressefotos, Logos) aus. Nur als „öffentlich“ markierte – oder für angemeldete Nutzer.
require __DIR__ . '/lib/core.php';
if (!oz_installed()) { http_response_code(404); exit; }
$m = q_one('SELECT * FROM ' . t('media') . ' WHERE id = ?', [(int)($_GET['id'] ?? 0)]);
if (!$m || (!(int)$m['oeffentlich'] && !current_user())) { http_response_code(404); exit; }
$pfad = oz_wartung_dir() . '/daten/' . basename($m['datei']);
if (!is_file($pfad)) { http_response_code(404); exit; }
$typen = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif', 'pdf' => 'application/pdf'];
$ext = strtolower(pathinfo($pfad, PATHINFO_EXTENSION));
header('Content-Type: ' . ($typen[$ext] ?? 'application/octet-stream'));
header('Content-Length: ' . filesize($pfad));
header('Cache-Control: public, max-age=86400');
header('X-Content-Type-Options: nosniff');
if (isset($_GET['download'])) header('Content-Disposition: attachment; filename="' . str_replace('"', '', $m['original_name'] ?: basename($pfad)) . '"');
readfile($pfad);
