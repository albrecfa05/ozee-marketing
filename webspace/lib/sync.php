<?php
// Abgleich mit Spotify (Katalog/Releases) und YouTube (Abos, Aufrufe)
//
// Hinweis Spotify: Seit Februar 2026 liefert die Web API für Apps im „Development Mode“
// keine Follower- und Popularitätszahlen und keine Top-Tracks mehr. Was weiter geht:
// Künstlerprofil (Name, Bild) und die komplette Diskografie. Follower & monatliche Hörer
// trägt man deshalb aus Spotify for Artists unter „Zahlen“ ein.

function spotify_token(): string {
    $id = trim(setting('spotify_client_id'));
    $secret = trim(setting('spotify_client_secret'));
    if ($id === '' || $secret === '') throw new RuntimeException('Spotify-Zugangsdaten fehlen (Einstellungen).');
    $cache = json_decode((string)meta_get('spotify_token', '{}'), true) ?: [];
    if (!empty($cache['token']) && ($cache['bis'] ?? 0) > time() + 60 && ($cache['id'] ?? '') === $id) return $cache['token'];
    $r = http_json('https://accounts.spotify.com/api/token', [
        'Authorization: Basic ' . base64_encode("$id:$secret"),
        'Content-Type: application/x-www-form-urlencoded',
    ], 'grant_type=client_credentials');
    if (empty($r['access_token'])) throw new RuntimeException('Spotify hat kein Token geliefert.');
    meta_set('spotify_token', json_encode(['token' => $r['access_token'], 'bis' => time() + (int)($r['expires_in'] ?? 3600), 'id' => $id]));
    return $r['access_token'];
}

function spotify_artist_id(): string {
    $v = trim(setting('spotify_artist'));
    // akzeptiert ID, spotify:artist:ID oder https://open.spotify.com/(intl-de/)artist/ID?si=…
    if (preg_match('~artist[/:]([A-Za-z0-9]{22})~', $v, $m)) return $m[1];
    if (preg_match('~^[A-Za-z0-9]{22}$~', $v)) return $v;
    throw new RuntimeException('Spotify-Künstler-Link fehlt oder ist ungültig (Einstellungen).');
}

function spotify_get(string $path): array {
    $url = str_starts_with($path, 'http') ? $path : 'https://api.spotify.com/v1/' . ltrim($path, '/');
    return http_json($url, ['Authorization: Bearer ' . spotify_token()]);
}

/** Holt Künstlerprofil + Diskografie und legt fehlende Releases an. */
function spotify_sync(): array {
    $aid = spotify_artist_id();
    $artist = spotify_get("artists/$aid");
    meta_set('spotify_artist_cache', json_encode([
        'name' => $artist['name'] ?? '',
        'bild' => $artist['images'][0]['url'] ?? '',
        'url' => $artist['external_urls']['spotify'] ?? '',
        // nur falls Spotify sie (Extended Quota) noch liefert:
        'followers' => $artist['followers']['total'] ?? null,
        'popularity' => $artist['popularity'] ?? null,
        'stand' => now_db(),
    ]));
    if (isset($artist['followers']['total']) && $artist['followers']['total'] > 0) {
        metric_store('spotify', 'follower', (int)$artist['followers']['total'], date('Y-m-d'), 'auto');
    }

    $neu = 0; $gesamt = 0;
    $next = "artists/$aid/albums?include_groups=album,single,appears_on,compilation&limit=10";
    $seiten = 0;
    while ($next && $seiten++ < 40) {
        $page = spotify_get($next);
        foreach ($page['items'] ?? [] as $al) {
            if (empty($al['id'])) continue;
            $gesamt++;
            $artists = implode(', ', array_map(fn($a) => $a['name'], $al['artists'] ?? []));
            $datum = $al['release_date'] ?? null;
            if ($datum && strlen($datum) === 4) $datum .= '-01-01';
            if ($datum && strlen($datum) === 7) $datum .= '-01';
            $vorhanden = q_one('SELECT id FROM ' . t('releases') . ' WHERE spotify_id = ?', [$al['id']]);
            $felder = [
                'titel' => $al['name'],
                'artists' => $artists,
                'typ' => ($al['album_group'] ?? '') === 'appears_on' ? 'feature/remix' : ($al['album_type'] ?? 'single'),
                'art' => in_array($al['album_group'] ?? '', ['appears_on', 'compilation'], true) || ($al['album_type'] ?? '') === 'compilation' ? 'erscheint_in' : 'eigen',
                'datum' => $datum,
                'cover_url' => $al['images'][0]['url'] ?? null,
                'spotify_url' => $al['external_urls']['spotify'] ?? null,
            ];
            if ($vorhanden) {
                q('UPDATE ' . t('releases') . ' SET titel=?, artists=?, typ=?, art=?, datum=?, cover_url=?, spotify_url=? WHERE id=?',
                    [...array_values($felder), $vorhanden['id']]);
            } else {
                // Gibt es schon einen geplanten Release mit gleichem Titel? Dann verknüpfen statt doppelt anlegen.
                $geplant = q_one('SELECT id FROM ' . t('releases') . ' WHERE spotify_id IS NULL AND LOWER(titel) = LOWER(?)', [$al['name']]);
                if ($geplant) {
                    q('UPDATE ' . t('releases') . ' SET spotify_id=?, titel=?, artists=?, typ=?, art=?, datum=?, cover_url=?, spotify_url=? WHERE id=?',
                        [$al['id'], ...array_values($felder), $geplant['id']]);
                } else {
                    q('INSERT INTO ' . t('releases') . " (spotify_id, titel, artists, typ, art, datum, cover_url, spotify_url, status, created) VALUES (?,?,?,?,?,?,?,?,?,?)",
                        [$al['id'], ...array_values($felder), ($datum && $datum <= date('Y-m-d')) ? 'veröffentlicht' : 'label', now_db()]);
                    $neu++;
                }
            }
        }
        $next = $page['next'] ?? null;
    }
    // Was laut Spotify schon erschienen ist, gilt als veröffentlicht
    q('UPDATE ' . t('releases') . " SET status = 'veröffentlicht' WHERE spotify_id IS NOT NULL AND datum <= ? AND status IN ('geplant','produktion','label')", [date('Y-m-d')]);
    meta_set('spotify_last_sync', now_db());
    return ['gesamt' => $gesamt, 'neu' => $neu, 'name' => $artist['name'] ?? ''];
}

function youtube_sync(): array {
    $key = trim(setting('youtube_key'));
    $kanal = trim(setting('youtube_channel'));
    if ($key === '' || $kanal === '') throw new RuntimeException('YouTube-API-Schlüssel oder Kanal fehlt (Einstellungen).');
    $param = preg_match('~^UC[A-Za-z0-9_-]{22}$~', $kanal) ? 'id=' . $kanal : 'forHandle=' . urlencode(ltrim(preg_replace('~^.*youtube\.com/~', '', $kanal), '@/'));
    $r = http_json("https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&$param&key=" . urlencode($key));
    $it = $r['items'][0] ?? null;
    if (!$it) throw new RuntimeException('YouTube-Kanal nicht gefunden.');
    $s = $it['statistics'];
    $heute = date('Y-m-d');
    if (empty($s['hiddenSubscriberCount'])) metric_store('youtube', 'abonnenten', (int)$s['subscriberCount'], $heute, 'auto');
    metric_store('youtube', 'aufrufe', (int)$s['viewCount'], $heute, 'auto');
    metric_store('youtube', 'videos', (int)$s['videoCount'], $heute, 'auto');
    meta_set('youtube_last_sync', now_db());
    return ['kanal' => $it['snippet']['title'] ?? '', 'abonnenten' => (int)($s['subscriberCount'] ?? 0)];
}

function metric_store(string $plattform, string $kennzahl, int $wert, string $datum, string $quelle = 'manuell'): void {
    db_upsert('metrics', ['plattform' => $plattform, 'kennzahl' => $kennzahl, 'datum' => $datum, 'wert' => $wert, 'quelle' => $quelle],
        ['plattform', 'kennzahl', 'datum'], ['wert' => 'neu', 'quelle' => 'neu']);
}

/** Alles abgleichen, was eingerichtet ist. Fehler werden gesammelt statt abzubrechen. */
function sync_all(): array {
    $out = [];
    if (setting('spotify_client_id') && setting('spotify_artist')) {
        try { $out['spotify'] = spotify_sync(); } catch (Throwable $e) { $out['spotify'] = ['fehler' => $e->getMessage()]; }
    }
    if (setting('youtube_key') && setting('youtube_channel')) {
        try { $out['youtube'] = youtube_sync(); } catch (Throwable $e) { $out['youtube'] = ['fehler' => $e->getMessage()]; }
    }
    if (function_exists('instagram_sync') && meta_get('ig_token')) {
        try { $out['instagram'] = instagram_sync(); } catch (Throwable $e) { $out['instagram'] = ['fehler' => $e->getMessage()]; }
    }
    if (function_exists('tiktok_sync') && meta_get('tt_token')) {
        try { $out['tiktok'] = tiktok_sync(); } catch (Throwable $e) { $out['tiktok'] = ['fehler' => $e->getMessage()]; }
    }
    if (function_exists('soundcloud_sync') && setting('sc_client_id') && setting('sc_profil')) {
        try { $out['soundcloud'] = soundcloud_sync(); } catch (Throwable $e) { $out['soundcloud'] = ['fehler' => $e->getMessage()]; }
    }
    meta_set('last_sync', now_db());
    meta_set('last_sync_result', json_encode($out));
    return $out;
}
