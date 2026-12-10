<?php
// Playlist-Finder: sucht passende Spotify-Playlists, bewertet sie und erkennt Kontaktwege.
//
// Stand Spotify Web API (Development Mode, seit Februar 2026):
// - /search liefert höchstens 10 Treffer pro Anfrage → wir blättern mit offset.
// - Playlist-Metadaten (Name, Beschreibung, Besitzer, Follower) gibt es weiterhin,
//   die Titelliste fremder Playlists aber nicht mehr. Ob ein Song schon drin ist,
//   lässt sich also nur über die Spotify-App prüfen.

const PL_SEITEN_PRO_BEGRIFF = 3;      // 3 × 10 = 30 Treffer pro Suchbegriff
const PL_DETAILS_MAX = 30;            // so viele Playlists bekommen pro Suche eine Follower-Abfrage

function genre_begriffe(): array {
    $s = (string)setting('genre_keywords', 'progressive house, festival edm, big room, melodic house, mainstage, edm, dance');
    return array_values(array_filter(array_map(fn($x) => mb_strtolower(trim($x)), explode(',', $s))));
}

function default_pitch_vorlage(): string {
    return "Hi {kurator},\n\n"
        . "I'm {kuenstler}, a progressive house / festival EDM producer (releases on Revealed, Interplay & Stardust). "
        . "I think my new track \"{titel}\" ({artists}, {label}) would fit really well into \"{playlist}\".\n\n"
        . "Release: {datum}\nListen: {link}\n\n"
        . "Thanks a lot for your time – and no worries if it's not a fit!\n\nCheers,\n{kuenstler}";
}

/** Liest E-Mail, Instagram und Einreich-Links aus einer Playlist-Beschreibung. */
function kontakt_aus_text(string $text): array {
    $t = html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $kontakt = [];
    if (preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $t, $m)) $kontakt[] = strtolower($m[0]);
    if (preg_match('~(?:instagram\.com/|\big[:\s]+@?|insta[:\s]+@?)([A-Za-z0-9._]{3,30})~i', $t, $m)) $kontakt[] = 'ig:@' . rtrim($m[1], '.');
    elseif (preg_match('/(?<![\w@])@([A-Za-z0-9._]{3,30})/', $t, $m) && !str_contains($kontakt[0] ?? '', $m[1])) $kontakt[] = 'ig:@' . rtrim($m[1], '.');
    if (preg_match('~(https?://)?(www\.)?(submithub\.com|groover\.co|playlistpush\.com|soundplate\.com|dailyplaylists\.com|musosoup\.com|labelradar\.com|linktr\.ee|forms\.gle|docs\.google\.com/forms)[^\s]*~i', $t, $m)) $kontakt[] = $m[0];
    $einreichen = (int)(bool)preg_match('/submit|submission|send (me )?your|einsend|demo|dm (me )?(for|your)|promo@/i', $t);
    return ['kontakt' => implode(' · ', array_unique($kontakt)), 'einreichen' => $einreichen || !empty($kontakt)];
}

/** Punkte 0–100: passt das Genre, ist die Größe realistisch, gibt es einen Kontaktweg? */
function playlist_score(array $p, array $begriffe): int {
    if (($p['owner_id'] ?? '') === 'spotify') return 0;   // Editorial → nur über Spotify for Artists
    $text = mb_strtolower(($p['name'] ?? '') . ' ' . html_entity_decode(strip_tags((string)($p['beschreibung'] ?? '')), ENT_QUOTES, 'UTF-8'));
    $s = 0;
    $treffer = 0;
    foreach ($begriffe as $b) if ($b !== '' && str_contains($text, $b)) $treffer++;
    $s += min(36, $treffer * 12);
    $f = $p['followers'];
    if ($f === null) $s += 10;
    elseif ($f < 300) $s += 3;
    elseif ($f < 2000) $s += 16;
    elseif ($f <= 50000) $s += 30;     // realistischer Bereich für Einreichungen
    elseif ($f <= 200000) $s += 20;
    else $s += 8;                      // riesige Listen nehmen selten Einsendungen an
    if (!empty($p['kontakt'])) $s += 22;
    if (!empty($p['einreichen'])) $s += 8;
    if (preg_match('/202[5-9]|new|neu|fresh|weekly|update/i', $text)) $s += 4;  // wird gepflegt
    return min(100, $s);
}

function playlist_speichern(array $it, string $begriff): int {
    $desc = (string)($it['description'] ?? '');
    $k = kontakt_aus_text($desc);
    $vorhanden = q_one('SELECT id FROM ' . t('playlists') . ' WHERE spotify_id = ?', [$it['id']]);
    $f = [
        'name' => mb_substr((string)($it['name'] ?? ''), 0, 250),
        'owner_name' => mb_substr((string)($it['owner']['display_name'] ?? ''), 0, 180),
        'owner_id' => (string)($it['owner']['id'] ?? ''),
        'beschreibung' => html_entity_decode(strip_tags($desc), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
        'url' => (string)($it['external_urls']['spotify'] ?? ''),
        'bild' => (string)($it['images'][0]['url'] ?? ''),
        'kontakt' => mb_substr($k['kontakt'], 0, 250),
        'einreichen' => (int)$k['einreichen'],
    ];
    if ($vorhanden) {
        q('UPDATE ' . t('playlists') . ' SET name=?, owner_name=?, owner_id=?, beschreibung=?, url=?, bild=?, kontakt=?, einreichen=? WHERE id=?', [...array_values($f), $vorhanden['id']]);
        return (int)$vorhanden['id'];
    }
    q('INSERT INTO ' . t('playlists') . ' (spotify_id, name, owner_name, owner_id, beschreibung, url, bild, kontakt, einreichen, suchbegriff, created) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [$it['id'], ...array_values($f), mb_substr($begriff, 0, 120), now_db()]);
    return (int)db()->lastInsertId();
}

/**
 * Sucht Playlists zu mehreren Begriffen, speichert sie und holt für die besten die Follower.
 * Gibt die bewerteten Treffer zurück (bereits gemerkte Pitches markiert).
 */
function playlist_suche(array $begriffe, ?int $releaseId = null): array {
    $begriffe = array_slice(array_values(array_unique(array_filter(array_map('trim', $begriffe)))), 0, 8);
    if (!$begriffe) throw new RuntimeException('Bitte mindestens einen Suchbegriff angeben.');
    $ids = [];
    $fehler = [];
    foreach ($begriffe as $b) {
        for ($seite = 0; $seite < PL_SEITEN_PRO_BEGRIFF; $seite++) {
            try {
                $r = spotify_get('search?type=playlist&limit=10&offset=' . ($seite * 10) . '&q=' . rawurlencode($b));
            } catch (Throwable $e) { $fehler[] = $b . ': ' . $e->getMessage(); break; }
            $roh = $r['playlists']['items'] ?? [];
            $items = array_filter($roh);   // Spotify liefert manchmal null-Einträge
            foreach ($items as $it) {
                if (empty($it['id'])) continue;
                $ids[$it['id']] = playlist_speichern($it, $b);
            }
            if (count($roh) < 10 || empty($r['playlists']['next'])) break;
        }
    }
    if (!$ids && $fehler) throw new RuntimeException('Spotify-Suche fehlgeschlagen – ' . $fehler[0]);

    // Follower nachladen (einzeln – Sammelabfragen gibt es nicht mehr), ältere Werte nach 7 Tagen erneuern
    $alleBegriffe = array_merge(genre_begriffe(), array_map('mb_strtolower', $begriffe));
    $zeilen = $ids ? q_all('SELECT * FROM ' . t('playlists') . ' WHERE id IN (' . implode(',', array_map('intval', $ids)) . ')') : [];
    usort($zeilen, fn($a, $b) => playlist_score($b, $alleBegriffe) <=> playlist_score($a, $alleBegriffe));
    $geladen = 0;
    foreach ($zeilen as &$z) {
        if ($geladen >= PL_DETAILS_MAX || $z['owner_id'] === 'spotify') continue;
        if ($z['geprueft'] && strtotime($z['geprueft']) > time() - 7 * 86400) continue;
        try {
            $d = spotify_get('playlists/' . rawurlencode($z['spotify_id']) . '?fields=followers(total)');
            $z['followers'] = isset($d['followers']['total']) ? (int)$d['followers']['total'] : null;
        } catch (Throwable $e) { $z['followers'] = null; }
        q('UPDATE ' . t('playlists') . ' SET followers = ?, geprueft = ? WHERE id = ?', [$z['followers'], now_db(), $z['id']]);
        $geladen++;
    }
    unset($z);
    return playlist_liste($zeilen, $alleBegriffe, $releaseId) + ['fehler' => $fehler];
}

function playlist_liste(array $zeilen, array $begriffe, ?int $releaseId): array {
    $gemerkt = [];
    if ($releaseId) foreach (q_all('SELECT playlist_id, status FROM ' . t('pitches') . ' WHERE release_id = ?', [$releaseId]) as $p) $gemerkt[(int)$p['playlist_id']] = $p['status'];
    foreach ($zeilen as &$z) {
        $z['followers'] = $z['followers'] === null ? null : (int)$z['followers'];
        $z['score'] = playlist_score($z, $begriffe);
        $z['editorial'] = $z['owner_id'] === 'spotify';
        $z['pitch_status'] = $gemerkt[(int)$z['id']] ?? null;
    }
    unset($z);
    usort($zeilen, fn($a, $b) => [$b['editorial'] ? -1 : 0, $b['score'], $b['followers'] ?? 0] <=> [$a['editorial'] ? -1 : 0, $a['score'], $a['followers'] ?? 0]);
    return ['rows' => $zeilen];
}

/** Füllt die Pitch-Vorlage mit Release- und Playlist-Daten. */
function pitch_text(array $release, array $playlist): string {
    $link = $release['spotify_url'] ?? '';
    $sl = q_val('SELECT slug FROM ' . t('links') . ' WHERE release_id = ? AND aktiv = 1 LIMIT 1', [$release['id']]);
    if ($sl) $link = base_url() . '/l/' . $sl;
    $kurator = trim((string)($playlist['owner_name'] ?? ''));
    $ersatz = [
        '{kurator}' => $kurator !== '' && mb_strtolower($kurator) !== 'spotify' ? $kurator : 'there',
        '{playlist}' => $playlist['name'] ?? '',
        '{titel}' => $release['titel'] ?? '',
        '{artists}' => $release['artists'] ?: setting('kuenstler', 'Ozee'),
        '{label}' => $release['label'] ?: 'independent',
        '{datum}' => !empty($release['datum']) ? date('d.m.Y', strtotime($release['datum'])) : 'out now',
        '{link}' => $link ?: '[Link]',
        '{kuenstler}' => setting('kuenstler', 'Ozee'),
    ];
    return strtr((string)setting('pitch_vorlage', default_pitch_vorlage()) ?: default_pitch_vorlage(), $ersatz);
}
