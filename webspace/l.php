<?php
// Öffentliche Smart-Link-Seite: /l/<slug>  (oder l.php?s=<slug>). Die Adresse /l/bio ist die Link-in-Bio-Seite.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/public.php';
if (!oz_installed()) { http_response_code(503); exit('Noch nicht eingerichtet.'); }
oz_migrate();

$slug = slugify((string)($_GET['s'] ?? 'bio'));
$link = q_one('SELECT * FROM ' . t('links') . ' WHERE slug = ? AND aktiv = 1', [$slug]);
if (!$link) nicht_gefunden();
zaehle((int)$link['id'], '_view');
$quelle = link_quelle();
zaehle_quelle((int)$link['id'], $quelle, 'aufrufe');
// Empfehlungslink eines Fans (?r=CODE): Aufruf gutschreiben, Code für die Anmeldung merken
$ref = preg_replace('/[^A-Za-z0-9]/', '', (string)($_GET['r'] ?? ''));
if ($ref !== '' && !ist_bot()) { try { q('UPDATE ' . t('fans') . ' SET ref_klicks = ref_klicks + 1 WHERE ref_code = ?', [$ref]); } catch (Throwable $e) {} }

$ziele = json_decode((string)$link['ziele'], true) ?: [];
$release = $link['release_id'] ? q_one('SELECT * FROM ' . t('releases') . ' WHERE id = ?', [$link['release_id']]) : null;
$cover = $link['cover_url'] ?: ($release['cover_url'] ?? '');
$istBio = $slug === 'bio';
$kuenstler = setting('kuenstler', 'Ozee');
$noch = $release && $release['datum'] && $release['datum'] > date('Y-m-d');

pub_head($istBio ? $kuenstler : $link['titel'] . ' – ' . ($release['artists'] ?? $kuenstler), $link['untertitel'] ?: ($istBio ? setting('bio_text') : 'Jetzt anhören'), $cover);

if ($cover) echo '<img class="cover' . ($istBio ? ' rund' : '') . '" src="' . h($cover) . '" alt="">';
echo '<h1>' . h($link['titel']) . '</h1>';
if ($link['untertitel']) echo '<p class="sub">' . h($link['untertitel']) . '</p>';
elseif ($istBio && setting('bio_text')) echo '<p class="sub">' . nl2br(h(setting('bio_text'))) . '</p>';
if ($noch) {
    echo '<p class="countdown" data-ziel="' . h($release['datum']) . 'T00:00:00">Erscheint am ' . h(date('d.m.Y', strtotime($release['datum']))) . '</p>';
}

// Spotify-Player direkt auf der Seite (nur wenn erschienen)
if ($release && !$noch && preg_match('~open\.spotify\.com/(?:intl-[a-z]+/)?(album|track)/([A-Za-z0-9]{22})~', (string)$release['spotify_url'], $sp)) {
    echo '<div class="embed"><iframe src="https://open.spotify.com/embed/' . $sp[1] . '/' . $sp[2] . '?utm_source=generator&theme=0" height="152" loading="lazy" allow="encrypted-media; clipboard-write; fullscreen; picture-in-picture" title="Spotify"></iframe></div>';
}
elseif ($release && !$noch && !empty($release['soundcloud_url'])) {
    echo '<div class="embed"><iframe height="166" scrolling="no" allow="autoplay" loading="lazy" title="SoundCloud" src="https://w.soundcloud.com/player/?url=' . rawurlencode($release['soundcloud_url']) . '&amp;color=%23' . ltrim(preg_match('/^#[0-9a-f]{6}$/i', (string)setting('farbe')) ? setting('farbe') : '#f3ef3d', '#') . '&amp;show_comments=false&amp;visual=false"></iframe></div>';
}
echo '<nav class="ziele">';
foreach ($ziele as $i => $z) {
    $typ = ZIEL_TYPEN[$z['key']] ?? ZIEL_TYPEN['link'];
    echo '<a class="ziel z-' . h($z['key']) . '" href="' . h(asset_base()) . 'go.php?l=' . (int)$link['id'] . '&amp;z=' . $i . '&amp;q=' . h($quelle) . '" rel="noopener">'
       . ziel_icon($z['key']) . '<span>' . h($z['label'] ?: $typ[0]) . '</span><em>' . h($typ[1]) . '</em></a>';
}
echo '</nav>';

if ($istBio) {
    // Neueste Releases mit eigenem Smart Link + aktive Downloads automatisch anzeigen
    $neu = q_all('SELECT l.slug, l.titel, COALESCE(NULLIF(l.cover_url, \'\'), r.cover_url) AS cover, r.datum FROM ' . t('links') . ' l LEFT JOIN ' . t('releases') . " r ON r.id = l.release_id WHERE l.aktiv = 1 AND l.slug <> 'bio' ORDER BY (r.datum IS NULL), r.datum DESC, l.id DESC LIMIT 4");
    if ($neu) {
        echo '<h2>Neu</h2><div class="kacheln">';
        foreach ($neu as $n) echo '<a class="kachel" href="' . h(asset_base()) . 'l/' . h($n['slug']) . '?q=bio">' . ($n['cover'] ? '<img src="' . h($n['cover']) . '" alt="" loading="lazy">' : '<div class="ph"></div>') . '<span>' . h($n['titel']) . '</span></a>';
        echo '</div>';
    }
    $ev = q_all('SELECT * FROM ' . t('events') . ' WHERE oeffentlich = 1 AND datum >= ? ORDER BY datum LIMIT 4', [date('Y-m-d')]);
    if ($ev) {
        echo '<h2>Live</h2><div class="events">';
        foreach ($ev as $e) {
            $tag = date('d', strtotime($e['datum'])); $mon = ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'][(int)date('n', strtotime($e['datum'])) - 1];
            echo ($e['ticket_url'] ? '<a class="event" href="' . h($e['ticket_url']) . '" rel="noopener">' : '<div class="event">')
               . '<div class="dt"><b>' . $tag . '</b><small>' . $mon . '</small></div><div><b>' . h($e['titel']) . '</b><div class="meta" style="margin:0">' . h(trim($e['ort'] . ', ' . $e['stadt'], ', ')) . ($e['zeit'] ? ' · ' . h($e['zeit']) : '') . '</div></div>'
               . ($e['ticket_url'] ? '<em>Tickets</em></a>' : '<span></span></div>');
        }
        echo '</div>';
    }
    $dls = q_all('SELECT slug, titel FROM ' . t('downloads') . ' WHERE aktiv = 1 AND exklusiv = 0 ORDER BY id DESC LIMIT 4');
    if ($dls) {
        echo '<h2>Gratis für Producer</h2><nav class="ziele">';
        foreach ($dls as $d) echo '<a class="ziel z-download" href="' . h(asset_base()) . 'dl/' . h($d['slug']) . '">' . ziel_icon('download') . '<span>' . h($d['titel']) . '</span><em>Holen</em></a>';
        echo '</nav>';
    }
}
// Fan-Liste: auf der Bio-Seite immer, bei kommenden Releases als „Erinnere mich“
if ($istBio || $noch) {
    require_once __DIR__ . '/lib/mail.php';
    echo '<div class="fanbox"><h2>' . ($noch ? 'Erinnere mich zum Release' : 'Nichts mehr verpassen') . '</h2>' . fan_formular($istBio ? 'Link in Bio' : 'Smart Link: ' . $link['titel'], $ref, true) . '</div>';
}
if (setting('epk_aktiv') && $istBio) echo '<p class="mehr"><a href="' . h(asset_base()) . 'epk.php">Presse & Booking →</a></p>';
?>
<script>
(function(){var c=document.querySelector('.countdown');if(!c)return;var z=new Date(c.dataset.ziel).getTime();
function t(){var d=z-Date.now();if(d<=0){c.textContent='Jetzt draußen!';return}var T=Math.floor(d/864e5),S=Math.floor(d/36e5)%24,M=Math.floor(d/6e4)%60;
c.innerHTML='<b>'+T+'</b> Tage <b>'+S+'</b> Std <b>'+M+'</b> Min bis zum Release';}t();setInterval(t,30000);})();
</script>
<?php
pub_foot();
