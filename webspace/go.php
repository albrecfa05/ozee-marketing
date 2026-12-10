<?php
// Klick-Weiterleitung für Smart Links: zählt anonym und leitet weiter.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/public.php';
if (!oz_installed()) { http_response_code(503); exit; }
$link = q_one('SELECT id, ziele FROM ' . t('links') . ' WHERE id = ?', [(int)($_GET['l'] ?? 0)]);
$ziele = $link ? (json_decode((string)$link['ziele'], true) ?: []) : [];
$z = $ziele[(int)($_GET['z'] ?? -1)] ?? null;
if (!$z || !preg_match('~^https?://~i', $z['url'])) { header('Location: ' . asset_base() . 'l/bio'); exit; }
zaehle((int)$link['id'], $z['key']);
zaehle_quelle((int)$link['id'], link_quelle(), 'klicks');
header('Cache-Control: no-store');
header('Location: ' . $z['url'], true, 302);
