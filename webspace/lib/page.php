<?php
// Gemeinsamer Seitenrahmen für install.php und admin.php (das Cockpit hat einen eigenen in index.php)
function page_head(string $titel): void {
    $v = urlencode(OZ_VERSION);
    echo '<!doctype html><html lang="de"><head><meta charset="utf-8">'
       . '<meta name="viewport" content="width=device-width, initial-scale=1">'
       . '<meta name="robots" content="noindex">'
       . '<title>' . h($titel) . ' · Ozee HQ</title>'
       . '<link rel="stylesheet" href="assets/fonts.css?v=' . $v . '">'
       . '<link rel="stylesheet" href="assets/app.css?v=' . $v . '">'
       . '</head><body class="plain">';
}
function page_foot(): void {
    echo '<footer class="foot">Ozee HQ · Version ' . h(OZ_VERSION) . '</footer></body></html>';
}
