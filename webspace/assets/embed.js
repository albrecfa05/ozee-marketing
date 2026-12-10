/*!
 * Ozee HQ – Website-Baustein für ozeemusic.com
 * Einbinden (einmalig):
 *   <div data-ozee="neuester"></div>                Neuester bzw. nächster Release mit Knöpfen (+ Countdown)
 *   <div data-ozee="releases" data-anzahl="8"></div>  Release-Raster (data-art="alle" zeigt auch Features/Remixe)
 *   <div data-ozee="auftritte"></div>               Kommende Auftritte
 *   <script src="https://marketing.ozeemusic.com/assets/embed.js" defer></script>
 * Optionen am Element: data-stil="dunkel|hell", data-akzent="#29e3ff", data-player="1" (Spotify-Player beim neuesten Release)
 * Inhalt, der schon im <div> steht, bleibt sichtbar, falls das HQ einmal nicht erreichbar ist.
 */
(function () {
  'use strict';
  var skript = document.currentScript;
  var BASIS = skript ? skript.src.replace(/\/assets\/embed\.js.*$/, '') : '';
  var cache = null;

  var NAMEN = { spotify: 'Spotify', apple: 'Apple Music', youtube: 'YouTube', soundcloud: 'SoundCloud', beatport: 'Beatport', amazon: 'Amazon Music', deezer: 'Deezer', tidal: 'TIDAL', presave: 'Pre-Save' };
  var MONATE = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
  var en = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
  var T = en
    ? { neu: 'New release', bald: 'Out', jetzt: 'Listen now', presave: 'Pre-save', alle: 'All releases', tickets: 'Tickets', keine: 'No upcoming shows right now.', tage: 'days', std: 'h', min: 'min' }
    : { neu: 'Neu erschienen', bald: 'Erscheint am', jetzt: 'Jetzt anhören', presave: 'Pre-Save', alle: 'Alle Releases', tickets: 'Tickets', keine: 'Gerade keine Termine geplant.', tage: 'Tage', std: 'Std.', min: 'Min.' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sicher(u) { return /^https:\/\//i.test(u || '') ? u : ''; }
  function datum(d, lang) {
    var p = String(d).split('-'); if (p.length < 3) return d;
    return lang ? (+p[2]) + '. ' + MONATE[+p[1] - 1] + ' ' + p[0] : p[2] + '.' + p[1] + '.' + p[0];
  }

  function stilEinbauen() {
    if (document.getElementById('ozw-stil')) return;
    var st = document.createElement('style');
    st.id = 'ozw-stil';
    st.textContent = [
      '.ozw{--ozw-akzent:#29e3ff;--ozw-flaeche:rgba(255,255,255,.06);--ozw-linie:rgba(255,255,255,.12);--ozw-leise:rgba(255,255,255,.62);color:inherit;font:inherit}',
      '.ozw.ozw-hell{--ozw-flaeche:rgba(0,0,0,.04);--ozw-linie:rgba(0,0,0,.1);--ozw-leise:rgba(0,0,0,.55)}',
      '.ozw *{box-sizing:border-box}',
      '.ozw a{color:inherit}',
      '.ozw-hero{display:grid;grid-template-columns:minmax(160px,300px) 1fr;gap:28px;align-items:center;padding:20px;border-radius:22px;background:var(--ozw-flaeche);border:1px solid var(--ozw-linie)}',
      '.ozw-hero img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:14px;display:block;box-shadow:0 18px 50px rgba(0,0,0,.35)}',
      '.ozw-marke{display:inline-block;font-size:12px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:var(--ozw-akzent);margin-bottom:8px}',
      '.ozw-hero h3{font-size:clamp(26px,4vw,44px);line-height:1.05;margin:0 0 6px}',
      '.ozw-sub{color:var(--ozw-leise);margin:0 0 18px}',
      '.ozw-knoepfe{display:flex;flex-wrap:wrap;gap:8px}',
      '.ozw-btn{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border-radius:999px;border:1px solid var(--ozw-linie);text-decoration:none;font-weight:600;font-size:14px;transition:transform .15s,border-color .15s}',
      '.ozw-btn:hover{transform:translateY(-1px);border-color:var(--ozw-akzent)}',
      '.ozw-btn.ozw-haupt{background:var(--ozw-akzent);border-color:var(--ozw-akzent);color:#08090c}',
      '.ozw-count{display:flex;gap:14px;margin:0 0 18px}',
      '.ozw-count div{min-width:58px;text-align:center;padding:8px 6px;border-radius:12px;background:var(--ozw-flaeche);border:1px solid var(--ozw-linie)}',
      '.ozw-count b{display:block;font-size:24px;line-height:1.1}',
      '.ozw-count small{font-size:11px;color:var(--ozw-leise)}',
      '.ozw-player{margin-top:16px;border-radius:12px;overflow:hidden}',
      '.ozw-player iframe{display:block;width:100%;border:0}',
      '.ozw-raster{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:18px}',
      '.ozw-kachel{display:block;text-decoration:none}',
      '.ozw-kachel img,.ozw-kachel .ozw-ph{width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;display:block;background:var(--ozw-flaeche);transition:transform .2s}',
      '.ozw-kachel:hover img{transform:scale(1.03)}',
      '.ozw-kachel b{display:block;margin-top:9px;font-size:15px;line-height:1.25}',
      '.ozw-kachel small{display:block;color:var(--ozw-leise);font-size:12.5px;margin-top:2px}',
      '.ozw-mehr{margin-top:18px}',
      '.ozw-ph-gross{width:100%;aspect-ratio:1;border-radius:14px;background:linear-gradient(135deg,var(--ozw-akzent),transparent 70%),var(--ozw-flaeche);opacity:.5}',
      '.ozw-kachel .ozw-ph{background:linear-gradient(135deg,var(--ozw-flaeche),var(--ozw-linie))}',
      '.ozw-gigs{list-style:none;margin:0;padding:0}',
      '.ozw-gigs li{display:grid;grid-template-columns:86px 1fr auto;gap:16px;align-items:center;padding:14px 0;border-bottom:1px solid var(--ozw-linie)}',
      '.ozw-gigs .ozw-tag{font-weight:700;font-size:15px;line-height:1.15}',
      '.ozw-gigs .ozw-tag small{display:block;color:var(--ozw-leise);font-weight:500;font-size:12px}',
      '.ozw-gigs b{display:block}',
      '.ozw-gigs span{color:var(--ozw-leise);font-size:14px}',
      '.ozw-leer{color:var(--ozw-leise)}',
      '@media (max-width:640px){.ozw-hero{grid-template-columns:1fr;gap:18px}.ozw-gigs li{grid-template-columns:70px 1fr}.ozw-gigs .ozw-btn{grid-column:2;justify-self:start}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function knoepfe(r, max) {
    var html = '';
    if (r.status === 'bald') {
      var ps = r.ziele.filter(function (z) { return z.key === 'presave'; })[0];
      var ziel = sicher(ps ? ps.url : r.link);
      if (ziel) html += '<a class="ozw-btn ozw-haupt" href="' + esc(ziel) + '" target="_blank" rel="noopener">' + T.presave + '</a>';
      return html;
    }
    if (sicher(r.link)) html += '<a class="ozw-btn ozw-haupt" href="' + esc(r.link) + '" target="_blank" rel="noopener">' + T.jetzt + '</a>';
    r.ziele.filter(function (z) { return z.key !== 'presave'; }).slice(0, max || 4).forEach(function (z) {
      if (sicher(z.url)) html += '<a class="ozw-btn" href="' + esc(z.url) + '" target="_blank" rel="noopener">' + esc(NAMEN[z.key] || z.key) + '</a>';
    });
    return html;
  }

  function countdown(el, iso) {
    var ziel = new Date(iso + 'T00:00:00').getTime();
    function tick() {
      var s = Math.max(0, Math.floor((ziel - Date.now()) / 1000));
      el.innerHTML = '<div><b>' + Math.floor(s / 86400) + '</b><small>' + T.tage + '</small></div><div><b>' + Math.floor(s % 86400 / 3600) + '</b><small>' + T.std + '</small></div><div><b>' + Math.floor(s % 3600 / 60) + '</b><small>' + T.min + '</small></div>';
      if (s > 0) setTimeout(tick, 30000);
    }
    tick();
  }

  var BAU = {
    neuester: function (el, d) {
      var eigen = d.releases.filter(function (r) { return r.art === 'eigen'; });
      var bald = eigen.filter(function (r) { return r.status === 'bald'; }).sort(function (a, b) { return a.datum < b.datum ? -1 : 1; })[0];
      var r = bald || eigen[0];
      if (!r) return false;
      var cover = sicher(r.cover);
      el.innerHTML = '<div class="ozw-hero">' + (cover ? '<img src="' + esc(cover) + '" alt="' + esc(r.titel) + ' Cover" loading="lazy">' : '<div class="ozw-ph ozw-ph-gross"></div>') +
        '<div><span class="ozw-marke">' + (r.status === 'bald' ? T.bald + ' ' + datum(r.datum, true) : T.neu) + '</span>' +
        '<h3>' + esc(r.titel) + '</h3><p class="ozw-sub">' + esc([r.artists, r.label].filter(Boolean).join(' · ')) + '</p>' +
        (r.status === 'bald' ? '<div class="ozw-count"></div>' : '') +
        '<div class="ozw-knoepfe">' + knoepfe(r, 3) + '</div>' +
        (el.getAttribute('data-player') === '1' && r.status !== 'bald' && sicher(r.spotify_embed) ? '<div class="ozw-player"><iframe src="' + esc(r.spotify_embed) + '?theme=0" height="152" loading="lazy" allow="encrypted-media; clipboard-write; fullscreen; picture-in-picture" title="Spotify"></iframe></div>' : '') +
        '</div></div>';
      var c = el.querySelector('.ozw-count'); if (c) countdown(c, r.datum);
      return true;
    },
    releases: function (el, d) {
      var art = el.getAttribute('data-art') || 'eigen';
      var n = parseInt(el.getAttribute('data-anzahl') || '12', 10);
      var liste = d.releases.filter(function (r) { return art === 'alle' || r.art === art; }).slice(0, n);
      if (!liste.length) return false;
      el.innerHTML = '<div class="ozw-raster">' + liste.map(function (r) {
        var cover = sicher(r.cover), ziel = sicher(r.link) || sicher((r.ziele[0] || {}).url);
        var inner = (cover ? '<img src="' + esc(cover) + '" alt="' + esc(r.titel) + ' Cover" loading="lazy">' : '<div class="ozw-ph"></div>') +
          '<b>' + esc(r.titel) + '</b><small>' + (r.status === 'bald' ? T.bald + ' ' + datum(r.datum) : esc([r.artists, r.datum.slice(0, 4)].filter(Boolean).join(' · '))) + '</small>';
        return ziel ? '<a class="ozw-kachel" href="' + esc(ziel) + '" target="_blank" rel="noopener">' + inner + '</a>' : '<div class="ozw-kachel">' + inner + '</div>';
      }).join('') + '</div>' + (el.getAttribute('data-bio') === '1' && sicher(d.bio_link) ? '<div class="ozw-mehr"><a class="ozw-btn" href="' + esc(d.bio_link) + '" target="_blank" rel="noopener">' + T.alle + '</a></div>' : '');
      return true;
    },
    auftritte: function (el, d) {
      var n = parseInt(el.getAttribute('data-anzahl') || '10', 10);
      var liste = d.auftritte.slice(0, n);
      if (!liste.length) { el.innerHTML = '<p class="ozw-leer">' + esc(el.getAttribute('data-leer') || T.keine) + '</p>'; return true; }
      el.innerHTML = '<ul class="ozw-gigs">' + liste.map(function (e) {
        var p = e.datum.split('-');
        return '<li><div class="ozw-tag">' + (+p[2]) + '. ' + MONATE[+p[1] - 1] + '<small>' + p[0] + (e.zeit ? ' · ' + esc(e.zeit) : '') + '</small></div>' +
          '<div><b>' + esc(e.titel) + '</b><span>' + esc([e.ort, e.stadt].filter(Boolean).join(', ')) + '</span></div>' +
          (sicher(e.tickets) ? '<a class="ozw-btn" href="' + esc(e.tickets) + '" target="_blank" rel="noopener">' + T.tickets + '</a>' : '') + '</li>';
      }).join('') + '</ul>';
      return true;
    }
  };

  function laden() {
    if (cache) return cache;
    cache = fetch(BASIS + '/feed.php', { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    cache.catch(function () { cache = null; });
    return cache;
  }

  function rendern(wurzel) {
    var els = (wurzel || document).querySelectorAll('[data-ozee]');
    if (!els.length) return Promise.resolve();
    stilEinbauen();
    return laden().then(function (d) {
      Array.prototype.forEach.call(els, function (el) {
        var bau = BAU[el.getAttribute('data-ozee')];
        if (!bau) return;
        var alt = el.innerHTML;
        el.classList.add('ozw');
        if (el.getAttribute('data-stil') === 'hell') el.classList.add('ozw-hell');
        var akzent = el.getAttribute('data-akzent') || (d.profil && d.profil.farbe);
        if (/^#[0-9a-f]{3,8}$/i.test(akzent || '')) el.style.setProperty('--ozw-akzent', akzent);
        try { if (!bau(el, d)) el.innerHTML = alt; } catch (e) { el.innerHTML = alt; }
      });
    }).catch(function (e) { if (window.console) console.warn('Ozee HQ: Feed nicht erreichbar –', e.message); });
  }

  function neu() { cache = fetch(BASIS + '/feed.php?_=' + Date.now(), { credentials: 'omit', cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); return rendern(); }
  window.OzeeHQ = { rendern: rendern, daten: laden, neu: neu };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { rendern(); });
  else rendern();
})();
