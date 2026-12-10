<?php
// Electronic Press Kit: Bio, Zahlen, Musik, Video, Pressefotos, Auftritte, Booking – eine Seite für Veranstalter & Presse.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/public.php';
if (!oz_installed()) { http_response_code(503); exit; }
oz_migrate();
if (!setting('epk_aktiv') && !current_user()) nicht_gefunden();
$k = setting('kuenstler', 'Ozee');
$fotos = q_all('SELECT * FROM ' . t('media') . " WHERE oeffentlich = 1 AND typ = 'presse' ORDER BY id DESC");
$logos = q_all('SELECT * FROM ' . t('media') . " WHERE oeffentlich = 1 AND typ = 'logo' ORDER BY id DESC");
$hero = $fotos[0] ?? null;
$bild = $hero ? base_url() . '/img.php?id=' . $hero['id'] : '';
$wert = fn($p, $kz) => q_val('SELECT wert FROM ' . t('metrics') . ' WHERE plattform = ? AND kennzahl = ? ORDER BY datum DESC LIMIT 1', [$p, $kz]);
$kurz = fn($n) => $n >= 1000000 ? round($n / 1000000, 1) . ' Mio.' : ($n >= 10000 ? round($n / 1000) . 'K' : number_format((int)$n, 0, ',', '.'));
$stats = array_filter([
    'Monatliche Hörer · Spotify' => $wert('spotify', 'hoerer'), 'Abonnenten · YouTube' => $wert('youtube', 'abonnenten'),
    'Follower · Instagram' => $wert('instagram', 'follower'), 'Follower · TikTok' => $wert('tiktok', 'follower'),
]);
$rel = q_all('SELECT * FROM ' . t('releases') . " WHERE status = 'veröffentlicht' AND datum <= ? AND art = 'eigen' ORDER BY datum DESC LIMIT 8", [date('Y-m-d')]);
$feat = q_all('SELECT * FROM ' . t('releases') . " WHERE status = 'veröffentlicht' AND datum <= ? AND art = 'erscheint_in' ORDER BY datum DESC LIMIT 8", [date('Y-m-d')]);
$events = q_all('SELECT * FROM ' . t('events') . ' WHERE oeffentlich = 1 ORDER BY datum DESC LIMIT 8');
$links = array_filter(['Spotify' => setting('spotify_artist'), 'Instagram' => setting('link_instagram'), 'TikTok' => setting('link_tiktok'), 'YouTube' => setting('link_youtube'), 'SoundCloud' => setting('link_soundcloud') ?: setting('sc_profil'), 'Beatport' => setting('link_beatport'), 'Website' => setting('link_website')]);
pub_head("$k – Presse & Booking", setting('bio_kurz') ?: "Electronic Press Kit von $k", $bild);
?>
<div class="epk">
  <?php if ($hero): ?><img class="cover" style="width:100%;max-width:100%;aspect-ratio:16/9;margin:0 0 22px" src="<?= h($bild) ?>" alt="<?= h($k) ?>"><?php endif; ?>
  <p class="kicker">Presse & Booking</p>
  <h1><?= h($k) ?></h1>
  <?php if (setting('dna_genre')): ?><p class="sub"><?= h(setting('dna_genre')) ?><?= setting('dna_stadt') ? ' · ' . h(setting('dna_stadt')) : '' ?></p><?php endif; ?>
  <?php if (setting('bio_kurz')): ?><p class="lead"><?= nl2br(h(setting('bio_kurz'))) ?></p><?php endif; ?>
  <?php if (setting('booking_email')): ?><a class="ziel big" style="max-width:340px" href="mailto:<?= h(setting('booking_email')) ?>?subject=<?= rawurlencode("Booking-Anfrage $k") ?>"><?= ziel_icon('newsletter') ?><span>Booking anfragen</span></a><?php endif; ?>

  <?php if ($stats): ?><section><h2>In Zahlen</h2><div class="stats"><?php foreach ($stats as $l => $n): ?><div class="stat"><b><?= h($kurz($n)) ?></b><span><?= h($l) ?></span></div><?php endforeach; ?></div></section><?php endif; ?>

  <?php $hl = array_filter(array_map('trim', explode("\n", (string)setting('epk_highlights')))); if ($hl): ?>
  <section><h2>Highlights</h2><ul><?php foreach ($hl as $x): ?><li><?= h(ltrim($x, '-• ')) ?></li><?php endforeach; ?></ul></section><?php endif; ?>

  <?php if (setting('bio_lang')): ?><section><h2>Biografie</h2><p style="white-space:pre-line"><?= h(setting('bio_lang')) ?></p></section><?php endif; ?>

  <?php if (preg_match('~(?:youtu\.be/|v=|shorts/|embed/)([A-Za-z0-9_-]{11})~', (string)setting('epk_video'), $yt)): ?>
  <section><h2>Video</h2><div class="video"><iframe src="https://www.youtube-nocookie.com/embed/<?= h($yt[1]) ?>" title="Video" loading="lazy" allowfullscreen></iframe></div></section><?php endif; ?>

  <?php if ($rel): ?><section><h2>Musik</h2><div class="disko"><?php foreach ($rel as $r): ?>
    <a href="<?= h($r['spotify_url'] ?: '#') ?>" rel="noopener"><?php if ($r['cover_url']): ?><img src="<?= h($r['cover_url']) ?>" alt="" loading="lazy"><?php endif; ?><?= h($r['titel']) ?><small><?= h(trim(($r['label'] ?: '') . ' · ' . substr((string)$r['datum'], 0, 4), ' ·')) ?></small></a>
  <?php endforeach; ?></div></section><?php endif; ?>

  <?php if ($feat): ?><section><h2>Erscheint auch auf</h2><div class="disko"><?php foreach ($feat as $r): ?>
    <a href="<?= h($r['spotify_url'] ?: '#') ?>" rel="noopener"><?php if ($r['cover_url']): ?><img src="<?= h($r['cover_url']) ?>" alt="" loading="lazy"><?php endif; ?><?= h($r['titel']) ?><small><?= h($r['artists'] ?: '') ?></small></a>
  <?php endforeach; ?></div></section><?php endif; ?>

  <?php if ($fotos): ?><section><h2>Pressefotos</h2><p class="meta">Zum Herunterladen anklicken · frei für redaktionelle Nutzung mit Nennung „<?= h($k) ?>“</p><div class="fotos"><?php foreach ($fotos as $f): ?>
    <a href="img.php?id=<?= (int)$f['id'] ?>&amp;download=1"><img src="img.php?id=<?= (int)$f['id'] ?>" alt="<?= h($f['titel']) ?>" loading="lazy"></a><?php endforeach; ?></div></section><?php endif; ?>

  <?php if ($logos): ?><section><h2>Logos</h2><div class="fotos"><?php foreach ($logos as $f): ?><a href="img.php?id=<?= (int)$f['id'] ?>&amp;download=1" style="background:#fff;padding:14px"><img src="img.php?id=<?= (int)$f['id'] ?>" alt="Logo" style="aspect-ratio:auto;object-fit:contain"></a><?php endforeach; ?></div></section><?php endif; ?>

  <?php if ($events): ?><section><h2>Auftritte</h2><div class="events"><?php foreach ($events as $e): ?>
    <div class="event"><div class="dt"><b><?= h(date('d', strtotime($e['datum']))) ?></b><small><?= h(date('m/y', strtotime($e['datum']))) ?></small></div><div><b><?= h($e['titel']) ?></b><div class="meta" style="margin:0"><?= h(trim($e['ort'] . ', ' . $e['stadt'], ', ')) ?></div></div><span></span></div>
  <?php endforeach; ?></div></section><?php endif; ?>

  <?php if ($links): ?><section><h2>Links</h2><nav class="ziele"><?php foreach ($links as $l => $u): ?><a class="ziel" href="<?= h($u) ?>" rel="noopener"><?= ziel_icon(strtolower($l)) ?><span><?= h($l) ?></span><em>Öffnen</em></a><?php endforeach; ?></nav></section><?php endif; ?>

  <section><h2>Kontakt</h2><p><?= h(setting('booking_name') ?: $k) ?><?php if (setting('booking_email')): ?><br><a href="mailto:<?= h(setting('booking_email')) ?>" style="color:var(--accent)"><?= h(setting('booking_email')) ?></a><?php endif; ?></p></section>
</div>
<?php pub_foot();
