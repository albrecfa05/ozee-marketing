<?php
// Kalender-Abo (ICS): Content-Plan, Releases, Release-Aufgaben und Auftritte – z. B. in Google Kalender oder auf dem Handy abonnieren.
require __DIR__ . '/lib/core.php';
if (!oz_installed()) { http_response_code(503); exit; }
$soll = substr(hash_hmac('sha256', 'kalender', oz_config()['cron_token'] ?? ''), 0, 32);
if (!hash_equals($soll, (string)($_GET['t'] ?? ''))) { http_response_code(403); exit('Falscher Kalender-Link.'); }
oz_migrate();

function ics_text(string $s): string { return str_replace(["\\", ";", ",", "\r\n", "\n"], ["\\\\", "\;", "\\,", "\\n", "\\n"], $s); }
function ics_fold(string $line): string { return rtrim(chunk_split($line, 73, "\r\n "), "\r\n "); }
$ev = [];
$add = function (string $uid, string $datum, string $titel, string $text = '') use (&$ev) {
    $d = str_replace('-', '', $datum);
    $ev[] = ['BEGIN:VEVENT', 'UID:' . $uid . '@ozee-hq', 'DTSTAMP:' . gmdate('Ymd\THis\Z'), 'DTSTART;VALUE=DATE:' . $d,
        'DTEND;VALUE=DATE:' . date('Ymd', strtotime($datum . ' +1 day')), 'SUMMARY:' . ics_text($titel), 'DESCRIPTION:' . ics_text($text), 'END:VEVENT'];
};
$seit = date('Y-m-d', strtotime('-60 days'));
foreach (q_all('SELECT * FROM ' . t('releases') . ' WHERE datum >= ?', [$seit]) as $r) {
    $add('rel' . $r['id'], $r['datum'], '🎵 Release: ' . $r['titel'], trim(($r['artists'] ?? '') . ' ' . ($r['label'] ? '· ' . $r['label'] : '')));
    foreach (q_all('SELECT * FROM ' . t('tasks') . ' WHERE release_id = ? AND erledigt = 0', [$r['id']]) as $tk) {
        $add('task' . $tk['id'], date('Y-m-d', strtotime($r['datum'] . ' ' . ($tk['offset_tage'] >= 0 ? '+' : '') . $tk['offset_tage'] . ' days')), '☑ ' . $tk['titel'] . ' (' . $r['titel'] . ')', $tk['person'] ? 'Zuständig: ' . $tk['person'] : '');
    }
}
foreach (q_all('SELECT * FROM ' . t('posts') . ' WHERE datum >= ?', [$seit]) as $p) {
    $add('post' . $p['id'], $p['datum'], '📱 ' . ($p['plattform'] ? ucfirst($p['plattform']) . ': ' : '') . $p['titel'], trim(($p['person'] ? 'Zuständig: ' . $p['person'] . "\n" : '') . 'Status: ' . $p['status'] . "\n" . ($p['hook'] ?? '')));
}
// Auftritte (ohne die, die ohnehin aus einem importierten Kalender stammen)
foreach (q_all('SELECT * FROM ' . t('events') . ' WHERE datum >= ? AND kal_uid IS NULL', [$seit]) as $e) {
    $add('gig' . $e['id'], $e['datum'], '🎧 ' . $e['titel'] . ($e['zeit'] ? ' (' . $e['zeit'] . ')' : ''), trim(implode(', ', array_filter([$e['ort'], $e['stadt']])) . "\n" . ($e['notiz'] ?? '')));
}
header('Content-Type: text/calendar; charset=utf-8');
header('Content-Disposition: inline; filename="ozee-plan.ics"');
$lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ozee HQ//DE', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' . ics_text(setting('kuenstler', 'Ozee') . ' – Plan'), 'X-WR-TIMEZONE:Europe/Berlin'];
foreach ($ev as $e) foreach ($e as $l) $lines[] = $l;
$lines[] = 'END:VCALENDAR';
echo implode("\r\n", array_map('ics_fold', $lines)) . "\r\n";
