<?php
// Instagram & TikTok: Follower, Posts und deren Zahlen automatisch abholen.
//
// Instagram: „Instagram API with Instagram Login“ (Profi-Konto = Creator oder Business nötig).
//   Token entweder per „Mit Instagram verbinden“ (App-ID/Secret nötig) oder direkt im Meta-Dashboard
//   erzeugen und einfügen. Langzeit-Token gilt 60 Tage und wird hier automatisch verlängert.
// TikTok: Display API (Login Kit). Im Sandbox-Modus reicht es, das eigene Konto als Test-Nutzer
//   einzutragen – keine App-Prüfung nötig. Zugriffstoken 24 h, Refresh-Token 365 Tage.

function oauth_redirect_uri(): string { return base_url() . '/oauth.php'; }

// ---------------- Instagram ----------------
function ig_token(): ?array { return json_decode((string)meta_get('ig_token', 'null'), true) ?: null; }
function ig_token_set(string $token, int $gueltigSek = 5184000, string $user = ''): void {
    $alt = ig_token() ?: [];
    meta_set('ig_token', json_encode(['token' => $token, 'bis' => time() + $gueltigSek, 'erneuert' => time(), 'user' => $user ?: ($alt['user'] ?? '')]));
}

function ig_get(string $pfad, array $p = []): array {
    $t = ig_token();
    if (!$t) throw new RuntimeException('Instagram ist nicht verbunden.');
    $p['access_token'] = $t['token'];
    return http_json('https://graph.instagram.com/' . ltrim($pfad, '/') . '?' . http_build_query($p));
}

/** Verlängert das Langzeit-Token, sobald es älter als 7 Tage ist (gilt dann wieder 60 Tage). */
function ig_refresh(): void {
    $t = ig_token();
    if (!$t || ($t['erneuert'] ?? 0) > time() - 7 * 86400) return;
    try {
        $r = http_json('https://graph.instagram.com/refresh_access_token?' . http_build_query(['grant_type' => 'ig_refresh_token', 'access_token' => $t['token']]));
        if (!empty($r['access_token'])) ig_token_set($r['access_token'], (int)($r['expires_in'] ?? 5184000));
    } catch (Throwable $e) {
        if (($t['bis'] ?? 0) < time()) throw new RuntimeException('Instagram-Token abgelaufen – bitte neu verbinden.');
    }
}

function ig_oauth_url(string $state): string {
    return 'https://www.instagram.com/oauth/authorize?' . http_build_query([
        'enable_fb_login' => 0, 'force_authentication' => 1, 'client_id' => trim(setting('ig_app_id')),
        'redirect_uri' => oauth_redirect_uri(), 'response_type' => 'code',
        'scope' => 'instagram_business_basic,instagram_business_manage_insights', 'state' => $state,
    ]);
}

function ig_oauth_callback(string $code): string {
    $kurz = http_json('https://api.instagram.com/oauth/access_token', ['Content-Type: application/x-www-form-urlencoded'], http_build_query([
        'client_id' => trim(setting('ig_app_id')), 'client_secret' => trim(setting('ig_app_secret')),
        'grant_type' => 'authorization_code', 'redirect_uri' => oauth_redirect_uri(), 'code' => preg_replace('/#_$/', '', $code),
    ]));
    if (empty($kurz['access_token'])) throw new RuntimeException('Instagram hat kein Token geliefert.');
    $lang = http_json('https://graph.instagram.com/access_token?' . http_build_query([
        'grant_type' => 'ig_exchange_token', 'client_secret' => trim(setting('ig_app_secret')), 'access_token' => $kurz['access_token'],
    ]));
    ig_token_set($lang['access_token'] ?? $kurz['access_token'], (int)($lang['expires_in'] ?? 3600));
    $me = ig_get('me', ['fields' => 'username']);
    ig_token_set(ig_token()['token'], (int)(ig_token()['bis'] - time()), (string)($me['username'] ?? ''));
    return (string)($me['username'] ?? '');
}

function instagram_sync(): array {
    ig_refresh();
    $me = ig_get('me', ['fields' => 'user_id,username,followers_count,media_count,profile_picture_url']);
    $heute = date('Y-m-d');
    if (isset($me['followers_count'])) metric_store('instagram', 'follower', (int)$me['followers_count'], $heute, 'auto');
    $t = ig_token(); $t['user'] = $me['username'] ?? ($t['user'] ?? ''); $t['bild'] = $me['profile_picture_url'] ?? '';
    meta_set('ig_token', json_encode($t));

    $media = ig_get('me/media', ['fields' => 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url', 'limit' => 25]);
    $n = 0;
    foreach ($media['data'] ?? [] as $m) {
        $zeit = date('Y-m-d H:i:s', strtotime($m['timestamp'] ?? 'now'));
        $row = ['plattform' => 'instagram', 'extern_id' => (string)$m['id'], 'permalink' => $m['permalink'] ?? null,
            'text' => mb_substr((string)($m['caption'] ?? ''), 0, 2000), 'typ' => ($m['media_product_type'] ?? '') === 'REELS' ? 'reel' : strtolower((string)($m['media_type'] ?? '')),
            'zeit' => $zeit, 'bild' => $m['thumbnail_url'] ?? ($m['media_url'] ?? null),
            'likes' => isset($m['like_count']) ? (int)$m['like_count'] : null, 'kommentare' => isset($m['comments_count']) ? (int)$m['comments_count'] : null];
        // Insights nur für Posts der letzten 90 Tage (Alben haben keine)
        if (strtotime($zeit) > time() - 90 * 86400 && ($m['media_type'] ?? '') !== 'CAROUSEL_ALBUM') {
            try {
                $ins = ig_get($m['id'] . '/insights', ['metric' => 'views,reach,saved,shares']);
                foreach ($ins['data'] ?? [] as $d) {
                    $wert = (int)($d['values'][0]['value'] ?? ($d['total_value']['value'] ?? 0));
                    $map = ['views' => 'views', 'reach' => 'reach', 'saved' => 'saves', 'shares' => 'shares'];
                    if (isset($map[$d['name']])) $row[$map[$d['name']]] = $wert;
                }
            } catch (Throwable $e) { /* manche Medientypen liefern keine Insights */ }
        }
        social_speichern($row);
        $n++;
    }
    meta_set('ig_last_sync', now_db());
    return ['konto' => '@' . ($me['username'] ?? ''), 'follower' => (int)($me['followers_count'] ?? 0), 'posts' => $n];
}

// ---------------- TikTok ----------------
function tt_token(): ?array { return json_decode((string)meta_get('tt_token', 'null'), true) ?: null; }
function tt_token_speichern(array $r): void {
    $alt = tt_token() ?: [];
    meta_set('tt_token', json_encode([
        'access' => $r['access_token'], 'access_bis' => time() + (int)($r['expires_in'] ?? 86400),
        'refresh' => $r['refresh_token'] ?? ($alt['refresh'] ?? ''), 'refresh_bis' => time() + (int)($r['refresh_expires_in'] ?? 31536000),
        'open_id' => $r['open_id'] ?? ($alt['open_id'] ?? ''), 'user' => $alt['user'] ?? '', 'bild' => $alt['bild'] ?? '',
    ]));
}
function tt_oauth_url(string $state): string {
    return 'https://www.tiktok.com/v2/auth/authorize/?' . http_build_query([
        'client_key' => trim(setting('tt_client_key')), 'scope' => 'user.info.basic,user.info.stats,video.list',
        'response_type' => 'code', 'redirect_uri' => oauth_redirect_uri(), 'state' => $state,
    ]);
}
function tt_token_anfrage(array $p): array {
    $r = http_json('https://open.tiktokapis.com/v2/oauth/token/', ['Content-Type: application/x-www-form-urlencoded'], http_build_query($p + [
        'client_key' => trim(setting('tt_client_key')), 'client_secret' => trim(setting('tt_client_secret')),
    ]));
    if (empty($r['access_token'])) throw new RuntimeException('TikTok: ' . ($r['error_description'] ?? $r['error'] ?? 'kein Token erhalten'));
    tt_token_speichern($r);
    return $r;
}
function tt_oauth_callback(string $code): string {
    tt_token_anfrage(['code' => $code, 'grant_type' => 'authorization_code', 'redirect_uri' => oauth_redirect_uri()]);
    $u = tiktok_user();
    return (string)($u['display_name'] ?? '');
}
function tt_access(): string {
    $t = tt_token();
    if (!$t) throw new RuntimeException('TikTok ist nicht verbunden.');
    if (($t['access_bis'] ?? 0) < time() + 300) {
        if (($t['refresh_bis'] ?? 0) < time()) throw new RuntimeException('TikTok-Verbindung abgelaufen – bitte neu verbinden.');
        tt_token_anfrage(['grant_type' => 'refresh_token', 'refresh_token' => $t['refresh']]);
        $t = tt_token();
    }
    return $t['access'];
}
function tt_call(string $pfad, ?array $body = null): array {
    $h = ['Authorization: Bearer ' . tt_access()];
    if ($body !== null) $h[] = 'Content-Type: application/json';
    $r = http_json('https://open.tiktokapis.com/v2/' . $pfad, $h, $body !== null ? json_encode($body) : null);
    $code = $r['error']['code'] ?? 'ok';
    if ($code !== 'ok') throw new RuntimeException('TikTok: ' . ($r['error']['message'] ?? $code));
    return $r['data'] ?? [];
}
function tiktok_user(): array {
    $d = tt_call('user/info/?fields=open_id,display_name,avatar_url,follower_count,likes_count,video_count');
    $u = $d['user'] ?? [];
    $t = tt_token(); $t['user'] = $u['display_name'] ?? ''; $t['bild'] = $u['avatar_url'] ?? '';
    meta_set('tt_token', json_encode($t));
    return $u;
}

function tiktok_sync(): array {
    $u = tiktok_user();
    $heute = date('Y-m-d');
    if (isset($u['follower_count'])) metric_store('tiktok', 'follower', (int)$u['follower_count'], $heute, 'auto');
    if (isset($u['likes_count'])) metric_store('tiktok', 'likes', (int)$u['likes_count'], $heute, 'auto');
    $n = 0; $cursor = null;
    for ($seite = 0; $seite < 3; $seite++) {
        $body = ['max_count' => 20] + ($cursor ? ['cursor' => $cursor] : []);
        $d = tt_call('video/list/?fields=id,title,video_description,create_time,share_url,cover_image_url,view_count,like_count,comment_count,share_count', $body);
        foreach ($d['videos'] ?? [] as $vd) {
            social_speichern(['plattform' => 'tiktok', 'extern_id' => (string)$vd['id'], 'permalink' => $vd['share_url'] ?? null,
                'text' => mb_substr((string)($vd['video_description'] ?? $vd['title'] ?? ''), 0, 2000), 'typ' => 'video',
                'zeit' => date('Y-m-d H:i:s', (int)($vd['create_time'] ?? time())), 'bild' => $vd['cover_image_url'] ?? null,
                'views' => $vd['view_count'] ?? null, 'likes' => $vd['like_count'] ?? null, 'kommentare' => $vd['comment_count'] ?? null, 'shares' => $vd['share_count'] ?? null]);
            $n++;
        }
        if (empty($d['has_more'])) break;
        $cursor = $d['cursor'] ?? null;
        usleep(400000);
    }
    meta_set('tt_last_sync', now_db());
    return ['konto' => $u['display_name'] ?? '', 'follower' => (int)($u['follower_count'] ?? 0), 'posts' => $n];
}

// ---------------- gemeinsam ----------------
function social_speichern(array $row): void {
    $row += ['views' => null, 'reach' => null, 'likes' => null, 'kommentare' => null, 'shares' => null, 'saves' => null];
    $row['aktualisiert'] = now_db();
    $upd = [];
    foreach (['permalink', 'text', 'typ', 'zeit', 'bild', 'views', 'reach', 'likes', 'kommentare', 'shares', 'saves', 'aktualisiert'] as $k) $upd[$k] = 'neu';
    db_upsert('social', $row, ['plattform', 'extern_id'], $upd);
    // Zahlen automatisch in den passenden Post im Content-Plan übernehmen (Verknüpfung über den Link)
    $s = q_one('SELECT * FROM ' . t('social') . ' WHERE plattform = ? AND extern_id = ?', [$row['plattform'], $row['extern_id']]);
    if (!$s) return;
    $post = q_one('SELECT id FROM ' . t('posts') . ' WHERE social_id = ?', [$s['id']]);
    if (!$post && $s['permalink']) {
        foreach (q_all('SELECT id, url FROM ' . t('posts') . " WHERE url IS NOT NULL AND url <> '' AND social_id IS NULL") as $p) {
            if (str_contains($p['url'], $s['extern_id']) || rtrim($p['url'], '/') === rtrim($s['permalink'], '/') || (preg_match('~/(?:reel|p|video)/([A-Za-z0-9_-]+)~', $p['url'], $a) && str_contains($s['permalink'], $a[1]))) { $post = $p; break; }
        }
    }
    if ($post) {
        q('UPDATE ' . t('posts') . " SET social_id = ?, views = COALESCE(?, views), likes = COALESCE(?, likes), kommentare = COALESCE(?, kommentare), shares = COALESCE(?, shares), saves = COALESCE(?, saves), status = 'online' WHERE id = ?",
            [$s['id'], $s['views'], $s['likes'], $s['kommentare'], $s['shares'], $s['saves'], $post['id']]);
    }
}

/** Beste Wochentage und Uhrzeiten aus den eigenen Posts (Durchschnitts-Views). */
function beste_zeiten(): array {
    $rows = q_all('SELECT zeit, views, plattform FROM ' . t('social') . ' WHERE views IS NOT NULL AND zeit >= ?', [date('Y-m-d', strtotime('-365 days'))]);
    $tage = array_fill(0, 7, ['n' => 0, 'sum' => 0]); $std = [];
    foreach ($rows as $r) {
        $ts = strtotime($r['zeit']); // gespeichert in deutscher Zeit
        $w = ((int)date('N', $ts)) - 1; $h = (int)date('G', $ts);
        $tage[$w]['n']++; $tage[$w]['sum'] += (int)$r['views'];
        $slot = intdiv($h, 3) * 3;
        $std[$slot] ??= ['n' => 0, 'sum' => 0]; $std[$slot]['n']++; $std[$slot]['sum'] += (int)$r['views'];
    }
    $namen = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
    $wt = []; foreach ($tage as $i => $x) $wt[] = ['tag' => $namen[$i], 'nr' => $i + 1, 'posts' => $x['n'], 'avg' => $x['n'] ? (int)round($x['sum'] / $x['n']) : null];
    ksort($std);
    $st = []; foreach ($std as $s => $x) $st[] = ['von' => $s, 'bis' => $s + 3, 'posts' => $x['n'], 'avg' => (int)round($x['sum'] / $x['n'])];
    $mitDaten = array_filter($wt, fn($x) => $x['posts'] >= 2);
    usort($mitDaten, fn($a, $b) => $b['avg'] <=> $a['avg']);
    $stSort = array_filter($st, fn($x) => $x['posts'] >= 2); usort($stSort, fn($a, $b) => $b['avg'] <=> $a['avg']);
    return ['wochentage' => $wt, 'stunden' => $st, 'posts' => count($rows),
        'beste_tage' => count($mitDaten) >= 3 ? array_slice(array_column($mitDaten, 'nr'), 0, 4) : null,
        'beste_zeit' => $stSort ? sprintf('%02d–%02d Uhr', $stSort[0]['von'], $stSort[0]['bis']) : null];
}

// ---------------- SoundCloud ----------------
// Offizielle API (api.soundcloud.com). Zugangsdaten gibt es nur mit SoundCloud Artist Pro:
// soundcloud.com/you/apps → App anlegen → Client ID + Secret. Token per Client-Credentials,
// gilt ca. 1 Stunde – wird zwischengespeichert (SoundCloud begrenzt neue Tokens auf 50 pro 12 h).
function sc_token(): string {
    $id = trim((string)setting('sc_client_id')); $secret = trim((string)setting('sc_client_secret'));
    if ($id === '' || $secret === '') throw new RuntimeException('SoundCloud-Zugangsdaten fehlen.');
    $c = json_decode((string)meta_get('sc_token', '{}'), true) ?: [];
    if (!empty($c['token']) && ($c['bis'] ?? 0) > time() + 120 && ($c['id'] ?? '') === $id) return $c['token'];
    // Erst den Refresh-Token versuchen (spart neue Tokens), sonst neu anfordern
    $r = null;
    if (!empty($c['refresh']) && ($c['id'] ?? '') === $id) {
        try { $r = http_json('https://secure.soundcloud.com/oauth/token', ['Content-Type: application/x-www-form-urlencoded', 'Accept: application/json; charset=utf-8'],
            http_build_query(['grant_type' => 'refresh_token', 'refresh_token' => $c['refresh'], 'client_id' => $id, 'client_secret' => $secret])); } catch (Throwable $e) { $r = null; }
    }
    if (empty($r['access_token'])) {
        $r = http_json('https://secure.soundcloud.com/oauth/token', ['Authorization: Basic ' . base64_encode("$id:$secret"), 'Content-Type: application/x-www-form-urlencoded', 'Accept: application/json; charset=utf-8'], 'grant_type=client_credentials');
    }
    if (empty($r['access_token'])) throw new RuntimeException('SoundCloud hat kein Token geliefert.');
    meta_set('sc_token', json_encode(['token' => $r['access_token'], 'refresh' => $r['refresh_token'] ?? '', 'bis' => time() + (int)($r['expires_in'] ?? 3599), 'id' => $id]));
    return $r['access_token'];
}
function sc_get(string $pfad, array $p = []): array {
    $url = str_starts_with($pfad, 'http') ? $pfad : 'https://api.soundcloud.com/' . ltrim($pfad, '/') . ($p ? '?' . http_build_query($p) : '');
    return http_json($url, ['Authorization: OAuth ' . sc_token(), 'Accept: application/json; charset=utf-8']);
}
function soundcloud_sync(): array {
    $profil = trim((string)setting('sc_profil'));
    if (!preg_match('~^https?://(www\.|m\.)?soundcloud\.com/[^/\s]+~i', $profil)) throw new RuntimeException('SoundCloud-Profil-Link fehlt (z. B. https://soundcloud.com/ozeemusic).');
    $u = sc_get('resolve', ['url' => preg_replace('~^(https?://soundcloud\.com/[^/?#]+).*$~i', '$1', str_replace(['m.soundcloud', 'www.soundcloud'], 'soundcloud', $profil))]);
    $heute = date('Y-m-d');
    if (isset($u['followers_count'])) metric_store('soundcloud', 'follower', (int)$u['followers_count'], $heute, 'auto');
    meta_set('sc_user', json_encode(['name' => $u['username'] ?? '', 'bild' => $u['avatar_url'] ?? '', 'url' => $u['permalink_url'] ?? $profil, 'tracks' => $u['track_count'] ?? null]));
    $uid = $u['urn'] ?? ('soundcloud:users:' . ($u['id'] ?? ''));
    $n = 0; $plays = 0;
    $next = 'users/' . rawurlencode($uid) . '/tracks?' . http_build_query(['limit' => 50, 'linked_partitioning' => 'true']);
    for ($seite = 0; $next && $seite < 6; $seite++) {
        $r = sc_get($next);
        $liste = $r['collection'] ?? (array_is_list($r) ? $r : []);
        foreach ($liste as $t) {
            if (empty($t['id']) && empty($t['urn'])) continue;
            $plays += (int)($t['playback_count'] ?? 0);
            social_speichern(['plattform' => 'soundcloud', 'extern_id' => (string)($t['urn'] ?? $t['id']), 'permalink' => $t['permalink_url'] ?? null,
                'text' => mb_substr((string)($t['title'] ?? ''), 0, 500), 'typ' => 'track', 'zeit' => date('Y-m-d H:i:s', strtotime($t['created_at'] ?? 'now')),
                'bild' => $t['artwork_url'] ?? null, 'views' => $t['playback_count'] ?? null, 'likes' => $t['favoritings_count'] ?? ($t['likes_count'] ?? null),
                'kommentare' => $t['comment_count'] ?? null, 'shares' => $t['reposts_count'] ?? null]);
            // SoundCloud-Link am passenden Release hinterlegen (gleicher Titel)
            $titel = trim(preg_replace('/\s*[\(\[].*$/', '', (string)($t['title'] ?? '')));
            if ($titel !== '') q('UPDATE ' . t('releases') . " SET soundcloud_url = ? WHERE (soundcloud_url IS NULL OR soundcloud_url = '') AND LOWER(titel) = LOWER(?)", [$t['permalink_url'] ?? null, $titel]);
            $n++;
        }
        $next = $r['next_href'] ?? null;
    }
    if ($plays) metric_store('soundcloud', 'plays', $plays, $heute, 'auto');
    meta_set('sc_last_sync', now_db());
    return ['konto' => $u['username'] ?? '', 'follower' => (int)($u['followers_count'] ?? 0), 'posts' => $n, 'plays' => $plays];
}
