<?php
// Wochenbericht & Posting-Serie

/** Montag der Woche, in der $datum liegt. */
function wochen_montag(string $datum): string {
    $ts = strtotime($datum);
    return date('Y-m-d', strtotime('-' . (((int)date('N', $ts)) - 1) . ' days', $ts));
}

/** Posting-Serie: Wie viele Wochen in Folge wurde das Wochenziel erreicht? */
function posting_serie(): array {
    $ziel = max(1, (int)setting('posts_pro_woche', 3));
    $diese = wochen_montag(date('Y-m-d'));
    $von = date('Y-m-d', strtotime($diese . ' -52 weeks'));
    $pro = [];
    foreach (q_all('SELECT datum FROM ' . t('posts') . " WHERE status = 'online' AND datum >= ?", [$von]) as $r) {
        $m = wochen_montag($r['datum']);
        $pro[$m] = ($pro[$m] ?? 0) + 1;
    }
    // Aktuelle Woche zählt mit, sobald das Ziel erreicht ist – sonst bricht die Serie nicht, sie läuft noch
    $serie = 0;
    $w = date('Y-m-d', strtotime($diese . ' -1 week'));
    while (($pro[$w] ?? 0) >= $ziel) { $serie++; $w = date('Y-m-d', strtotime($w . ' -1 week')); }
    if (($pro[$diese] ?? 0) >= $ziel) $serie++;
    $rekord = 0; $lauf = 0;
    for ($i = 52; $i >= 0; $i--) {
        $m = date('Y-m-d', strtotime($diese . " -$i weeks"));
        if (($pro[$m] ?? 0) >= $ziel) { $lauf++; $rekord = max($rekord, $lauf); } elseif ($i > 0) $lauf = 0;
    }
    $wochen = [];
    for ($i = 11; $i >= 0; $i--) { $m = date('Y-m-d', strtotime($diese . " -$i weeks")); $wochen[] = ['montag' => $m, 'posts' => $pro[$m] ?? 0]; }
    return ['ziel' => $ziel, 'diese_woche' => $pro[$diese] ?? 0, 'serie' => $serie, 'rekord' => $rekord, 'wochen' => $wochen,
        'resttage' => 7 - (int)date('N')];
}

/** Wert einer Kennzahl am Ende eines Tages (letzter Eintrag bis dahin). */
function kennzahl_bis(string $p, string $k, string $datum) {
    return q_val('SELECT wert FROM ' . t('metrics') . ' WHERE plattform = ? AND kennzahl = ? AND datum <= ? ORDER BY datum DESC LIMIT 1', [$p, $k, $datum]);
}

/** Alles Wichtige einer Woche (Montag–Sonntag). */
function wochenbericht(string $montag, array $kennzahlen): array {
    $montag = wochen_montag($montag);
    $sonntag = date('Y-m-d', strtotime($montag . ' +6 days'));
    $vorher = date('Y-m-d', strtotime($montag . ' -1 day'));
    $T = fn($n) => t($n);
    $zahlen = [];
    foreach ($kennzahlen as [$p, $k, $pl, $label]) {
        $ende = kennzahl_bis($p, $k, $sonntag);
        if ($ende === null) continue;
        $start = kennzahl_bis($p, $k, $vorher);
        $zahlen[] = ['plattform' => $p, 'kennzahl' => $k, 'pl' => $pl, 'label' => $label, 'wert' => (int)$ende, 'diff' => $start === null ? null : (int)$ende - (int)$start];
    }
    $posts = q_all("SELECT id, titel, plattform, vorlage, format, datum, views, likes, kommentare, shares, saves, url FROM {$T('posts')} WHERE status = 'online' AND datum BETWEEN ? AND ? ORDER BY COALESCE(views, 0) DESC", [$montag, $sonntag]);
    $naechsteWoche = date('Y-m-d', strtotime($sonntag . ' +1 day'));
    $geplant = (int)q_val("SELECT COUNT(*) FROM {$T('posts')} WHERE status <> 'online' AND datum BETWEEN ? AND ?", [$naechsteWoche, date('Y-m-d', strtotime($naechsteWoche . ' +6 days'))]);
    $links = q_one("SELECT COALESCE(SUM(CASE WHEN ziel = '_view' THEN anzahl ELSE 0 END), 0) AS aufrufe, COALESCE(SUM(CASE WHEN ziel <> '_view' THEN anzahl ELSE 0 END), 0) AS klicks FROM {$T('clicks')} WHERE datum BETWEEN ? AND ?", [$montag, $sonntag]);
    $topLink = q_one("SELECT l.titel, l.slug, SUM(c.anzahl) AS klicks FROM {$T('clicks')} c JOIN {$T('links')} l ON l.id = c.link_id WHERE c.ziel <> '_view' AND c.datum BETWEEN ? AND ? GROUP BY l.id, l.titel, l.slug ORDER BY klicks DESC LIMIT 1", [$montag, $sonntag]);
    $quellen = q_all("SELECT quelle, SUM(aufrufe) AS aufrufe, SUM(klicks) AS klicks FROM {$T('quellen')} WHERE datum BETWEEN ? AND ? GROUP BY quelle ORDER BY aufrufe DESC LIMIT 6", [$montag, $sonntag]);
    $fans = (int)q_val("SELECT COUNT(*) FROM {$T('fans')} WHERE created BETWEEN ? AND ?", [$montag . ' 00:00:00', $sonntag . ' 23:59:59']);
    $ideen = (int)q_val("SELECT COUNT(*) FROM {$T('ideas')} WHERE created BETWEEN ? AND ?", [$montag . ' 00:00:00', $sonntag . ' 23:59:59']);
    $einnahmen = (float)q_val("SELECT COALESCE(SUM(betrag), 0) FROM {$T('revenue')} WHERE datum BETWEEN ? AND ?", [$montag, $sonntag]);
    $pitches = (int)q_val("SELECT COUNT(*) FROM {$T('pitches')} WHERE datum BETWEEN ? AND ?", [$montag, $sonntag]);
    $supports = q_all("SELECT s.dj, s.wo, r.titel FROM {$T('supports')} s LEFT JOIN {$T('releases')} r ON r.id = s.release_id WHERE s.datum BETWEEN ? AND ?", [$montag, $sonntag]);
    // Ausblick: was steht an?
    $heute = date('Y-m-d');
    $rel = q_one("SELECT id, titel, datum FROM {$T('releases')} WHERE datum >= ? AND art = 'eigen' AND status <> 'verworfen' ORDER BY datum LIMIT 1", [$heute]);
    $ueberfaellig = 0;
    foreach (q_all("SELECT tk.offset_tage, r.datum FROM {$T('tasks')} tk JOIN {$T('releases')} r ON r.id = tk.release_id WHERE tk.erledigt = 0 AND r.datum IS NOT NULL") as $tk) {
        if (date('Y-m-d', strtotime($tk['datum'] . ' ' . ($tk['offset_tage'] >= 0 ? '+' : '') . $tk['offset_tage'] . ' days')) < $heute) $ueberfaellig++;
    }
    $followups = (int)q_val("SELECT COUNT(*) FROM {$T('pitches')} WHERE status = 'angefragt' AND followup IS NOT NULL AND followup <= ?", [$heute])
               + (int)q_val("SELECT COUNT(*) FROM {$T('contacts')} WHERE followup IS NOT NULL AND followup <= ?", [$heute]);
    $serie = posting_serie();
    $fokus = [];
    if ($rel) {
        $tage = (int)round((strtotime($rel['datum']) - strtotime($heute)) / 86400);
        $fokus[] = $tage <= 0 ? "Release-Tag von „{$rel['titel']}“ – überall posten, Smart Link teilen." : "Noch $tage Tage bis „{$rel['titel']}“." . ($tage <= 28 ? ' Teaser drehen, Playlists pitchen.' : '');
    }
    if ($ueberfaellig) $fokus[] = "$ueberfaellig Release-Aufgabe" . ($ueberfaellig > 1 ? 'n sind' : ' ist') . ' überfällig.';
    if ($followups) $fokus[] = "$followups Follow-up" . ($followups > 1 ? 's' : '') . ' fällig (Kuratoren / Kontakte).';
    if ($geplant < $serie['ziel']) $fokus[] = 'Für nächste Woche sind erst ' . $geplant . ' von ' . $serie['ziel'] . ' Posts geplant – „Woche füllen“ hilft.';
    $bester = $posts && (int)$posts[0]['views'] > 0 ? $posts[0] : null;
    if ($bester) $fokus[] = 'Stärkster Post: „' . $bester['titel'] . '“ – das Format nochmal einplanen.';
    return [
        'von' => $montag, 'bis' => $sonntag, 'kw' => (int)date('W', strtotime($montag)), 'jahr' => (int)date('o', strtotime($montag)),
        'zahlen' => $zahlen, 'posts' => $posts, 'posts_views' => array_sum(array_map(fn($p) => (int)$p['views'], $posts)), 'geplant_naechste' => $geplant,
        'links' => ['aufrufe' => (int)$links['aufrufe'], 'klicks' => (int)$links['klicks'], 'top' => $topLink], 'quellen' => $quellen,
        'fans' => $fans, 'ideen' => $ideen, 'einnahmen' => $einnahmen, 'pitches' => $pitches, 'supports' => $supports,
        'serie' => $serie, 'fokus' => $fokus,
    ];
}

/** Klartext-Fassung für die Montags-Mail. */
function bericht_text(array $b): string {
    $de = fn($n) => number_format((float)$n, 0, ',', '.');
    $d = fn($s) => date('d.m.', strtotime($s));
    $z = [];
    $z[] = 'Wochenbericht KW ' . $b['kw'] . ' (' . $d($b['von']) . '–' . $d($b['bis']) . ')';
    $z[] = str_repeat('=', 40);
    $z[] = '';
    $z[] = 'POSTS: ' . count($b['posts']) . ' online' . ($b['posts_views'] ? ' · ' . $de($b['posts_views']) . ' Views' : '');
    foreach (array_slice($b['posts'], 0, 3) as $p) $z[] = '  • ' . $p['titel'] . ($p['views'] ? ' – ' . $de($p['views']) . ' Views' : '');
    $s = $b['serie'];
    $z[] = 'Serie: ' . $s['serie'] . ' Woche(n) in Folge mit mind. ' . $s['ziel'] . ' Posts (Rekord ' . $s['rekord'] . ')';
    $z[] = '';
    if ($b['zahlen']) {
        $z[] = 'ZAHLEN';
        foreach ($b['zahlen'] as $k) $z[] = '  ' . $k['pl'] . ' ' . $k['label'] . ': ' . $de($k['wert']) . ($k['diff'] !== null ? ' (' . ($k['diff'] >= 0 ? '+' : '') . $de($k['diff']) . ')' : '');
        $z[] = '';
    }
    $z[] = 'SMART LINKS: ' . $de($b['links']['aufrufe']) . ' Aufrufe, ' . $de($b['links']['klicks']) . ' Klicks' . ($b['links']['top'] ? ' – Top: ' . $b['links']['top']['titel'] : '');
    if ($b['quellen']) $z[] = '  Quellen: ' . implode(', ', array_map(fn($q) => (LINK_QUELLEN_NAMEN[$q['quelle']] ?? $q['quelle']) . ' ' . $q['aufrufe'], $b['quellen']));
    $z[] = 'Neue Fans: ' . $b['fans'] . ' · Neue Ideen: ' . $b['ideen'] . ' · Pitches: ' . $b['pitches'] . ($b['einnahmen'] ? ' · Einnahmen: ' . number_format($b['einnahmen'], 2, ',', '.') . ' €' : '');
    foreach ($b['supports'] as $sp) $z[] = '  🎧 ' . $sp['dj'] . ' spielte ' . ($sp['titel'] ?: 'deinen Track') . ($sp['wo'] ? ' (' . $sp['wo'] . ')' : '');
    if ($b['fokus']) { $z[] = ''; $z[] = 'FOKUS DIESE WOCHE'; foreach ($b['fokus'] as $f) $z[] = '  → ' . $f; }
    $z[] = '';
    $z[] = 'Cockpit: ' . base_url() . '/#/bericht';
    return implode("\n", $z);
}

const LINK_QUELLEN_NAMEN = [
    'tt' => 'TikTok-Bio', 'ttv' => 'TikTok-Video', 'ig' => 'Instagram-Bio', 'story' => 'Instagram-Story', 'yt' => 'YouTube',
    'sc' => 'SoundCloud', 'nl' => 'Newsletter', 'qr' => 'QR-Code', 'wa' => 'WhatsApp', 'web' => 'Website', 'bio' => 'Link-in-Bio-Seite',
    'google' => 'Google', 'fb' => 'Facebook', 'x' => 'X / Twitter', 'spotify' => 'Spotify', 'direkt' => 'Direkt / unbekannt',
];

/** Montags-Mail – wird vom Cron-Job aufgerufen, schickt höchstens einmal pro Woche. */
function bericht_mail_faellig(array $kennzahlen): ?string {
    $an = trim((string)setting('bericht_mail'));
    if (!filter_var($an, FILTER_VALIDATE_EMAIL)) return null;
    if ((int)date('N') !== 1) return null;
    $kw = date('o-W');
    if (meta_get('bericht_gesendet') === $kw) return null;
    $b = wochenbericht(date('Y-m-d', strtotime('-7 days')), $kennzahlen);
    require_once __DIR__ . '/mail.php';
    $ok = mail_senden($an, setting('kuenstler', 'Ozee') . ' · Wochenbericht KW ' . $b['kw'], bericht_text($b));
    if ($ok) meta_set('bericht_gesendet', $kw);
    return $ok ? $an : null;
}
