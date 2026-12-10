/* Ozee HQ 1.3 – Wochenbericht, Posting-Serie, globale Suche, Smart-Link-Quellen */
'use strict';

// =====================================================================
// Smart Links: Link mit Quelle kopieren
// =====================================================================
const QUELL_AUSWAHL = [
  ['tt', '🎵', 'TikTok-Bio'], ['ttv', '💬', 'TikTok-Kommentar / Video'], ['ig', '📸', 'Instagram-Bio'], ['story', '⭕', 'Instagram-Story'],
  ['yt', '▶️', 'YouTube-Beschreibung'], ['sc', '☁️', 'SoundCloud'], ['nl', '💌', 'Newsletter'], ['wa', '🟢', 'WhatsApp / Messenger'], ['', '🔗', 'Ohne Kennung'],
];
function linkMitQuelle(slug) {
  const basis = linkUrl(slug);
  const m = modal(`<div class="mh"><h2>Link kopieren – wofür?</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <p class="muted" style="margin-top:-6px;font-size:13.5px">Jeder Kanal bekommt seine eigene Kennung. In der Statistik siehst du dann, wo deine Hörer wirklich herkommen. Für die Leute sieht der Link gleich aus.</p>
    <div class="quellwahl">${QUELL_AUSWAHL.map(([q, e, n]) => `<button data-q="${q}"><span>${e}</span><b>${n}</b><small>${esc(basis + (q ? '?q=' + q : ''))}</small></button>`).join('')}</div>`);
  m.el.classList.add('sheet');
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  $$('[data-q]', m.el).forEach(b => b.onclick = () => { copy(basis + (b.dataset.q ? '?q=' + b.dataset.q : ''), 'Link für ' + b.querySelector('b').textContent + ' kopiert'); m.close(); });
}

// =====================================================================
// Posting-Serie
// =====================================================================
function serieKarte(s, kompakt) {
  if (!s) return '';
  const max = Math.max(s.ziel, ...s.wochen.map(w => w.posts)) || 1;
  const fehlt = Math.max(0, s.ziel - s.diese_woche);
  const text = fehlt === 0 ? 'Wochenziel geschafft 🎉' : `noch ${fehlt} Post${fehlt > 1 ? 's' : ''} bis zum Wochenziel${s.resttage ? ` · ${s.resttage} Tag${s.resttage > 1 ? 'e' : ''} übrig` : ' · heute letzter Tag'}`;
  const inhalt = `<div class="serie"><div class="serie-flamme ${s.serie ? 'an' : ''}">🔥<b>${s.serie}</b></div>
    <div class="grow"><b>${s.serie ? `${s.serie} Woche${s.serie > 1 ? 'n' : ''} in Folge` : 'Starte deine Serie'}</b>
      <small>Diese Woche ${s.diese_woche}/${s.ziel} · ${text}${s.rekord > s.serie ? ` · Rekord ${s.rekord}` : ''}</small>
      <div class="serie-balken">${s.wochen.map((w, i) => `<i title="KW ab ${datum(w.montag)}: ${w.posts} Posts" class="${w.posts >= s.ziel ? 'ok' : ''} ${i === s.wochen.length - 1 ? 'jetzt' : ''}" style="height:${Math.max(4, w.posts / max * 30)}px"></i>`).join('')}</div></div></div>`;
  return kompakt ? inhalt : `<div class="panel serie-panel" style="margin-bottom:16px">${inhalt}</div>`;
}
if (typeof dashExtras === 'function') {
  const _dashExtras = dashExtras;
  dashExtras = d => serieKarte(d.serie) + _dashExtras(d);
}

// =====================================================================
// Wochenbericht
// =====================================================================
VIEWS.bericht = async (view, woche) => {
  const montagVon = d => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  const w = woche && /^\d{4}-\d{2}-\d{2}$/.test(woche) ? woche : montagVon(addDays(heute(), -7));
  const b = await api('bericht', null, { qs: '&woche=' + w });
  const admin = ME.user.rolle === 'admin';
  const diese = montagVon(heute());
  const qn = k => b.quellen_namen[k] || k;
  const plus = n => n == null ? '' : `<em class="${n > 0 ? 'up' : n < 0 ? 'down' : ''}">${n > 0 ? '+' : ''}${fmt(n)}</em>`;
  view.innerHTML = `
  <div class="head"><div><h1>Wochenbericht</h1><p>KW ${b.kw} · ${datum(b.von, true)} – ${datum(b.bis, true)}</p></div>
    <div class="actions"><a class="btn sm" href="#/bericht/${addDays(b.von, -7)}">← Woche davor</a>${b.von < diese ? `<a class="btn sm" href="#/bericht/${addDays(b.von, 7)}">Woche danach →</a>` : ''}
      <button class="btn sm" id="bCopy">${icon('copy')} Als Text</button><button class="btn sm primary" id="bMail">${icon('fans')} Per Mail</button></div></div>
  ${b.von === diese ? '<div class="note" style="margin-bottom:16px">Das ist die laufende Woche – die Zahlen wachsen noch.</div>' : ''}
  ${serieKarte(b.serie)}
  <div class="grid g-auto" style="margin-bottom:16px">
    <div class="kpi"><div class="pl">Posts online</div><div class="val">${b.posts.length}</div><div class="delta">${b.posts_views ? fmt(b.posts_views) + ' Views' : 'Views noch nicht eingetragen'}</div></div>
    <div class="kpi"><div class="pl">Smart-Link-Klicks</div><div class="val">${fmt(b.links.klicks)}</div><div class="delta">${fmt(b.links.aufrufe)} Aufrufe${b.links.aufrufe ? ' · ' + Math.round(b.links.klicks / b.links.aufrufe * 100) + ' % Klickrate' : ''}</div></div>
    <div class="kpi"><div class="pl">Neue Fans</div><div class="val">${fmt(b.fans)}</div><div class="delta">auf der Fan-Liste</div></div>
    <div class="kpi"><div class="pl">Pitches & Ideen</div><div class="val">${b.pitches} · ${b.ideen}</div><div class="delta">Playlists angefragt · neue Ideen</div></div>
    ${b.einnahmen ? `<div class="kpi"><div class="pl">Einnahmen</div><div class="val">${euro(b.einnahmen)}</div></div>` : ''}
  </div>
  <div class="grid g3" style="align-items:start">
    <div class="panel span2"><h2>🎯 Fokus diese Woche</h2>
      ${b.fokus.length ? `<ul class="tipps fokus">${b.fokus.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : '<p class="muted">Nichts Dringendes – Zeit für neue Musik 🎛</p>'}
      <div class="actions" style="margin-top:10px"><button class="btn sm" id="bWoche">${icon('wand')} Nächste Woche füllen</button><a class="btn sm" href="#/content">Content-Plan</a></div>
      <hr><h2>Posts der Woche</h2>
      ${b.posts.length ? `<ul class="list">${b.posts.map((p, i) => `<li><span class="badge ${i === 0 && +p.views ? 'good' : ''}">${i === 0 && +p.views ? '🏆' : i + 1}</span><div class="grow"><div class="t">${esc(p.titel)}</div><div class="s">${[PLATTFORMEN[p.plattform], VORLAGE[p.vorlage]?.name || p.format, kurz(p.datum)].filter(Boolean).map(esc).join(' · ')}</div></div>
        <span class="muted" style="font-size:12.5px;white-space:nowrap">${p.views ? '▶ ' + fmt(p.views) : ''}${p.likes ? ' · ♥ ' + fmt(p.likes) : ''}</span>${p.url ? `<a class="iconbtn" href="${esc(p.url)}" target="_blank" rel="noopener">${icon('ext')}</a>` : ''}</li>`).join('')}</ul>`
        : '<div class="empty">Keine Posts als „Online“ markiert.</div>'}
      ${b.supports.length ? `<hr><h2>🎧 DJ-Supports</h2><ul class="list">${b.supports.map(s => `<li><div class="grow"><div class="t">${esc(s.dj)}</div><div class="s">${esc([s.titel, s.wo].filter(Boolean).join(' · '))}</div></div></li>`).join('')}</ul>` : ''}
    </div>
    <div class="grid" style="gap:16px">
      <div class="panel"><h2>Zahlen</h2>${b.zahlen.length ? `<ul class="list">${b.zahlen.map(z => `<li><span class="dotp" style="--c:${PL_FARBE[z.plattform] || 'var(--accent)'}"></span><div class="grow"><div class="t">${esc(z.pl)} ${esc(z.label)}</div></div><b>${fmt(z.wert)}</b> ${plus(z.diff)}</li>`).join('')}</ul>` : '<p class="muted">Noch keine Zahlen eingetragen.</p>'}</div>
      <div class="panel"><h2>Woher kamen die Besucher?</h2>${b.quellen.length ? b.quellen.map(q => `<div class="balken"><span>${esc(qn(q.quelle))}</span><i style="width:${q.aufrufe / Math.max(...b.quellen.map(x => +x.aufrufe)) * 100}%"></i><b>${fmt(q.aufrufe)}</b></div>`).join('') + (b.links.top ? `<p class="muted" style="font-size:12.5px">Meiste Klicks: <b>${esc(b.links.top.titel)}</b> (${fmt(b.links.top.klicks)})</p>` : '')
        : '<p class="muted" style="font-size:13px">Noch keine Daten. Links mit Quelle kopieren (Smart Links → Kopieren), dann siehst du das hier.</p>'}</div>
      ${admin ? `<form class="panel form" id="bSet"><h2>Einstellungen</h2>
        <label>Wochenziel (Posts pro Woche)<input type="number" min="1" max="21" name="posts_pro_woche" value="${b.serie.ziel}"></label>
        <label>Bericht jeden Montag an<input type="email" name="bericht_mail" value="${esc(b.mail || '')}" placeholder="du@beispiel.de"><small>Läuft über den täglichen Cron-Job (Einstellungen → Täglicher Abgleich) und den Mail-Absender unter „Fans & Newsletter“.</small></label>
        <button class="btn sm">Speichern</button></form>` : ''}
    </div>
  </div>`;
  $('#bCopy').onclick = () => copy(b.text, 'Bericht kopiert');
  $('#bWoche').onclick = () => wocheFuellen();
  $('#bMail').onclick = async () => {
    const an = b.mail || prompt('An welche Adresse?', '');
    if (!an) return;
    const r = await api('bericht_senden', { woche: b.von, an });
    toast(r.ok ? 'Bericht an ' + r.an + ' geschickt' : 'Mail-Versand fehlgeschlagen – Absender unter „Fans & Newsletter“ prüfen', !r.ok);
  };
  const f = $('#bSet');
  if (f) f.onsubmit = async e => { e.preventDefault(); await api('settings_save', { posts_pro_woche: f.posts_pro_woche.value, bericht_mail: f.bericht_mail.value }); toast('Gespeichert'); route(); };
};

// =====================================================================
// Globale Suche (Strg+K / ⌘K oder „/“)
// =====================================================================
const SUCH_ARTEN = { release: ['🎵', 'Releases'], post: ['📱', 'Posts'], idee: ['💡', 'Ideen'], kontakt: ['👤', 'Kontakte'], playlist: ['🎯', 'Playlists'], link: ['🔗', 'Smart Links'], event: ['🎧', 'Auftritte'], fan: ['💌', 'Fans'] };
const SUCH_SEITEN = () => NAV.map(([k, l]) => ({ art: 'seite', titel: l, info: 'Bereich öffnen', href: '#/' + k }));
function sucheOeffnen() {
  if ($('.suche-modal')) return;
  const m = modal(`<div class="suche-kopf">${icon('suche')}<input id="sQ" placeholder="Suchen: Releases, Posts, Ideen, Kontakte, Playlists …" autocomplete="off"><kbd>Esc</kbd></div><div id="sErg" class="suche-erg"></div>`, { wide: true });
  m.el.classList.add('suche-modal');
  const inp = $('#sQ', m.el), erg = $('#sErg', m.el);
  let liste = [], aktiv = 0, timer = null, nr = 0;
  const oeffnen = async t => {
    m.close();
    if (t.href) { location.hash = t.href; return; }
    if (t.art === 'release') location.hash = '#/release/' + t.id;
    else if (t.art === 'post') { const { rows } = await api('posts_list'); const p = rows.find(x => String(x.id) === String(t.id)); if (p) postForm(p); }
    else if (t.art === 'idee') { location.hash = '#/ideen'; }
    else if (t.art === 'kontakt') { const { rows } = await api('contacts_list'); location.hash = '#/kontakte'; const k = rows.find(x => String(x.id) === String(t.id)); if (k) setTimeout(() => kontaktForm(k), 500); }
    else if (t.art === 'playlist') location.hash = '#/playlists';
    else if (t.art === 'link') location.hash = '#/links';
    else if (t.art === 'event') location.hash = '#/events';
    else if (t.art === 'fan') location.hash = '#/fans';
  };
  const zeichnen = () => {
    if (!liste.length) { erg.innerHTML = inp.value.trim().length >= 2 ? '<p class="muted" style="padding:14px">Nichts gefunden.</p>' : `<p class="muted" style="padding:14px 14px 4px;font-size:13px">Tipp: <kbd>Strg</kbd>+<kbd>K</kbd> öffnet die Suche überall. Pfeiltasten + Enter zum Öffnen.</p>`; return; }
    let gruppe = '';
    erg.innerHTML = liste.map((t, i) => {
      const g = t.art === 'seite' ? 'Bereiche' : SUCH_ARTEN[t.art]?.[1] || t.art;
      const kopf = g !== gruppe ? `<div class="suche-gruppe">${esc(g)}</div>` : '';
      gruppe = g;
      return `${kopf}<button class="suche-t ${i === aktiv ? 'on' : ''}" data-i="${i}">${t.bild ? `<img src="${esc(t.bild)}" alt="">` : `<span>${t.art === 'seite' ? '↪' : SUCH_ARTEN[t.art]?.[0] || '•'}</span>`}<div><b>${esc(t.titel)}</b><small>${esc(String(t.info || '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, d => datum(d)).split(' · ').map(x => PLATTFORMEN[x] || x).join(' · '))}</small></div></button>`;
    }).join('');
    $$('[data-i]', erg).forEach(b => { b.onclick = () => oeffnen(liste[+b.dataset.i]); b.onmouseenter = () => { aktiv = +b.dataset.i; $$('.suche-t', erg).forEach((x, j) => x.classList.toggle('on', j === aktiv)); }; });
  };
  const suchen = async () => {
    const q = inp.value.trim(), meins = ++nr;
    const seiten = q ? SUCH_SEITEN().filter(s => s.titel.toLowerCase().includes(q.toLowerCase())).slice(0, 4) : SUCH_SEITEN().slice(0, 6);
    if (q.length < 2) { liste = seiten; aktiv = 0; zeichnen(); return; }
    try { const r = await api('suche', null, { qs: '&q=' + encodeURIComponent(q), quiet: true }); if (meins !== nr) return; liste = [...seiten, ...r.treffer]; }
    catch (e) { liste = seiten; }
    aktiv = 0; zeichnen();
  };
  inp.oninput = () => { clearTimeout(timer); timer = setTimeout(suchen, 180); };
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); aktiv = Math.min(liste.length - 1, aktiv + 1); zeichnen(); $('.suche-t.on', erg)?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); aktiv = Math.max(0, aktiv - 1); zeichnen(); $('.suche-t.on', erg)?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && liste[aktiv]) { e.preventDefault(); oeffnen(liste[aktiv]); }
  };
  suchen();
  setTimeout(() => inp.focus(), 30);
}
document.addEventListener('keydown', e => {
  if (!ME) return;
  const imFeld = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
  if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sucheOeffnen(); }
  else if (e.key === '/' && !imFeld && !$('.modal-bg')) { e.preventDefault(); sucheOeffnen(); }
});
// Suchknopf oben in der Seitenleiste
const _renderShell13 = renderShell;
renderShell = function () {
  _renderShell13();
  const brand = $('.side .brand');
  if (brand && !$('#sucheBtn')) {
    const b = document.createElement('button');
    b.id = 'sucheBtn'; b.className = 'suche-btn';
    b.innerHTML = `${icon('suche')}<span>Suchen</span><kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Strg'} K</kbd>`;
    b.onclick = sucheOeffnen;
    brand.insertAdjacentElement('afterend', b);
  }
};
