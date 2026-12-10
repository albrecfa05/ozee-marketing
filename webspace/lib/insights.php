<?php
// Auswertungen: Artist-Profil-Score, Kampagnen-Check, Newsletter-Text.

/** Wie professionell wirkt der Auftritt? 0–100 Punkte mit konkreten Verbesserungen. */
function profil_score(): array {
    $s = settings_all();
    $heute = date('Y-m-d');
    $p = [];
    $add = function (string $bereich, string $titel, int $max, int $ist, string $tipp, string $link) use (&$p) {
        $p[] = ['bereich' => $bereich, 'titel' => $titel, 'max' => $max, 'punkte' => max(0, min($max, $ist)), 'tipp' => $tipp, 'link' => $link];
    };
    $dna = count(array_filter([$s['dna_genre'] ?? '', $s['dna_vibe'] ?? '', $s['dna_zielgruppe'] ?? '', $s['dna_usp'] ?? '', $s['dna_referenzen'] ?? '']));
    $add('Identität', 'Künstler-DNA ausgefüllt', 10, $dna * 2, 'Genre, Sound, Zielgruppe, Besonderheit und Referenzen eintragen – daraus entstehen alle Texte und Vorschläge.', '#/brand');
    $bio = (mb_strlen($s['bio_kurz'] ?? '') >= 60 ? 5 : 0) + (mb_strlen($s['bio_lang'] ?? '') >= 400 ? 5 : 0);
    $add('Identität', 'Bio kurz & lang', 10, $bio, 'Eine Kurz-Bio (1–2 Sätze) für Profile und eine lange Bio (ca. 150 Wörter) fürs Presse-Kit. Der Generator unter Branding macht den Entwurf.', '#/brand');
    $brand = json_decode((string)($s['brand'] ?? ''), true) ?: [];
    $add('Identität', 'Farben & Schriften festgelegt', 5, !empty($brand['farben']) ? 5 : 0, 'Eine feste Palette sorgt dafür, dass Cover, Storys und Seiten zusammenpassen.', '#/brand');
    $fotos = (int)q_val('SELECT COUNT(*) FROM ' . t('media') . " WHERE typ = 'presse'");
    $add('Presse', 'Pressefotos (mind. 3)', 8, min(8, $fotos * 3), 'Mindestens drei aktuelle Pressefotos in hoher Auflösung, quer und hoch.', '#/epk');
    $add('Presse', 'Presse-Kit mit Booking-Kontakt', 5, (!empty($s['epk_aktiv']) ? 2 : 0) + (!empty($s['booking_email']) ? 3 : 0), 'EPK einschalten und eine Booking-Adresse hinterlegen – Veranstalter wollen alles auf einer Seite.', '#/epk');
    $bioLink = (int)q_val('SELECT COUNT(*) FROM ' . t('links') . " WHERE slug = 'bio' AND aktiv = 1");
    $add('Reichweite', 'Link-in-Bio-Seite aktiv', 6, $bioLink ? 6 : 0, 'Die /l/bio-Seite in Instagram und TikTok verlinken – zählt Klicks und zeigt neue Releases automatisch.', '#/links');
    $kanaele = (setting('spotify_artist') ? 1 : 0) + (setting('youtube_channel') ? 1 : 0) + (meta_get('ig_token') ? 1 : 0) + (meta_get('tt_token') ? 1 : 0) + (setting('sc_profil') ? 1 : 0);
    $add('Reichweite', 'Kanäle verbunden', 8, (int)round($kanaele * 1.6), 'Spotify, YouTube, Instagram, TikTok und SoundCloud verbinden, dann laufen Zahlen automatisch.', '#/einstellungen');
    $online30 = (int)q_val('SELECT COUNT(*) FROM ' . t('posts') . " WHERE status = 'online' AND datum >= ?", [date('Y-m-d', strtotime('-30 days'))]);
    $add('Content', 'Regelmäßig posten (30 Tage)', 14, $online30 >= 12 ? 14 : ($online30 >= 8 ? 10 : ($online30 >= 4 ? 6 : $online30)), "Ziel: 3+ Posts pro Woche. Zuletzt: $online30 in 30 Tagen. „Woche füllen“ plant automatisch.", '#/content');
    $saeulen = (int)q_val('SELECT COUNT(DISTINCT saeule) FROM ' . t('posts') . " WHERE datum >= ? AND saeule IS NOT NULL AND saeule <> ''", [date('Y-m-d', strtotime('-30 days'))]);
    $add('Content', 'Abwechslung (Content-Säulen)', 6, min(6, $saeulen * 2), 'Mischung aus Producer-Wissen, Release, Community, DJ/Live und Persönlichem – nicht nur Promo.', '#/vorlagen');
    $letzterRel = q_val('SELECT MAX(datum) FROM ' . t('releases') . " WHERE datum <= ? AND status <> 'verworfen' AND art = 'eigen'", [$heute]);
    $naechster = q_val('SELECT MIN(datum) FROM ' . t('releases') . " WHERE datum > ? AND status <> 'verworfen' AND art = 'eigen'", [$heute]);
    $rhythmus = ($letzterRel && $letzterRel >= date('Y-m-d', strtotime('-75 days'))) || ($naechster && $naechster <= date('Y-m-d', strtotime('+60 days')));
    $add('Musik', 'Release-Rhythmus', 8, $rhythmus ? 8 : 2, 'Alle 6–8 Wochen etwas Neues (Single, Remix, Edit) hält den Algorithmus und Release Radar warm.', '#/releases');
    $kampagne = 0;
    if ($naechster) {
        $rid = q_val('SELECT id FROM ' . t('releases') . " WHERE datum = ? AND art = 'eigen' LIMIT 1", [$naechster]);
        $kampagne = min(4, (int)q_val('SELECT COUNT(*) FROM ' . t('posts') . ' WHERE release_id = ?', [$rid])) + (q_val('SELECT id FROM ' . t('links') . ' WHERE release_id = ?', [$rid]) ? 3 : 0);
    } elseif ($letzterRel) $kampagne = 3;
    $add('Musik', 'Nächster Release hat Kampagne & Smart Link', 7, $kampagne, '„Kampagne mit einem Klick“ auf der Release-Seite legt Posts, Storys und Aufgaben an.', '#/releases');
    $fans = (int)q_val('SELECT COUNT(*) FROM ' . t('fans') . ' WHERE bestaetigt = 1 AND abgemeldet = 0');
    $add('Community', 'Eigene Fan-Liste', 8, $fans >= 100 ? 8 : ($fans >= 25 ? 6 : ($fans > 0 ? 3 : 0)), "Follower gehören der Plattform, E-Mails gehören dir. Aktuell $fans bestätigte Fans.", '#/fans');
    $zahlen = q_val('SELECT MAX(datum) FROM ' . t('metrics'));
    $add('Daten', 'Zahlen aktuell', 5, $zahlen && $zahlen >= date('Y-m-d', strtotime('-8 days')) ? 5 : 0, 'Einmal pro Woche Zahlen eintragen oder Kanäle verbinden.', '#/zahlen');
    $score = array_sum(array_column($p, 'punkte'));
    $max = array_sum(array_column($p, 'max'));
    usort($p, fn($a, $b) => ($b['max'] - $b['punkte']) <=> ($a['max'] - $a['punkte']));
    return ['score' => (int)round($score / $max * 100), 'punkte' => $p];
}

/** Kampagnen-Check: Ist-Stand gegen Ziele, linear über die Kampagnendauer erwartet. */
function kampagne_check(array $r): array {
    $ziele = json_decode((string)($r['ziele'] ?? ''), true) ?: [];
    $tage = (int)($ziele['tage'] ?? 30);
    $datum = $r['datum'] ?: date('Y-m-d');
    $start = date('Y-m-d', strtotime($datum . ' -' . (int)round($tage / 2) . ' days'));
    $ende = date('Y-m-d', strtotime($start . " +$tage days"));
    $heute = date('Y-m-d');
    $vergangen = max(0, min(1, (strtotime($heute) - strtotime($start)) / max(1, strtotime($ende) - strtotime($start))));
    $link = q_one('SELECT id FROM ' . t('links') . ' WHERE release_id = ? LIMIT 1', [$r['id']]);
    $klicks = $aufrufe = 0; $ziele_klicks = [];
    if ($link) {
        $klicks = (int)q_val('SELECT COALESCE(SUM(anzahl),0) FROM ' . t('clicks') . " WHERE link_id = ? AND ziel <> '_view' AND datum >= ?", [$link['id'], $start]);
        $aufrufe = (int)q_val('SELECT COALESCE(SUM(anzahl),0) FROM ' . t('clicks') . " WHERE link_id = ? AND ziel = '_view' AND datum >= ?", [$link['id'], $start]);
        $ziele_klicks = q_all('SELECT ziel, SUM(anzahl) AS n FROM ' . t('clicks') . " WHERE link_id = ? AND ziel <> '_view' GROUP BY ziel ORDER BY n DESC", [$link['id']]);
    }
    $presaves = (int)q_val('SELECT COALESCE(SUM(anzahl),0) FROM ' . t('clicks') . " WHERE link_id = ? AND ziel = 'presave'", [$link['id'] ?? 0]);
    $f0 = q_val("SELECT wert FROM " . t('metrics') . " WHERE plattform='spotify' AND kennzahl='follower' AND datum <= ? ORDER BY datum DESC LIMIT 1", [$start])
       ?? q_val("SELECT wert FROM " . t('metrics') . " WHERE plattform='spotify' AND kennzahl='follower' AND datum >= ? ORDER BY datum ASC LIMIT 1", [$start]);
    $f1 = q_val("SELECT wert FROM " . t('metrics') . " WHERE plattform='spotify' AND kennzahl='follower' ORDER BY datum DESC LIMIT 1");
    $posts = q_all('SELECT id, titel, format, vorlage, status, datum, views, plattform FROM ' . t('posts') . ' WHERE release_id = ?', [$r['id']]);
    $online = array_values(array_filter($posts, fn($p) => $p['status'] === 'online'));
    $mitViews = array_filter($online, fn($p) => (int)$p['views'] > 0);
    $views = array_sum(array_map(fn($p) => (int)$p['views'], $online));
    $schnittAlle = (float)q_val("SELECT AVG(views) FROM " . t('posts') . " WHERE status = 'online' AND views > 0");
    $schnittKamp = $mitViews ? $views / count($mitViews) : null;
    $ist = ['klicks' => $klicks, 'follower' => ($f0 !== null && $f1 !== null) ? (int)$f1 - (int)$f0 : null, 'views' => $views, 'posts' => count($online), 'presaves' => $presaves];
    $stand = [];
    foreach ($ist as $k => $wert) {
        if (empty($ziele[$k])) continue;
        $soll = $ziele[$k] * $vergangen;
        $stand[$k] = ['ziel' => (int)$ziele[$k], 'ist' => $wert, 'soll_heute' => (int)round($soll),
            'status' => $wert === null ? 'unbekannt' : ($vergangen < 0.08 ? 'start' : ($wert >= $soll * 0.9 ? 'gut' : ($wert >= $soll * 0.6 ? 'knapp' : 'zurueck')))];
    }
    return ['start' => $start, 'ende' => $ende, 'fortschritt' => round($vergangen * 100), 'ziele' => $ziele, 'ist' => $ist, 'stand' => $stand,
        'link' => $link, 'aufrufe' => $aufrufe, 'klickrate' => $aufrufe ? round($klicks / $aufrufe * 100) : null, 'ziel_klicks' => $ziele_klicks,
        'schnitt_kampagne' => $schnittKamp ? (int)round($schnittKamp) : null, 'schnitt_alle' => $schnittAlle ? (int)round($schnittAlle) : null,
        'posts_geplant' => count($posts) - count($online), 'formate' => array_values(array_unique(array_filter(array_column($online, 'vorlage'))))];
}

function newsletter_text(array $nl, array $fan): string {
    $ersatz = ['{name}' => $fan['name'] ?? '', '{vorname}' => explode(' ', trim((string)($fan['name'] ?? '')))[0] ?: 'du'];
    if (!empty($fan['ref_code'])) $ersatz['{teilen_link}'] = base_url() . '/l/bio?r=' . $fan['ref_code'];
    $text = strtr((string)$nl['text'], $ersatz);
    $text = preg_replace('/^Hi ,/m', 'Hi,', $text);
    return $text . "\n\n—\nDu bekommst diese Mail, weil du dich bei " . setting('kuenstler', 'Ozee') . " eingetragen hast.\nAbmelden: " . abmelde_link($fan);
}
