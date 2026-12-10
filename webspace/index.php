<?php
// Ozee HQ – Cockpit (die eigentliche Oberfläche baut assets/app.js)
require __DIR__ . '/lib/core.php';
if (!oz_installed()) { header('Location: install.php'); exit; }
$v = urlencode(OZ_VERSION);
?><!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#000000">
<script>try{document.documentElement.dataset.theme=localStorage.getItem("ozTheme")||"ozee"}catch(e){document.documentElement.dataset.theme="ozee"}</script>
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>Ozee HQ</title>
<link rel="manifest" href="manifest.webmanifest?v=<?= $v ?>">
<link rel="icon" href="assets/icon.svg?v=<?= $v ?>" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/icon.svg?v=<?= $v ?>">
<link rel="stylesheet" href="assets/fonts.css?v=<?= $v ?>">
<link rel="stylesheet" href="assets/app.css?v=<?= $v ?>">
</head>
<body>
<div id="app"></div>
<script src="assets/vendor/chart.umd.min.js?v=<?= $v ?>"></script>
<script src="assets/vendor/qrcode.js?v=<?= $v ?>"></script>
<script>window.OZ_VERSION = <?= json_encode(OZ_VERSION) ?>;</script>
<script src="assets/vorlagen.js?v=<?= $v ?>"></script>
<script src="assets/app.js?v=<?= $v ?>"></script>
<script src="assets/app2.js?v=<?= $v ?>"></script>
<script src="assets/app3.js?v=<?= $v ?>"></script>
<script src="assets/app4.js?v=<?= $v ?>"></script>
<script src="assets/mobil.js?v=<?= $v ?>"></script>
</body>
</html>
