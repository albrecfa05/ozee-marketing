<?php
// Öffentlicher Release-Feed für die Hauptwebsite (ozeemusic.com) – wird von assets/embed.js gelesen.
// Enthält nur, was ohnehin öffentlich ist: erschienene (bzw. angekündigte) Releases, öffentliche Auftritte, Profil-Links.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/verbindungen.php';
header('Access-Control-Allow-Origin: *');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
if (!oz_installed()) { http_response_code(503); exit('{"fehler":"nicht eingerichtet"}'); }
try { oz_migrate(); $feed = website_feed(); }
catch (Throwable $e) { http_response_code(500); error_log('Ozee HQ feed: ' . $e->getMessage()); exit('{"fehler":"Feed gerade nicht verfügbar"}'); }
$json = json_encode($feed, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
$etag = '"' . substr(md5($json), 0, 16) . '"';
header('Cache-Control: public, max-age=300');
header('ETag: ' . $etag);
if (trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) { http_response_code(304); exit; }
echo $json;
