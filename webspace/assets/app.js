/* Ozee HQ – Cockpit. Reines JavaScript, keine Build-Schritte nötig. */
'use strict';

// ---------- Grundlagen ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n == null || n === '' ? '–' : Number(n).toLocaleString('de-DE');
const heute = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const tageBis = d => Math.round((new Date(d + 'T12:00:00') - new Date(heute() + 'T12:00:00')) / 864e5);
const datum = (d, lang) => d ? new Date(d + 'T12:00:00').toLocaleDateString('de-DE', lang ? { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' } : { day: '2-digit', month: '2-digit', year: '2-digit' }) : '–';
const kurz = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }) : '';

let ME = null, CSRF = '', charts = [];

async function api(a, data, opt = {}) {
  const init = { method: data ? 'POST' : 'GET', headers: { 'X-CSRF': CSRF }, credentials: 'same-origin' };
  if (data instanceof FormData) init.body = data;
  else if (data) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(data); }
  const res = await fetch('api.php?a=' + encodeURIComponent(a) + (opt.qs || ''), init);
  let j = {};
  try { j = await res.json(); } catch (e) { j = { fehler: 'Server-Antwort unlesbar (' + res.status + ')' }; }
  if (res.status === 401 && a !== 'login') { ME = null; renderLogin(); throw new Error('Bitte neu anmelden'); }
  if (!res.ok || j.fehler) { const e = new Error(j.fehler || 'Fehler ' + res.status); if (!opt.quiet) toast(e.message, true); throw e; }
  return j;
}

function toast(msg, err) {
  $$('.toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), err ? 5000 : 2600);
}
async function copy(text, label = 'Kopiert') {
  try { await navigator.clipboard.writeText(text); toast(label); }
  catch (e) { prompt('Zum Kopieren:', text); }
}

// ---------- Konstanten ----------
const PLATTFORMEN = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', shorts: 'YT Shorts', spotify: 'Spotify', soundcloud: 'SoundCloud', alle: 'Alle Kanäle' };
const STATUS = [['idee', 'Idee'], ['skript', 'Skript'], ['dreh', 'Gedreht'], ['schnitt', 'Schnitt'], ['geplant', 'Geplant'], ['online', 'Online']];
const STATUS_NAME = Object.fromEntries(STATUS);
const FORMATE = VORLAGEN.map(v => v.name);
const REL_STATUS = { geplant: 'Geplant', produktion: 'In Produktion', label: 'Beim Label', 'veröffentlicht': 'Veröffentlicht', verworfen: 'Verworfen' };
const ZIEL_TYPEN = { spotify: 'Spotify', presave: 'Pre-Save', apple: 'Apple Music', youtube: 'YouTube', soundcloud: 'SoundCloud', beatport: 'Beatport', amazon: 'Amazon Music', deezer: 'Deezer', tidal: 'TIDAL', instagram: 'Instagram', tiktok: 'TikTok', website: 'Website', download: 'Download', newsletter: 'Newsletter', link: 'Sonstiger Link' };
const PL_FARBE = { spotify: '#1ed760', youtube: '#ff4545', shorts: '#ff4545', instagram: '#e45fff', tiktok: '#29e3ff', soundcloud: '#ff8a1f', alle: '#ffb547' };

const IC = {
  dashboard: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  zahlen: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  releases: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
  content: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  ideen: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  links: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  downloads: '<path d="M12 3v12m0 0l-5-5m5 5l5-5M4 20h16"/>',
  einstellungen: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  assistent: '<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.6L12 15l-1.8-4.4L5.5 9l4.7-1.4zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9zM5 15l.6 1.4L7 17l-1.4.6L5 19l-.6-1.4L3 17l1.4-.6z"/>',
  vorlagen: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  playlists: '<path d="M3 6h12M3 12h12M3 18h7M17 18V8l4-2"/><circle cx="15" cy="18" r="2"/>',
  kanaele: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor"/>',
  fans: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4.5-6.2"/>',
  brand: '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 1 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A5.6 5.6 0 0 0 22 9.8C22 5.5 17.5 2 12 2z"/>',
  epk: '<path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  kontakte: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  events: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  einnahmen: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  bericht: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 17v-3M12 17v-6M16 17v-2"/>',
  suche: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  score: '<path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 12l6-6"/><circle cx="12" cy="12" r="1.5"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/><circle cx="16" cy="16" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="16" cy="8" r="1.3" fill="currentColor"/><circle cx="8" cy="16" r="1.3" fill="currentColor"/>',
  wand: '<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M12.2 6.2 11 5M3 21l9-9"/>',
  menu: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  sync: '<path d="M21 12a9 9 0 0 1-15.4 6.4L3 16M3 12a9 9 0 0 1 15.4-6.4L21 8M21 3v5h-5M3 21v-5h5"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  ext: '<path d="M14 3h7v7M21 3l-9 9M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>',
  qr: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  send: '<path d="m22 2-7 20-4-9-9-4zM22 2 11 13"/>',
  posteingang: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
  verbindungen: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>',
  website: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
};
const icon = (n, cls = '') => `<svg class="${cls}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${IC[n] || ''}</svg>`;

const NAV_GRUPPEN = [
  ['', [['dashboard', 'Übersicht'], ['posteingang', 'Posteingang'], ['bericht', 'Wochenbericht'], ['assistent', 'KI-Assistent']]],
  ['Content', [['content', 'Content-Plan'], ['vorlagen', 'Formate & Vorlagen'], ['ideen', 'Ideen']]],
  ['Musik', [['releases', 'Releases'], ['playlists', 'Playlist-Register']]],
  ['Wachstum', [['kanaele', 'Insta, TikTok & SoundCloud'], ['zahlen', 'Zahlen'], ['links', 'Smart Links'], ['fans', 'Fans & Newsletter'], ['downloads', 'Downloads']]],
  ['Marke & Business', [['brand', 'Branding-Studio'], ['epk', 'Presse-Kit & EPK'], ['website', 'Website-Baustein'], ['kontakte', 'Kontakte & Collabs'], ['events', 'Auftritte'], ['einnahmen', 'Einnahmen'], ['score', 'Profil-Score']]],
  ['', [['verbindungen', 'Verbindungen'], ['einstellungen', 'Einstellungen']]],
];
const NAV = NAV_GRUPPEN.flatMap(g => g[1]);
const TABS = ['dashboard', 'content', 'assistent', 'releases'];

// ---------- Start / Login ----------
function themeSetzen(t) {
  try { localStorage.setItem('ozTheme', t); } catch (e) { }
  document.documentElement.dataset.theme = t;
}
async function boot() {
  try {
    const me = await api('me', null, { quiet: true });
    ME = me; CSRF = me.csrf;
    let lokal = null; try { lokal = localStorage.getItem('ozThemeEigen'); } catch (e) { }
    themeSetzen(lokal || me.theme || 'ozee');
    renderShell();
    route();
  } catch (e) {
    if (!ME) renderLogin(e.message !== 'Nicht angemeldet' && e.message !== 'Bitte neu anmelden' ? e.message : '');
  }
}

function renderLogin(fehler = '') {
  document.body.className = 'plain';
  $('#app').innerHTML = `
  <div class="solo" style="max-width:420px">
    <div class="solo-brand"><span class="logo-dot"></span> Ozee <b>HQ</b></div>
    <div class="login-card">
      <h1 style="font-size:24px">Anmelden</h1>
      <p class="muted" style="margin-top:-4px">Marketing-Zentrale fürs Team.</p>
      ${fehler ? `<div class="alert">${esc(fehler)}</div>` : ''}
      <form class="form" id="loginForm" style="margin-top:16px">
        <label>Benutzername <input name="login" autocomplete="username" required autofocus></label>
        <label>Passwort <input name="pass" type="password" autocomplete="current-password" required></label>
        <button class="btn primary" style="justify-content:center">Los geht's</button>
      </form>
    </div>
  </div><footer class="foot">Ozee HQ · Version ${esc(window.OZ_VERSION)}</footer>`;
  $('#loginForm').onsubmit = async ev => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      const r = await api('login', { login: f.get('login'), pass: f.get('pass') });
      CSRF = r.csrf;
      boot();
    } catch (e) { /* Toast zeigt Fehler */ }
  };
}

function renderShell() {
  document.body.className = '';
  const navHtml = NAV_GRUPPEN.map(([g, items]) => (g ? `<div class="navg">${g}</div>` : '') + items.map(([k, l]) => `<a href="#/${k}" data-nav="${k}">${icon(k)}<span>${l}</span></a>`).join('')).join('');
  $('#app').innerHTML = `
  <div class="app">
    <aside class="side">
      <div class="brand"><span class="logo-dot"></span><span>${esc(ME.kuenstler)} <b>HQ</b></span></div>
      <nav class="nav">${navHtml}</nav>
      <div class="spacer"></div>
      <div class="who"><b>${esc(ME.user.name)}</b>${ME.user.rolle === 'admin' ? 'Admin' : 'Team'} · v${esc(ME.version)}
        <div style="margin-top:8px"><a href="#" id="logout">Abmelden</a></div></div>
    </aside>
    <main class="view" id="view"></main>
    <nav class="tabbar">${meineTabs().map(k => `<a href="#/${k}" data-nav="${k}">${icon(k)}<span>${tabName(k)}</span></a>`).join('')}
      <a href="#" id="mehr" data-nav-mehr>${icon('menu')}<span>Mehr</span></a></nav>
  </div>`;
  $('#logout').onclick = async e => { e.preventDefault(); await api('logout', {}); ME = null; renderLogin(); };
  $('#mehr').onclick = e => {
    e.preventDefault();
    const m = modal(`<div class="mh"><h2>Mehr</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
      <nav class="nav mehr-nav">${NAV_GRUPPEN.map(([g, items]) => { const rest = items.filter(([k]) => !meineTabs().includes(k)); return rest.length ? (g ? `<div class="navg">${g}</div>` : '') + rest.map(([k, l]) => `<a href="#/${k}">${icon(k)}<span>${l}</span></a>`).join('') : ''; }).join('')}
      <a href="#" data-out>${icon('x')}<span>Abmelden</span></a></nav>
      <p class="muted" style="font-size:12.5px;margin-bottom:0">${esc(ME.user.name)} · v${esc(ME.version)}</p>`);
    $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
    $$('.nav a[href^="#/"]', m.el).forEach(a => a.addEventListener('click', m.close));
    $('[data-out]', m.el).onclick = ev => { ev.preventDefault(); m.close(); $('#logout').click(); };
  };
}

// ---------- Router ----------
const VIEWS = {};
async function route() {
  if (!ME) return;
  const [pfad, query = ''] = (location.hash || '#/dashboard').split('?');
  const [, name = 'dashboard', id] = pfad.split('/');
  const qp = new URLSearchParams(query);
  if (qp.get('ok')) setTimeout(() => toast(qp.get('ok')), 300);
  if (qp.get('fehler')) setTimeout(() => toast(qp.get('fehler'), true), 300);
  charts.forEach(c => c.destroy()); charts = [];
  $$('.modal-bg').forEach(m => m.remove());
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === name || (name === 'release' && a.dataset.nav === 'releases')));
  const mehr = $('#mehr'); if (mehr) mehr.classList.toggle('on', !meineTabs().includes(name) && name !== 'release');
  if (window.matchMedia('(max-width: 900px)').matches === false) { const on = $('.side a.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
  const view = $('#view');
  if (!view) return;
  view.innerHTML = '<p class="muted">Lädt …</p>';
  window.scrollTo(0, 0);
  try { await (VIEWS[name] || VIEWS.dashboard)(view, id); }
  catch (e) { view.innerHTML = `<div class="alert">${esc(e.message)}</div>`; }
}
window.addEventListener('hashchange', route);

// ---------- Formular-Modal ----------
function modal(html, { wide } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal${wide ? ' wide' : ''}">${html}</div>`;
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  const onKey = e => { if (e.key === 'Escape' && [...document.querySelectorAll('.modal-bg')].pop() === bg) { e.stopImmediatePropagation(); close(); } };
  document.addEventListener('keydown', onKey);
  function close() { bg.remove(); document.removeEventListener('keydown', onKey); }
  document.body.appendChild(bg);
  $$('[data-close]', bg).forEach(b => b.onclick = close);
  return { el: bg, close };
}

function fieldHtml(f, val) {
  const v = val ?? f.def ?? '';
  const ph = f.ph ? ` placeholder="${esc(f.ph)}"` : '';
  let inp;
  switch (f.type) {
    case 'textarea': inp = `<textarea name="${f.k}"${ph} rows="${f.rows || 4}">${esc(v)}</textarea>`; break;
    case 'select': inp = `<select name="${f.k}">${Object.entries(f.opts).map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`; break;
    case 'check': return `<label class="check"><input type="checkbox" name="${f.k}" value="1"${Number(v) ? ' checked' : ''}> ${esc(f.label)}</label>`;
    case 'range': inp = `<div style="display:flex;gap:10px;align-items:center"><input type="range" name="${f.k}" min="1" max="5" value="${esc(v || 3)}" oninput="this.nextElementSibling.textContent=this.value"><b style="width:14px">${esc(v || 3)}</b></div>`; break;
    case 'list': inp = `<input name="${f.k}" value="${esc(v)}" list="dl-${f.k}"${ph}><datalist id="dl-${f.k}">${f.opts.map(o => `<option value="${esc(o)}">`).join('')}</datalist>`; break;
    default: inp = `<input type="${f.type || 'text'}" name="${f.k}" value="${esc(v)}"${ph}${f.req ? ' required' : ''}>`;
  }
  return `<label>${esc(f.label)}${inp}${f.help ? `<small>${f.help}</small>` : ''}</label>`;
}

function formModal({ title, fields, values = {}, onSave, onDelete, wide, intro = '' }) {
  let html = '', buf = [];
  const flush = () => { if (buf.length) { html += `<div class="row${buf.length > 2 ? 3 : 2}">${buf.join('')}</div>`; buf = []; } };
  for (const f of fields) {
    if (f.half) { buf.push(fieldHtml(f, values[f.k])); if (buf.length === 3 || (buf.length === 2 && !f.third)) flush(); }
    else { flush(); html += fieldHtml(f, values[f.k]); }
  }
  flush();
  const m = modal(`<div class="mh"><h2>${esc(title)}</h2><button class="iconbtn" data-close>${icon('x')}</button></div>${intro}
    <form class="form">${html}
      <div class="mf"><div>${onDelete ? `<button type="button" class="btn ghost danger" data-del>${icon('trash')} Löschen</button>` : ''}</div>
      <div class="actions"><button type="button" class="btn ghost" data-close>Abbrechen</button><button class="btn primary">Speichern</button></div></div>
    </form>`, { wide });
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  const form = $('form', m.el);
  form.onsubmit = async e => {
    e.preventDefault();
    const data = {};
    for (const f of fields) {
      const el = form.elements[f.k];
      if (!el) continue;
      data[f.k] = f.type === 'check' ? (el.checked ? 1 : 0) : el.value;
    }
    const btn = $('button.primary', form); btn.disabled = true;
    try { await onSave(data, m); m.close(); } catch (err) { btn.disabled = false; }
  };
  if (onDelete) $('[data-del]', m.el).onclick = async () => {
    if (!confirm('Wirklich löschen?')) return;
    try { await onDelete(); m.close(); } catch (e) { }
  };
  setTimeout(() => form.querySelector('input,textarea,select')?.focus(), 50);
  return m;
}

// ---------- Diagramme ----------
function lineChart(canvas, datasets, opts = {}) {
  if (!window.Chart) { canvas.replaceWith(Object.assign(document.createElement('p'), { className: 'muted', textContent: 'Diagramm-Bibliothek nicht geladen.' })); return; }
  Chart.defaults.color = '#8a93ab';
  Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
  const c = new Chart(canvas, {
    type: opts.type || 'line',
    data: { labels: opts.labels, datasets: datasets.map(d => ({ tension: .3, pointRadius: 2.5, pointHoverRadius: 5, borderWidth: 2.2, spanGaps: true, ...d })) },
    options: {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'nearest', intersect: false },
      plugins: { legend: { display: datasets.length > 1, labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } },
        tooltip: { callbacks: { label: ctx => opts.prozent
          ? ` ${ctx.dataset.label}: ${ctx.parsed.y > 0 ? '+' : ''}${String(ctx.parsed.y).replace('.', ',')} % (${fmt(ctx.dataset.roh[ctx.dataIndex])})`
          : ` ${ctx.dataset.label}: ${fmt(ctx.parsed.y)}` } } },
      scales: {
        x: opts.labels ? { grid: { display: false } } : { type: 'category', grid: { display: false } },
        y: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { callback: v => opts.prozent ? (v > 0 ? '+' : '') + v + ' %' : fmt(v) }, beginAtZero: !!opts.zero },
        ...(opts.y2 ? { y2: { position: 'right', grid: { display: false }, ticks: { callback: v => fmt(v) } } } : {}),
      },
    },
  });
  charts.push(c);
  return c;
}

/** Baut aus Messpunkten Diagramm-Reihen mit gemeinsamer Datumsachse. */
function reihen(rows, kennzahlen) {
  const tage = [...new Set(rows.map(r => r.datum))].sort();
  const ds = [];
  for (const [p, k, pl, label] of kennzahlen) {
    const map = Object.fromEntries(rows.filter(r => r.plattform === p && r.kennzahl === k).map(r => [r.datum, Number(r.wert)]));
    if (!Object.keys(map).length) continue;
    ds.push({ label: `${pl} ${label}`, data: tage.map(d => map[d] ?? null), borderColor: PL_FARBE[p] || '#29e3ff', backgroundColor: PL_FARBE[p] || '#29e3ff' });
  }
  return { labels: tage.map(d => datum(d)), ds };
}

// =====================================================================
// Übersicht
// =====================================================================
VIEWS.dashboard = async view => {
  const d = await api('dashboard');
  const stunde = new Date().getHours();
  const gruss = stunde < 11 ? 'Guten Morgen' : stunde < 18 ? 'Hi' : 'Guten Abend';
  const syncFehler = Object.entries(d.sync.ergebnis || {}).filter(([, v]) => v && v.fehler);

  const kpis = d.kpis.length ? d.kpis.map(k => {
    const diff = k.vorher != null ? k.wert - k.vorher : null;
    return `<div class="kpi c-${k.plattform}">
      <div class="pl"><span class="dotp"></span>${esc(k.pl)} · ${esc(k.label)}</div>
      <div class="val">${fmt(k.wert)}</div>
      <div class="delta">${diff == null ? 'Stand ' + datum(k.datum) : `<span class="${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '+' : ''}${fmt(diff)}</span> seit ${datum(k.vorher_datum)}`}</div>
    </div>`;
  }).join('') : `<div class="empty" style="grid-column:1/-1">Noch keine Zahlen. <a href="#/zahlen">Erste Zahlen eintragen →</a></div>`;

  const nr = d.naechster_release;
  const relHtml = nr ? `<div class="hero compact">${nr.cover_url ? `<img src="${esc(nr.cover_url)}" alt="">` : '<div class="noimg"></div>'}
      <div><div class="muted" style="font-size:13px">Nächster Release</div><h2 style="margin:2px 0 4px">${esc(nr.titel)}</h2>
      <div class="muted" style="font-size:13px">${esc(nr.artists || '')}${nr.label ? ' · ' + esc(nr.label) : ''}</div>
      <div class="big-count" style="margin-top:6px">${tageBis(nr.datum) === 0 ? 'Heute! 🚀' : `${tageBis(nr.datum)} <small>Tage</small>`}</div>
      <div class="muted" style="font-size:12.5px">${datum(nr.datum, true)}</div>
      <a class="btn sm" style="margin-top:8px" href="#/release/${nr.id}">Release-Plan öffnen</a></div></div>`
    : `<div class="empty">Kein Release geplant. <a href="#/releases">Release anlegen →</a></div>`;

  const aufgaben = d.aufgaben.length ? `<ul class="list tasks">${d.aufgaben.map(t => {
    const tb = tageBis(t.faellig);
    return `<li><input type="checkbox" data-task="${t.id}"><div class="grow"><div class="t">${esc(t.titel)}</div><div class="s">${esc(t.release_titel)}${t.person ? ' · ' + esc(t.person) : ''}</div></div>
      <span class="date-chip ${tb < 0 ? 'over' : tb === 0 ? 'today' : ''}">${tb < 0 ? 'überfällig' : tb === 0 ? 'heute' : kurz(t.faellig)}</span></li>`;
  }).join('')}</ul>` : '<div class="empty">Keine fälligen Release-Aufgaben 👌</div>';

  const posts = d.posts.length ? `<ul class="list">${d.posts.map(p => {
    const tb = tageBis(p.datum);
    return `<li style="cursor:pointer" data-post="${p.id}"><span class="dotp" style="--c:${PL_FARBE[p.plattform] || '#8a93ab'}"></span><div class="grow"><div class="t">${esc(p.titel)}</div>
      <div class="s">${[PLATTFORMEN[p.plattform] || p.plattform, STATUS_NAME[p.status] || p.status, p.person].filter(Boolean).map(esc).join(' · ')}</div></div>
      <span class="date-chip ${tb < 0 ? 'over' : tb === 0 ? 'today' : ''}">${tb < 0 ? 'überfällig' : tb === 0 ? 'heute' : kurz(p.datum)}</span></li>`;
  }).join('')}</ul>` : '<div class="empty">Diese Woche ist nichts geplant. <a href="#/content">Content planen →</a></div>';

  const ideen = d.ideen.length ? `<ul class="list">${d.ideen.map(i => `<li><span class="badge acc">${i.wirkung * 2 - i.aufwand}</span><div class="grow"><div class="t">${esc(i.titel)}</div><div class="s">${esc(i.format || '')}</div></div></li>`).join('')}</ul>` : '<div class="empty">Ideen-Pool ist leer.</div>';

  const klicks = d.klicks.length ? `<ul class="list">${d.klicks.map(k => `<li><div class="grow"><div class="t">${esc(k.titel)}</div><div class="s">/l/${esc(k.slug)}</div></div><b>${fmt(k.klicks)}</b> <span class="muted" style="font-size:12px">Klicks</span></li>`).join('')}</ul>` : '<div class="empty">Noch keine Klicks. <a href="#/links">Smart Link anlegen →</a></div>';

  view.innerHTML = `
  <div class="head"><div><h1>${gruss}, ${esc(ME.user.name.split(' ')[0])} 👋</h1>
    <p>${d.artist?.name ? esc(d.artist.name) + ' · ' : ''}${d.online30} Posts in den letzten 30 Tagen · ${fmt(d.fans)} Fans im Verteiler · ${fmt(d.downloads)} Downloads</p></div>
    <div class="actions"><button class="btn" id="syncBtn">${icon('sync')} Abgleichen</button><a class="btn primary" href="#/zahlen">${icon('plus')} Zahlen eintragen</a></div></div>
  ${d.zahlen_alt != null && d.zahlen_alt >= 7 ? `<div class="note" style="margin-bottom:16px">Die letzten Zahlen sind ${d.zahlen_alt} Tage alt – kurz aus Spotify for Artists & Co. nachtragen, dann stimmt die Kurve. <a href="#/zahlen">Jetzt eintragen →</a></div>` : ''}
  ${syncFehler.length ? `<div class="alert" style="margin-bottom:16px">${syncFehler.map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v.fehler)}`).join('<br>')} <a href="#/einstellungen">Einstellungen prüfen</a></div>` : ''}
  ${dashExtras(d)}
  <div class="grid g-auto" style="margin-bottom:16px">${kpis}</div>
  <div class="grid g3" style="margin-bottom:16px">
    <div class="panel span2"><div class="ph"><h2>Wachstum</h2><span class="muted" style="font-size:12.5px">Follower & Abos · Veränderung in % seit Beginn</span></div><div style="height:260px"><canvas id="cGrowth"></canvas></div></div>
    <div class="panel"><h2>Hörer → Follower</h2>
      ${d.conversion != null ? `<div class="big-count">${String(d.conversion).replace('.', ',')} %</div>
      <p class="muted" style="font-size:13.5px">Anteil der monatlichen Spotify-Hörer, die Ozee auch folgen. Jeder Smart Link, jede Bio und jeder Download-Gate-Klick soll diese Zahl nach oben drücken.</p>`
      : '<p class="muted">Trag monatliche Hörer und Follower von Spotify ein – dann siehst du hier, wie gut Hörer zu Fans werden.</p>'}
      <hr><h3>Smart Links · 30 Tage</h3>${klicks}</div>
  </div>
  <div class="grid g3">
    <div class="panel">${relHtml}<hr><h3>Fällige Release-Aufgaben</h3>${aufgaben}</div>
    <div class="panel"><div class="ph"><h2>Diese Woche</h2><a class="btn sm" href="#/content">Plan</a></div>${posts}</div>
    <div class="panel"><div class="ph"><h2>Top-Ideen</h2><a class="btn sm" href="#/ideen">Pool</a></div>${ideen}</div>
  </div>`;

  // Prozentuales Wachstum seit dem ersten Wert – so sind kleine und große Kanäle vergleichbar
  const r = reihen(d.verlauf, ME.kennzahlen.filter(k => ['follower', 'abonnenten'].includes(k[1])));
  r.ds.forEach(ds => {
    const start = ds.data.find(v => v != null);
    ds.roh = ds.data;
    ds.data = ds.data.map(v => v == null || !start ? null : Math.round((v / start - 1) * 1000) / 10);
  });
  if (r.ds.length) lineChart($('#cGrowth'), r.ds, { labels: r.labels, prozent: true });
  else $('#cGrowth').parentElement.innerHTML = '<div class="empty" style="height:100%;display:grid;place-items:center">Sobald ein paar Zahlen da sind, erscheint hier die Kurve.</div>';

  dashBind(view, d);
  $('#syncBtn').onclick = async e => {
    e.target.disabled = true; toast('Gleiche mit Spotify/YouTube ab …');
    try {
      const res = await api('sync_all', {});
      const keys = Object.keys(res.ergebnis);
      toast(keys.length ? 'Abgleich fertig' : 'Nichts eingerichtet – siehe Einstellungen');
      route();
    } catch (err) { e.target.disabled = false; }
  };
  $$('[data-task]', view).forEach(cb => cb.onchange = async () => { await api('task_save', { id: cb.dataset.task, erledigt: cb.checked ? 1 : 0 }); cb.closest('li').classList.toggle('done', cb.checked); });
  $$('[data-post]', view).forEach(li => li.onclick = async () => {
    const { rows } = await api('posts_list');
    postForm(rows.find(p => String(p.id) === li.dataset.post), route);
  });
};

// =====================================================================
// Zahlen
// =====================================================================
VIEWS.zahlen = async view => {
  const { rows } = await api('metrics_list');
  const letzte = {};
  for (const r of rows) { const key = r.plattform + '.' + r.kennzahl; if (!letzte[key]) letzte[key] = r; }
  const manuell = ME.kennzahlen;
  const grp = {};
  manuell.forEach(k => (grp[k[0]] = grp[k[0]] || []).push(k));

  view.innerHTML = `
  <div class="head"><div><h1>Zahlen</h1><p>Einmal pro Woche eintragen (z. B. montags). YouTube kommt automatisch, wenn der API-Schlüssel hinterlegt ist.</p></div></div>
  <div class="grid g3">
    <div class="panel">
      <h2>Neue Zahlen</h2>
      <form class="form" id="mForm">
        <label>Datum <input type="date" name="datum" value="${heute()}"></label>
        ${Object.entries(grp).map(([p, ks]) => `<fieldset><legend><span class="dotp" style="--c:${PL_FARBE[p]}"></span> ${esc(ks[0][2])}</legend>
          ${ks.map(([pp, k, , label]) => { const l = letzte[pp + '.' + k]; return `<label>${esc(label)}<input inputmode="numeric" name="${pp}.${k}" placeholder="${l ? 'zuletzt ' + fmt(l.wert) : ''}">${l && l.quelle === 'auto' ? '<small>wird automatisch geholt</small>' : ''}</label>`; }).join('')}
        </fieldset>`).join('')}
        <button class="btn primary">Speichern</button>
        <p class="muted" style="font-size:12.5px;margin:0">Wo finde ich die Zahlen? Spotify: <a href="https://artists.spotify.com" target="_blank" rel="noopener">Spotify for Artists</a> → Publikum. TikTok/Instagram: Profil. SoundCloud: Insights.</p>
      </form>
    </div>
    <div class="panel span2">
      <div class="ph"><h2>Verlauf</h2><div class="seg" id="plSeg">${Object.keys(grp).map((p, i) => `<button data-p="${p}" class="${i === 0 ? 'on' : ''}">${esc(grp[p][0][2])}</button>`).join('')}</div></div>
      <div style="height:300px"><canvas id="cM"></canvas></div>
      <hr>
      <h3>Alle Einträge</h3>
      <div class="tbl-wrap" style="max-height:420px;overflow:auto"><table class="tbl"><thead><tr><th>Datum</th><th>Plattform</th><th>Kennzahl</th><th class="num">Wert</th><th>Quelle</th><th></th></tr></thead>
      <tbody>${rows.length ? rows.map(r => { const k = manuell.find(x => x[0] === r.plattform && x[1] === r.kennzahl); return `<tr><td>${datum(r.datum)}</td><td>${esc(k ? k[2] : r.plattform)}</td><td>${esc(k ? k[3] : r.kennzahl)}</td><td class="num">${fmt(r.wert)}</td><td><span class="badge ${r.quelle === 'auto' ? 'acc' : ''}">${esc(r.quelle)}</span></td><td><button class="iconbtn" data-del="${r.id}" title="Löschen">${icon('trash')}</button></td></tr>`; }).join('') : '<tr><td colspan="6" class="muted">Noch keine Einträge.</td></tr>'}</tbody></table></div>
    </div>
  </div>`;

  const zeichne = p => {
    charts.forEach(c => c.destroy()); charts = [];
    const ks = grp[p];
    const r = reihen(rows.filter(x => x.plattform === p).slice().reverse(), ks);
    if (!r.ds.length) { $('#cM').style.display = 'none'; return; }
    $('#cM').style.display = '';
    // Große Zahlen (z. B. Aufrufe) auf zweite Achse, damit Follower nicht platt gedrückt werden
    const max = r.ds.map(d => Math.max(...d.data.filter(v => v != null)));
    const gross = Math.max(...max);
    r.ds.forEach((d, i) => { if (r.ds.length > 1 && max[i] > gross / 8 && max[i] !== Math.min(...max)) d.yAxisID = 'y2'; });
    lineChart($('#cM'), r.ds, { labels: r.labels, y2: r.ds.some(d => d.yAxisID === 'y2') });
  };
  zeichne(Object.keys(grp)[0]);
  $$('#plSeg button').forEach(b => b.onclick = () => { $$('#plSeg button').forEach(x => x.classList.remove('on')); b.classList.add('on'); zeichne(b.dataset.p); });

  $('#mForm').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target), werte = {};
    for (const [k, v] of fd.entries()) if (k !== 'datum' && v.trim()) werte[k] = v.trim();
    if (!Object.keys(werte).length) return toast('Keine Zahl eingetragen', true);
    const r = await api('metrics_save', { datum: fd.get('datum'), werte });
    toast(`${r.gespeichert} Werte gespeichert`);
    route();
  };
  $$('[data-del]', view).forEach(b => b.onclick = async () => { if (!confirm('Eintrag löschen?')) return; await api('metric_delete', { id: b.dataset.del }); route(); });
};

// =====================================================================
// Releases
// =====================================================================
function releaseForm(r = {}, after) {
  formModal({
    title: r.id ? 'Release bearbeiten' : 'Neuer Release',
    values: { status: 'geplant', typ: 'single', art: 'eigen', website: 'auto', checkliste: 1, artists: ME.kuenstler, ...r },
    fields: [
      { k: 'titel', label: 'Titel', req: true },
      { k: 'artists', label: 'Artists', half: true }, { k: 'label', label: 'Label', half: true, type: 'list', opts: ['Revealed Recordings', 'Interplay Records', 'Stardust Records', 'Eigenrelease'] },
      { k: 'datum', label: 'Release-Datum', type: 'date', half: true, third: true },
      { k: 'typ', label: 'Typ', type: 'select', opts: { single: 'Single', ep: 'EP', album: 'Album', remix: 'Remix', 'feature/remix': 'Feature/Remix' }, half: true, third: true },
      { k: 'status', label: 'Status', type: 'select', opts: REL_STATUS, half: true, third: true },
      { k: 'art', label: 'Art', type: 'select', opts: { eigen: 'Eigener Release (Single, EP, Album)', erscheint_in: 'Erscheint in – Feature, Remix für andere, Compilation' }, half: true },
      { k: 'website', label: 'Auf ozeemusic.com', type: 'select', opts: { auto: 'Ab Release-Tag zeigen', ankuendigen: 'Schon vorher ankündigen (Pre-Save)', nein: 'Nicht zeigen' }, half: true },
      { k: 'cover_url', label: 'Cover-Bild (Link)', type: 'url', ph: 'https://…', help: 'Wird nach dem Release automatisch von Spotify übernommen.' },
      { k: 'spotify_url', label: 'Spotify-Link', type: 'url', ph: 'https://open.spotify.com/…', half: true },
      { k: 'soundcloud_url', label: 'SoundCloud-Link', type: 'url', ph: 'https://soundcloud.com/…', half: true },
      { k: 'notizen', label: 'Notizen', type: 'textarea', rows: 3, ph: 'Pitch-Text, Stimmung, Referenzen, Kollaborateure …' },
      ...(r.id ? [] : [{ k: 'checkliste', label: 'Promo-Checkliste automatisch anlegen (aus Einstellungen)', type: 'check' }]),
    ],
    onSave: async data => { const res = await api('release_save', { ...data, id: r.id }); toast('Gespeichert'); after ? after(res) : route(); },
    onDelete: r.id ? async () => { await api('release_delete', { id: r.id }); location.hash = '#/releases'; } : null,
  });
}

VIEWS.releases = async view => {
  const { rows, spotify_sync } = await api('releases_list');
  const eigene = rows.filter(r => r.art !== 'erscheint_in'), fremde = rows.filter(r => r.art === 'erscheint_in');
  const kommend = eigene.filter(r => !r.datum || r.datum >= heute() || r.status !== 'veröffentlicht');
  const draussen = eigene.filter(r => !kommend.includes(r));
  const fremdKommend = fremde.filter(r => r.datum && r.datum >= heute());
  let relFilter = sessionStorage.getItem('ozRelF') || 'eigen';
  const karte = r => {
    const p = r.aufgaben ? Math.round(r.erledigt / r.aufgaben * 100) : null;
    return `<div class="rel" data-id="${r.id}"><div class="art">${r.cover_url ? `<img src="${esc(r.cover_url)}" alt="" loading="lazy">` : esc((r.titel || '?')[0])}</div>
      <div class="info"><div class="t">${esc(r.titel)}</div><div class="s">${esc(r.artists || '')}</div>
      <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><span class="badge ${r.status === 'veröffentlicht' ? 'good' : r.datum && r.datum >= heute() ? 'acc' : ''}">${r.datum ? datum(r.datum) : 'ohne Datum'}</span>${r.typ ? `<span class="badge">${esc(r.typ)}</span>` : ''}${r.link_slug ? '<span class="badge pink">Link</span>' : ''}</div>
      ${p != null ? `<div class="progress" title="${r.erledigt}/${r.aufgaben} Aufgaben"><i style="width:${p}%"></i></div>` : ''}</div></div>`;
  };
  view.innerHTML = `
  <div class="head"><div><h1>Releases</h1><p>Geplante Releases mit Promo-Fahrplan · Diskografie kommt automatisch von Spotify${spotify_sync ? ' (zuletzt ' + esc(spotify_sync.slice(0, 16)) + ')' : ''}.</p></div>
    <div class="actions"><button class="btn" id="spSync">${icon('sync')} Von Spotify holen</button><button class="btn primary" id="neu">${icon('plus')} Release planen</button></div></div>
  <h2>In Planung & kommend</h2>
  ${kommend.length ? `<div class="rel-grid">${kommend.map(karte).join('')}</div>` : '<div class="empty">Nichts in Planung. Leg den nächsten Release an – die Promo-Checkliste kommt automatisch mit.</div>'}
  ${fremdKommend.length ? `<h3 style="margin-top:18px" class="muted">Bald erscheint auch …</h3><div class="rel-grid klein">${fremdKommend.map(karte).join('')}</div>` : ''}
  <div class="ph" style="margin-top:30px"><h2>Diskografie</h2><div class="seg" id="relSeg"><button data-f="eigen">Eigene Releases (${draussen.length})</button><button data-f="fremd">Erscheint in (${fremde.length - fremdKommend.length})</button></div></div>
  <p class="muted" style="font-size:13px;margin-top:-4px" id="relHint"></p>
  <div id="relListe"></div>`;
  const listeZeigen = () => {
    $$('#relSeg button').forEach(b => b.classList.toggle('on', b.dataset.f === relFilter));
    const xs = relFilter === 'eigen' ? draussen : fremde.filter(r => !fremdKommend.includes(r));
    $('#relHint').textContent = relFilter === 'eigen' ? 'Deine Singles, EPs und Alben.' : 'Features, Remixe für andere Artists und Compilations, auf denen du vertreten bist.';
    $('#relListe').innerHTML = xs.length ? `<div class="rel-grid ${relFilter === 'fremd' ? 'klein' : ''}">${xs.map(karte).join('')}</div>` : `<div class="empty">${relFilter === 'eigen' ? 'Noch leer. Spotify in den Einstellungen verbinden und „Von Spotify holen“ klicken.' : 'Nichts gefunden – Spotify ordnet Features & Compilations automatisch hier ein.'}</div>`;
    $$('#relListe .rel').forEach(el => el.onclick = () => location.hash = '#/release/' + el.dataset.id);
  };
  $$('#relSeg button').forEach(b => b.onclick = () => { relFilter = b.dataset.f; sessionStorage.setItem('ozRelF', relFilter); listeZeigen(); });
  listeZeigen();
  $('#neu').onclick = () => releaseForm({}, res => location.hash = '#/release/' + res.id);
  $$('.rel', view).forEach(el => el.onclick = () => location.hash = '#/release/' + el.dataset.id);
  $('#spSync').onclick = async e => {
    e.currentTarget.disabled = true; toast('Hole Diskografie von Spotify …');
    try { const r = await api('spotify_sync', {}); toast(`${r.gesamt} Releases abgeglichen, ${r.neu} neu`); route(); } catch (err) { e.currentTarget && (e.currentTarget.disabled = false); }
  };
};

VIEWS.release = async (view, id) => {
  const r = await api('release_get', null, { qs: '&id=' + encodeURIComponent(id) });
  const tb = r.datum ? tageBis(r.datum) : null;
  const done = r.tasks.filter(t => +t.erledigt).length;
  view.innerHTML = `
  <div class="head"><div><a href="#/releases" class="muted" style="font-size:13px">← Releases</a></div>
    <div class="actions"><button class="btn" id="edit">${icon('edit')} Bearbeiten</button>
    ${r.link ? `<a class="btn" href="#/links">${icon('links')} Smart Link: /l/${esc(r.link.slug)}</a>` : `<button class="btn primary" id="mkLink">${icon('links')} Smart Link anlegen</button>`}</div></div>
  <div class="panel" style="margin-bottom:16px"><div class="hero" style="grid-template-columns:160px 1fr">
    ${r.cover_url ? `<img src="${esc(r.cover_url)}" alt="" style="width:160px;height:160px">` : '<div class="noimg" style="width:160px;height:160px"></div>'}
    <div><span class="badge ${r.status === 'veröffentlicht' ? 'good' : 'acc'}">${esc(REL_STATUS[r.status] || r.status)}</span>${r.art === 'erscheint_in' ? ' <span class="badge">Erscheint in</span>' : ''}
      <h1 style="margin:8px 0 4px">${esc(r.titel)}</h1>
      <div class="muted">${esc(r.artists || '')}${r.label ? ' · ' + esc(r.label) : ''}${r.typ ? ' · ' + esc(r.typ) : ''}</div>
      <div class="big-count" style="margin-top:10px">${r.datum ? (tb > 0 ? `${tb} <small>Tage bis ${datum(r.datum, true)}</small>` : tb === 0 ? 'Heute ist Release-Tag 🚀' : `<small>erschienen am ${datum(r.datum, true)}</small>`) : '<small>noch kein Datum</small>'}</div>
      <div class="actions" style="margin-top:8px">${r.spotify_url ? `<a href="${esc(r.spotify_url)}" target="_blank" rel="noopener" class="btn sm">${icon('ext')} Spotify</a>` : ''}${r.soundcloud_url ? `<a href="${esc(r.soundcloud_url)}" target="_blank" rel="noopener" class="btn sm">${icon('ext')} SoundCloud</a>` : ''}
        ${r.soundcloud ? `<span class="muted" style="font-size:13px">SoundCloud: ▶ ${fmt(r.soundcloud.views)} · ♥ ${fmt(r.soundcloud.likes)} · 💬 ${fmt(r.soundcloud.kommentare)} · ↻ ${fmt(r.soundcloud.shares)}</span>` : ''}</div>
      ${r.notizen ? `<p style="white-space:pre-wrap;margin-top:12px">${esc(r.notizen)}</p>` : ''}
    </div></div></div>
  <div id="relExtras"></div>
  <div class="grid g3">
    <div class="panel span2"><div class="ph"><h2>Promo-Fahrplan <span class="muted" style="font-size:14px;font-weight:400">${done}/${r.tasks.length} erledigt</span></h2><button class="btn sm" id="addTask">${icon('plus')} Aufgabe</button></div>
      ${r.tasks.length ? `<div class="progress" style="margin:0 0 10px"><i style="width:${r.tasks.length ? done / r.tasks.length * 100 : 0}%"></i></div>` : ''}
      ${!r.datum && r.tasks.length ? '<div class="note">Gib dem Release ein Datum, dann bekommt jede Aufgabe ein Fälligkeitsdatum.</div>' : ''}
      <ul class="list tasks">${r.tasks.map(t => {
        const f = r.datum ? addDays(r.datum, +t.offset_tage) : null, ft = f ? tageBis(f) : null;
        return `<li class="${+t.erledigt ? 'done' : ''}"><input type="checkbox" data-t="${t.id}" ${+t.erledigt ? 'checked' : ''}>
        <span class="timeline-day">${+t.offset_tage === 0 ? 'Release' : (t.offset_tage > 0 ? '+' : '') + t.offset_tage + ' T'}</span>
        <div class="grow"><div class="t">${esc(t.titel)}</div><div class="s">${f ? kurz(f) : ''}${t.person ? ' · ' + esc(t.person) : ''}</div></div>
        ${f && !+t.erledigt && ft <= 0 ? `<span class="date-chip ${ft < 0 ? 'over' : 'today'}">${ft < 0 ? 'überfällig' : 'heute'}</span>` : ''}
        <select data-person="${t.id}" style="width:auto;padding:4px 6px;font-size:12.5px"><option value="">–</option>${ME.personen.map(p => `<option ${p === t.person ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
        <button class="iconbtn" data-tdel="${t.id}" title="Löschen">${icon('trash')}</button></li>`;
      }).join('') || '<li class="muted">Noch keine Aufgaben.</li>'}</ul></div>
    <div class="panel"><div class="ph"><h2>Content dazu</h2><button class="btn sm" id="addPost">${icon('plus')} Post</button></div>
      ${r.posts.length ? `<ul class="list">${r.posts.map(p => `<li><span class="dotp" style="--c:${PL_FARBE[p.plattform] || '#8a93ab'}"></span><div class="grow"><div class="t">${esc(p.titel)}</div><div class="s">${[PLATTFORMEN[p.plattform], STATUS_NAME[p.status] || p.status].filter(Boolean).map(esc).join(' · ')}</div></div><span class="date-chip">${p.datum ? kurz(p.datum) : '–'}</span></li>`).join('')}</ul>` : '<div class="empty">Noch keine Posts für diesen Release.</div>'}
      <a class="btn sm" href="#/playlists/${r.id}" style="margin-top:12px">${icon('playlists')} Playlists für diesen Release</a>
      ${r.pitch_stand && r.pitch_stand.length ? `<p class="muted" style="font-size:12.5px">${r.pitch_stand.map(x => `${x.n} ${esc(PITCH_STATUS[x.status] || x.status)}`).join(' · ')}</p>` : ''}
    </div>
  </div>`;
  $('#edit').onclick = () => releaseForm(r);
  $$('[data-t]', view).forEach(cb => cb.onchange = async () => { await api('task_save', { id: cb.dataset.t, erledigt: cb.checked ? 1 : 0 }); route(); });
  $$('[data-person]', view).forEach(s => s.onchange = () => api('task_save', { id: s.dataset.person, person: s.value }).then(() => toast('Zugeteilt')));
  $$('[data-tdel]', view).forEach(b => b.onclick = async () => { await api('task_delete', { id: b.dataset.tdel }); route(); });
  $('#addTask').onclick = () => formModal({
    title: 'Aufgabe hinzufügen', values: { offset_tage: 0 },
    fields: [{ k: 'titel', label: 'Aufgabe', req: true }, { k: 'offset_tage', label: 'Tage relativ zum Release (−7 = eine Woche vorher)', type: 'number', half: true }, { k: 'person', label: 'Zuständig', type: 'select', opts: { '': '–', ...Object.fromEntries(ME.personen.map(p => [p, p])) }, half: true }],
    onSave: async d => { await api('task_save', { ...d, release_id: r.id }); route(); },
  });
  $('#addPost').onclick = () => postForm({ release_id: r.id, titel: r.titel + ' – ', datum: r.datum }, route);
  releaseExtras(view, r);
  if (false) $('#teaserPack').onclick = async () => {
    if (!r.datum) return toast('Erst ein Release-Datum setzen', true);
    const plan = [[-14, 'Teaser 1: Drop-Snippet', 'Drop-Teaser', 'tiktok'], [-7, 'Teaser 2: „Soll ich das droppen?“', '„Soll ich das droppen?“', 'tiktok'], [-1, 'Countdown-Story', 'Story / Countdown', 'instagram'], [0, 'Release-Post', 'Release-Post', 'alle'], [3, 'Behind the Scenes / Vorher-Nachher', 'Sound-Reveal Vorher/Nachher', 'tiktok']];
    for (const [o, t, f, p] of plan) await api('post_save', { titel: `${r.titel}: ${t}`, format: f, plattform: p, datum: addDays(r.datum, o), status: 'idee', release_id: r.id });
    toast('5 Posts im Content-Plan angelegt'); route();
  };
  const mk = $('#mkLink');
  if (mk) mk.onclick = () => linkForm({ titel: r.titel, untertitel: r.artists || ME.kuenstler, release_id: r.id, cover_url: r.cover_url, slug: '',
    ziele: [{ key: r.datum > heute() ? 'presave' : 'spotify', label: '', url: r.spotify_url || '' }, { key: 'apple', label: '', url: '' }, { key: 'youtube', label: '', url: '' }, { key: 'beatport', label: '', url: '' }] }, route);
};

// =====================================================================
// Content-Plan
// =====================================================================
async function postForm(p = {}, after) {
  const [{ rows: rels }, st] = await Promise.all([api('releases_list'), api('settings_get')]);
  const relOpts = { '': '– kein Release –', ...Object.fromEntries(rels.filter(r => !r.datum || r.datum >= addDays(heute(), -90)).map(r => [r.id, r.titel + (r.datum ? ' (' + datum(r.datum) + ')' : '')])) };
  if (p.release_id && !relOpts[p.release_id]) relOpts[p.release_id] = p.release_titel || 'Release #' + p.release_id;
  const hashtagSets = (st.settings.hashtags || '').split('\n').filter(Boolean);
  let check = {}; try { check = JSON.parse(p.checkliste || '{}') || {}; } catch (e) { check = {}; }
  const vOpts = '<option value="">– frei –</option>' + Object.entries(SAEULEN).map(([k, sa]) => `<optgroup label="${sa.emoji} ${sa.name}">${VORLAGEN.filter(v => v.saeule === k).map(v => `<option value="${v.id}" ${v.id === p.vorlage ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</optgroup>`).join('');
  const val = k => esc(p[k] ?? '');
  const m = modal(`<div class="mh"><h2>${p.id ? 'Post bearbeiten' : 'Neuer Post'}</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
  <form class="form postform">
    <div class="pf-grid">
      <div class="pf-main">
        <label>Format-Vorlage<select name="vorlage">${vOpts}</select><small>Füllt Hook, Ablauf und Caption vor – du musst nur noch filmen.</small></label>
        <label>Worum geht's?<input name="titel" required value="${val('titel')}" placeholder="z. B. Vorher/Nachher vom Skyline-Lead"></label>
        <div class="row3">
          <label>Plattform<select name="plattform">${Object.entries(PLATTFORMEN).map(([k, l]) => `<option value="${k}" ${k === (p.plattform || 'tiktok') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Status<select name="status">${STATUS.map(([k, l]) => `<option value="${k}" ${k === (p.status || 'idee') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Datum<input type="date" name="datum" value="${val('datum')}"></label>
        </div>
        <div class="row3">
          <label>Säule<select name="saeule"><option value="">–</option>${Object.entries(SAEULEN).map(([k, sa]) => `<option value="${k}" ${k === p.saeule ? 'selected' : ''}>${sa.emoji} ${sa.name}</option>`).join('')}</select></label>
          <label>Zuständig<input name="person" list="dl-pers" value="${esc(p.person ?? ME.user.name)}"><datalist id="dl-pers">${ME.personen.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
          <label>Release<select name="release_id">${Object.entries(relOpts).map(([k, l]) => `<option value="${k}" ${String(k) === String(p.release_id || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        </div>
        <label>Format (frei)<input name="format" list="dl-format" value="${val('format')}"><datalist id="dl-format">${FORMATE.map(o => `<option value="${esc(o)}">`).join('')}</datalist></label>
        <label>Hook (erste 2 Sekunden)<textarea name="hook" rows="2" placeholder="Wird aus der Vorlage vorgeschlagen">${val('hook')}</textarea><div class="chips" id="hookChips"></div></label>
        <label>Caption & Hashtags<textarea name="caption" rows="5">${val('caption')}</textarea>
          <div class="chips"><button type="button" class="chip-btn" data-cap="tiktok">✨ Caption TikTok</button><button type="button" class="chip-btn" data-cap="instagram">✨ Caption Instagram</button><button type="button" class="chip-btn" data-tags>#️⃣ Hashtags</button>${hashtagSets.map((h, i) => `<button type="button" class="chip-btn" data-ht="${i}">Set ${i + 1}</button>`).join('')}</div></label>
        <label>Notizen / Shotlist<textarea name="notizen" rows="3">${val('notizen')}</textarea></label>
        <details ${p.status === 'online' ? 'open' : ''}><summary>Nach dem Posten: Link & Zahlen</summary>
          <div class="form" style="margin-top:10px">
            <label>Link zum Post<input type="url" name="url" value="${val('url')}" placeholder="https://www.tiktok.com/@…"><small>Mit Instagram/TikTok verbunden? Dann kommen die Zahlen automatisch, sobald der Link hier steht.</small></label>
            <div class="row3">${['views', 'likes', 'kommentare'].map(k => `<label>${{ views: 'Aufrufe', likes: 'Likes', kommentare: 'Kommentare' }[k]}<input inputmode="numeric" name="${k}" value="${val(k)}"></label>`).join('')}</div>
            <div class="row2">${['shares', 'saves'].map(k => `<label>${{ shares: 'Geteilt', saves: 'Gespeichert' }[k]}<input inputmode="numeric" name="${k}" value="${val(k)}"></label>`).join('')}</div>
          </div></details>
      </div>
      <aside class="pf-help" id="pfHelp"></aside>
    </div>
    <div class="mf"><div>${p.id ? `<button type="button" class="btn ghost danger" data-del>${icon('trash')} Löschen</button>` : ''}</div>
      <div class="actions"><button type="button" class="btn ghost" data-close>Abbrechen</button><button class="btn primary">Speichern</button></div></div>
  </form>`, { wide: true });
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  const f = $('form', m.el);
  const ctx = () => {
    const r = rels.find(x => String(x.id) === f.release_id.value);
    return { titel: r?.titel, label: r?.label, datum: r?.datum, tage: r?.datum ? tageBis(r.datum) : undefined, thema: p.thema || zufall(THEMEN), genre: ME.dna?.genre };
  };
  const hilfe = (vorbelegen) => {
    const v = VORLAGE[f.vorlage.value];
    const help = $('#pfHelp', m.el);
    if (!v) { help.innerHTML = `<div class="help-empty">${icon('vorlagen')}<p>Wähl eine <b>Format-Vorlage</b> – dann bekommst du hier Hooks, Ablauf und Tipps.</p><button type="button" class="btn sm" id="zufallV">🎲 Überrasch mich</button></div>`; $('#zufallV', help).onclick = () => { f.vorlage.value = zufall(VORLAGEN.filter(x => !x.story)).id; hilfe(true); }; $('#hookChips', m.el).innerHTML = ''; return; }
    const c = ctx();
    if (vorbelegen) {
      if (!f.titel.value || f.titel.dataset.auto) { f.titel.value = v.name + (c.titel && v.release ? ': ' + c.titel : ''); f.titel.dataset.auto = '1'; }
      f.saeule.value = v.saeule; f.format.value = v.name;
      if (!f.hook.value || f.hook.dataset.auto) { f.hook.value = fuellen(v.hooks[0], c); f.hook.dataset.auto = '1'; }
      if (!f.caption.value || f.caption.dataset.auto) { f.caption.value = GEN.caption(v, c, f.plattform.value); f.caption.dataset.auto = '1'; }
      if (!v.plattformen.includes(f.plattform.value) && !v.plattformen.includes('alle')) f.plattform.value = v.plattformen[0];
    }
    $('#hookChips', m.el).innerHTML = v.hooks.map((h, i) => `<button type="button" class="chip-btn" data-hook="${i}">${esc(fuellen(h, c))}</button>`).join('');
    $$('[data-hook]', m.el).forEach(b => b.onclick = () => { f.hook.value = b.textContent; f.hook.dataset.auto = ''; });
    help.innerHTML = `<div class="help-head"><span class="saeule-dot" style="--c:${SAEULEN[v.saeule].farbe}"></span>${SAEULEN[v.saeule].emoji} ${SAEULEN[v.saeule].name}</div>
      <h3>${esc(v.name)}</h3><p class="muted" style="font-size:13px">${esc(v.warum)}</p>
      <div class="help-meta"><span>⏱ ${esc(v.dauer)}</span><span>Wirkung ${meter(v.wirkung)}</span><span>Aufwand ${meter(v.aufwand, 'eff')}</span></div>
      <h4>Ablauf zum Abhaken</h4>
      <ul class="shotlist">${v.shots.map((s, i) => `<li><label><input type="checkbox" data-shot="${i}" ${check[i] ? 'checked' : ''}><span>${esc(fuellen(s, c))}</span></label></li>`).join('')}</ul>
      ${v.cta ? `<h4>Call to Action</h4><p class="cta">${esc(fuellen(v.cta, c))}</p>` : ''}
      ${v.tipps ? `<h4>Tipp</h4><p class="muted" style="font-size:13px">${esc(v.tipps)}</p>` : ''}
      <div class="actions" style="margin-top:12px"><button type="button" class="btn sm" id="skriptBtn">📄 Skript kopieren</button>${kiKnoepfe('kiSkript')}</div>`;
    $$('[data-shot]', help).forEach(cb => cb.onchange = () => { check[cb.dataset.shot] = cb.checked; });
    $('#skriptBtn', help).onclick = () => copy(GEN.skript(v, { ...c, hook: f.hook.value }), 'Skript kopiert');
    kiVerdrahten(help, 'kiSkript', () => `Schreib ein Reel/TikTok-Skript im Format „${v.name}“ (${v.dauer}). Idee: ${v.warum}\nThema: ${f.titel.value}${c.titel ? `\nRelease: „${c.titel}“ (${c.label || ''}), erscheint ${c.datum || 'bald'}` : ''}\nPlattform: ${PLATTFORMEN[f.plattform.value]}\n\nGib aus: 3 alternative Hooks (Text im Bild, max. 8 Wörter, Englisch), Ablauf mit Sekunden-Angaben, Text-Overlays, Caption (Englisch, 1–3 Sätze + CTA) und 5 Hashtags.`, txt => { f.notizen.value = (f.notizen.value ? f.notizen.value + '\n\n' : '') + txt; });
  };
  f.vorlage.onchange = () => hilfe(true);
  f.release_id.onchange = () => hilfe(false);
  $$('[data-cap]', m.el).forEach(b => b.onclick = () => { const v = VORLAGE[f.vorlage.value] || VORLAGE.tipp_30s; f.caption.value = GEN.caption(v, ctx(), b.dataset.cap); });
  $('[data-tags]', m.el).onclick = () => { f.caption.value = (f.caption.value.replace(/(\s#\S+)+\s*$/, '').trim() + '\n\n' + GEN.hashtags(f.saeule.value || 'producer', f.plattform.value)).trim(); };
  $$('[data-ht]', m.el).forEach(a => a.onclick = () => { f.caption.value = (f.caption.value.trim() + '\n\n' + hashtagSets[+a.dataset.ht]).trim(); });
  hilfe(!p.id && !!p.vorlage);
  if (p.id && p.vorlage) hilfe(false);
  if (p.id) $('[data-del]', m.el).onclick = async () => { if (!confirm('Post löschen?')) return; await api('post_delete', { id: p.id }); m.close(); (after || route)(); };
  f.onsubmit = async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f).entries());
    d.checkliste = check; d.id = p.id;
    const btn = $('button.primary', f); btn.disabled = true;
    try { await api('post_save', d); m.close(); toast('Gespeichert'); (after || route)(); } catch (err) { btn.disabled = false; }
  };
}

let contentModus = 'board', calMonat = null;
VIEWS.content = async view => {
  const { rows } = await api('posts_list');
  let filter = sessionStorage.getItem('ozFilter') || '';
  const zeigen = () => {
    const liste = rows.filter(p => !filter || p.plattform === filter || p.person === filter);
    if (contentModus === 'stats') { auswertung($('#cbody')); return; }
    $('#cbody').innerHTML = contentModus === 'board' ? boardHtml(liste) : calHtml(liste);
    bind(liste);
  };
  view.innerHTML = `
  <div class="head"><div><h1>Content-Plan</h1><p>Vom Gedanken bis online. Karten ziehen, um den Status zu ändern.</p></div>
    <div class="actions">
      <select id="flt" style="width:auto"><option value="">Alle</option><optgroup label="Plattform">${Object.entries(PLATTFORMEN).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</optgroup><optgroup label="Person">${ME.personen.map(p => `<option>${esc(p)}</option>`).join('')}</optgroup></select>
      <div class="seg"><button data-m="board">Board</button><button data-m="kal">Kalender</button><button data-m="stats">Auswertung</button></div>
      <button class="btn" id="woche">${icon('wand')} Woche füllen</button>
      <button class="btn primary" id="neu">${icon('plus')} Post</button></div></div>
  <div id="saeulenBar"></div>
  <div id="cbody"></div>`;
  $('#flt').value = filter;
  $('#flt').onchange = e => { filter = e.target.value; sessionStorage.setItem('ozFilter', filter); zeigen(); };
  $$('.seg [data-m]').forEach(b => { b.classList.toggle('on', b.dataset.m === contentModus); b.onclick = () => { contentModus = b.dataset.m; $$('.seg [data-m]').forEach(x => x.classList.toggle('on', x === b)); zeigen(); }; });
  $('#neu').onclick = () => postForm({ datum: heute() });
  $('#woche').onclick = () => wocheFuellen();
  $('#saeulenBar').innerHTML = saeulenMix(rows);

  function karte(p) {
    const tb = p.datum ? tageBis(p.datum) : null;
    const sa = SAEULEN[p.saeule];
    return `<div class="card" draggable="true" data-id="${p.id}" ${sa ? `style="border-left:3px solid ${sa.farbe}"` : ''}><div class="t">${esc(p.titel)}</div><div class="m">
      ${p.plattform ? `<span class="badge" style="color:${PL_FARBE[p.plattform]}">${esc(PLATTFORMEN[p.plattform] || p.plattform)}</span>` : ''}
      ${p.datum ? `<span class="date-chip ${p.status !== 'online' && tb < 0 ? 'over' : tb === 0 ? 'today' : ''}">${kurz(p.datum)}</span>` : ''}
      ${p.person ? `<span class="badge">${esc(p.person)}</span>` : ''}${p.release_titel ? `<span class="badge pink">♪ ${esc(p.release_titel)}</span>` : ''}</div></div>`;
  }
  function boardHtml(liste) {
    return `<div class="board">${STATUS.map(([s, l]) => {
      const ps = liste.filter(p => p.status === s);
      const sichtbar = s === 'online' ? ps.slice(-15).reverse() : ps;
      return `<div class="col" data-s="${s}"><h3>${l} <span>${ps.length}</span></h3>${sichtbar.map(karte).join('')}${s === 'idee' ? `<button class="btn sm ghost" data-quick style="width:100%;justify-content:center">${icon('plus')} Idee</button>` : ''}</div>`;
    }).join('')}</div>`;
  }
  function calHtml(liste) {
    const m = calMonat || heute().slice(0, 7) + '-01';
    calMonat = m;
    const start = new Date(m + 'T12:00:00');
    const wd = (start.getDay() + 6) % 7;
    const first = addDays(m, -wd);
    const titel = start.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
    let html = `<div class="ph"><h2>${titel}</h2><div class="actions"><button class="btn sm" data-cm="-1">←</button><button class="btn sm" data-cm="0">Heute</button><button class="btn sm" data-cm="1">→</button></div></div>
      <div class="cal">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => `<div class="dh">${d}</div>`).join('')}`;
    for (let i = 0; i < 42; i++) {
      const d = addDays(first, i);
      const evs = liste.filter(p => p.datum === d);
      html += `<div class="d ${d.slice(0, 7) !== m.slice(0, 7) ? 'other' : ''} ${d === heute() ? 'today' : ''}" data-day="${d}"><div class="n">${+d.slice(8)}</div>
        ${(window.__rels || []).filter(r => r.datum === d).map(r => `<span class="ev rel" data-rel="${r.id}">♪ ${esc(r.titel)}</span>`).join('')}
        ${evs.map(p => `<span class="ev" style="--c:${PL_FARBE[p.plattform] || '#8a93ab'}" data-id="${p.id}" title="${esc(p.titel)}">${esc(p.titel)}</span>`).join('')}</div>`;
    }
    return html + '</div><p class="muted" style="font-size:12.5px">Tipp: Auf einen leeren Tag klicken legt dort einen Post an.</p>';
  }
  function bind(liste) {
    $$('#cbody [data-id]').forEach(el => el.onclick = e => { e.stopPropagation(); postForm(rows.find(p => String(p.id) === el.dataset.id)); });
    $$('#cbody [data-rel]').forEach(el => el.onclick = e => { e.stopPropagation(); location.hash = '#/release/' + el.dataset.rel; });
    $$('#cbody [data-day]').forEach(el => el.onclick = () => postForm({ datum: el.dataset.day }));
    $$('#cbody [data-cm]').forEach(b => b.onclick = () => {
      const n = +b.dataset.cm;
      if (!n) calMonat = heute().slice(0, 7) + '-01';
      else { const d = new Date(calMonat + 'T12:00:00'); d.setMonth(d.getMonth() + n); calMonat = d.toISOString().slice(0, 7) + '-01'; }
      zeigen();
    });
    const q = $('#cbody [data-quick]');
    if (q) q.onclick = () => postForm({ status: 'idee' });
    // Drag & Drop zwischen Spalten
    $$('#cbody .card').forEach(c => {
      c.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', c.dataset.id); c.classList.add('drag'); });
      c.addEventListener('dragend', () => c.classList.remove('drag'));
    });
    $$('#cbody .col').forEach(col => {
      col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('drop'); });
      col.addEventListener('dragleave', () => col.classList.remove('drop'));
      col.addEventListener('drop', async e => {
        e.preventDefault(); col.classList.remove('drop');
        const id = e.dataTransfer.getData('text/plain'), p = rows.find(x => String(x.id) === id);
        if (!p || p.status === col.dataset.s) return;
        p.status = col.dataset.s;
        const extra = col.dataset.s === 'online' && !p.datum ? { datum: heute() } : {};
        if (extra.datum) p.datum = extra.datum;
        zeigen();
        await api('post_move', { id, status: p.status, ...extra });
        if (p.status === 'online') toast('🎉 Online! Link zum Post in der Karte nachtragen.');
      });
    });
  }
  window.__rels = (await api('releases_list')).rows.filter(r => r.datum);
  zeigen();
};

// =====================================================================
// Ideen
// =====================================================================
const meter = (n, cls = '') => `<span class="meter ${cls}">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
function ideaForm(i = {}) {
  formModal({
    title: i.id ? 'Idee bearbeiten' : 'Neue Idee', values: { wirkung: 3, aufwand: 2, plattform: 'tiktok', status: 'offen', person: ME.user.name, ...i },
    intro: '<p class="muted" style="margin-top:-6px;font-size:13.5px">Wirkung = wie stark das Algorithmus-Signal vermutlich ist (Hook, Kommentare, Shares). Aufwand = Zeit fürs Umsetzen. Score = 2 × Wirkung − Aufwand.</p>',
    fields: [
      { k: 'titel', label: 'Idee', req: true },
      { k: 'beschreibung', label: 'Beschreibung / Ablauf', type: 'textarea', rows: 3 },
      { k: 'format', label: 'Format', type: 'list', opts: FORMATE, half: true, third: true },
      { k: 'plattform', label: 'Plattform', type: 'select', opts: PLATTFORMEN, half: true, third: true },
      { k: 'person', label: 'Von', type: 'list', opts: ME.personen, half: true, third: true },
      { k: 'wirkung', label: 'Wirkung', type: 'range', half: true }, { k: 'aufwand', label: 'Aufwand', type: 'range', half: true },
      ...(i.id ? [{ k: 'status', label: 'Status', type: 'select', opts: { offen: 'Offen', geplant: 'Im Plan', verworfen: 'Verworfen' } }] : []),
    ],
    onSave: async d => { await api('idea_save', { ...d, id: i.id }); route(); },
    onDelete: i.id ? async () => { await api('idea_delete', { id: i.id }); route(); } : null,
  });
}
VIEWS.ideen = async view => {
  const { rows } = await api('ideas_list');
  const offen = rows.filter(i => i.status === 'offen');
  view.innerHTML = `
  <div class="head"><div><h1>Ideen-Pool</h1><p>Erst alles rein, dann nach Wirkung und Aufwand sortieren – die besten wandern in den Plan.</p></div>
    <div class="actions"><button class="btn" id="wuerfel">${icon('dice')} Ideen würfeln</button><button class="btn primary" id="neu">${icon('plus')} Idee</button></div></div>
  <div id="wuerfelBox"></div>
  <form id="quick" class="panel" style="display:flex;gap:10px;margin-bottom:16px;padding:12px"><input name="t" placeholder="Schnell notieren … (Enter)" style="flex:1"><button class="btn">Rein damit</button></form>
  ${offen.length ? offen.map(row).join('') : '<div class="empty">Noch keine offenen Ideen.</div>'}
  ${rows.length > offen.length ? `<h2 style="margin-top:28px">Erledigt / verworfen</h2>${rows.filter(i => i.status !== 'offen').map(row).join('')}` : ''}`;
  function row(i) {
    const s = i.wirkung * 2 - i.aufwand;
    return `<div class="idea ${i.status !== 'offen' ? 'dim' : ''}"><div class="score ${s >= 7 ? 'hot' : ''}">${s}</div>
      <div style="min-width:0"><div style="font-weight:600">${esc(i.titel)}</div>
        <div class="muted" style="font-size:13px;margin:2px 0 6px">${esc(i.beschreibung || '')}</div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;font-size:12px" class="muted">${i.format ? `<span class="badge">${esc(i.format)}</span>` : ''}${i.plattform ? `<span>${esc(PLATTFORMEN[i.plattform] || i.plattform)}</span>` : ''}<span>Wirkung ${meter(i.wirkung)}</span><span>Aufwand ${meter(i.aufwand, 'eff')}</span>${i.person ? `<span>· ${esc(i.person)}</span>` : ''}${i.status === 'geplant' ? '<span class="badge good">im Plan</span>' : ''}</div></div>
      <div class="actions">${i.status === 'offen' ? `<button class="btn sm" data-plan="${i.id}">→ In den Plan</button>` : ''}<button class="iconbtn" data-edit="${i.id}">${icon('edit')}</button></div></div>`;
  }
  $('#neu').onclick = () => ideaForm();
  $('#wuerfel').onclick = () => ideenWuerfel($('#wuerfelBox'));
  $('#quick').onsubmit = async e => { e.preventDefault(); const t = e.target.t.value.trim(); if (!t) return; await api('idea_save', { titel: t, wirkung: 3, aufwand: 3, person: ME.user.name }); route(); };
  $$('[data-edit]', view).forEach(b => b.onclick = () => ideaForm(rows.find(i => String(i.id) === b.dataset.edit)));
  $$('[data-plan]', view).forEach(b => b.onclick = () => { const i = rows.find(x => String(x.id) === b.dataset.plan); const v = VORLAGEN.find(x => x.name === i.format);
    if (v) { postForm({ titel: i.titel, vorlage: v.id, saeule: v.saeule, plattform: i.plattform || v.plattformen[0], notizen: i.beschreibung, datum: addDays(heute(), 2), status: 'skript' }, async () => { await api('idea_save', { ...i, status: 'geplant' }); route(); }); return; }
    formModal({
    title: 'In den Content-Plan', values: { datum: addDays(heute(), 2) },
    fields: [{ k: 'datum', label: 'Wann soll es online gehen?', type: 'date' }],
    onSave: async d => { await api('idea_to_post', { id: b.dataset.plan, datum: d.datum }); toast('Im Content-Plan unter „Skript“'); route(); },
  }); });
};

// =====================================================================
// Smart Links
// =====================================================================
const linkUrl = slug => `${ME.base}/l/${slug}`;
async function linkForm(l = {}, after) {
  const { rows: rels } = await api('releases_list');
  let ziele = (l.ziele && l.ziele.length ? l.ziele : [{ key: 'spotify', label: '', url: '' }]).map(z => ({ ...z }));
  const m = modal(`<div class="mh"><h2>${l.id ? 'Smart Link bearbeiten' : 'Neuer Smart Link'}</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <form class="form">
      <div class="row2"><label>Titel<input name="titel" required value="${esc(l.titel || '')}"></label>
        <label>Adresse<div style="display:flex;align-items:center;gap:6px"><span class="muted" style="font-size:13px;white-space:nowrap">/l/</span><input name="slug" value="${esc(l.slug || '')}" placeholder="automatisch aus Titel"></div><small>„bio“ = Link-in-Bio-Seite</small></label></div>
      <label>Untertitel<input name="untertitel" value="${esc(l.untertitel || '')}" placeholder="z. B. Ozee & Zack Torrez · Out now"></label>
      <div class="row2"><label>Release<select name="release_id"><option value="">–</option>${rels.map(r => `<option value="${r.id}" ${String(r.id) === String(l.release_id) ? 'selected' : ''}>${esc(r.titel)}${r.datum ? ' (' + datum(r.datum) + ')' : ''}</option>`).join('')}</select><small>Mit Datum in der Zukunft zeigt die Seite einen Countdown.</small></label>
        <label>Cover-Bild (Link)<input name="cover_url" type="url" value="${esc(l.cover_url || '')}" placeholder="leer = Cover des Releases"></label></div>
      <div class="fld">Buttons <div id="zl" style="display:grid;gap:8px"></div><button type="button" class="btn sm" id="zAdd" style="justify-self:start">${icon('plus')} Button</button></div>
      <label class="check"><input type="checkbox" name="aktiv" value="1" ${l.aktiv === undefined || +l.aktiv ? 'checked' : ''}> Öffentlich erreichbar</label>
      <div class="mf"><div>${l.id ? `<button type="button" class="btn ghost danger" data-del>${icon('trash')} Löschen</button>` : ''}</div><div class="actions"><button type="button" class="btn ghost" data-close>Abbrechen</button><button class="btn primary">Speichern</button></div></div>
    </form>`, { wide: true });
  const zl = $('#zl', m.el);
  const zeichne = () => {
    zl.innerHTML = ziele.map((z, i) => `<div class="ziel-row"><select data-i="${i}" data-f="key">${Object.entries(ZIEL_TYPEN).map(([k, n]) => `<option value="${k}" ${k === z.key ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <input data-i="${i}" data-f="label" value="${esc(z.label)}" placeholder="Beschriftung (optional)"><input class="zu" data-i="${i}" data-f="url" value="${esc(z.url)}" placeholder="https://…">
      <button type="button" class="iconbtn" data-rm="${i}">${icon('x')}</button></div>`).join('');
    $$('[data-f]', zl).forEach(el => el.oninput = el.onchange = () => { ziele[+el.dataset.i][el.dataset.f] = el.value; });
    $$('[data-rm]', zl).forEach(b => b.onclick = () => { ziele.splice(+b.dataset.rm, 1); zeichne(); });
  };
  zeichne();
  $('#zAdd', m.el).onclick = () => { ziele.push({ key: 'link', label: '', url: '' }); zeichne(); };
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  const form = $('form', m.el);
  form.release_id.onchange = () => {
    const r = rels.find(x => String(x.id) === form.release_id.value);
    if (!r) return;
    if (!form.titel.value) form.titel.value = r.titel;
    if (r.spotify_url && !ziele.some(z => z.url === r.spotify_url)) { ziele.unshift({ key: 'spotify', label: '', url: r.spotify_url }); zeichne(); }
  };
  if (l.id) $('[data-del]', m.el).onclick = async () => { if (!confirm('Link und Statistik löschen?')) return; await api('link_delete', { id: l.id }); m.close(); (after || route)(); };
  form.onsubmit = async e => {
    e.preventDefault();
    const res = await api('link_save', { id: l.id, titel: form.titel.value, slug: form.slug.value, untertitel: form.untertitel.value, cover_url: form.cover_url.value, release_id: form.release_id.value, aktiv: form.aktiv.checked ? 1 : 0, ziele });
    m.close(); toast('Gespeichert: /l/' + res.slug); (after || route)();
  };
}

function qrModal(url, name) {
  const m = modal(`<div class="mh"><h2>QR-Code</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <div style="text-align:center"><div class="qr-box" id="qr"></div><p class="url" style="margin:12px 0">${esc(url)}</p>
    <p class="muted" style="font-size:13px">Für Flyer, Visuals beim DJ-Set, Merch oder die Story.</p>
    <a class="btn primary" id="qrDl" download="qr-${esc(name)}.png">${icon('downloads')} PNG speichern</a></div>`);
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  if (!window.qrcode) { $('#qr', m.el).textContent = 'QR-Bibliothek nicht geladen.'; return; }
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  const n = qr.getModuleCount(), s = 12, pad = 4, cv = document.createElement('canvas');
  cv.width = cv.height = (n + pad * 2) * s;
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = '#07080d';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect((c + pad) * s, (r + pad) * s, s, s);
  cv.style.width = '240px';
  $('#qr', m.el).appendChild(cv);
  $('#qrDl', m.el).href = cv.toDataURL('image/png');
}

VIEWS.links = async view => {
  const { rows } = await api('links_list');
  const bio = rows.find(l => l.slug === 'bio');
  view.innerHTML = `
  <div class="head"><div><h1>Smart Links</h1><p>Eine Adresse pro Release mit allen Plattformen – zählt Aufrufe und Klicks (anonym, ohne Cookies).</p></div>
    <div class="actions"><button class="btn primary" id="neu">${icon('plus')} Smart Link</button></div></div>
  ${!bio ? `<div class="note" style="margin-bottom:16px">Tipp: Leg einen Link mit der Adresse <b>bio</b> an – das wird deine Link-in-Bio-Seite für TikTok & Instagram. Neue Releases und Downloads erscheinen dort automatisch. <a href="#" id="mkBio">Jetzt anlegen →</a></div>` : ''}
  <div class="grid" style="gap:12px">${rows.length ? rows.map(l => `
    <div class="panel link-card">
      ${l.cover_url ? `<img src="${esc(l.cover_url)}" alt="">` : `<div class="noimg" style="display:grid;place-items:center">${icon('links')}</div>`}
      <div style="min-width:0"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${esc(l.titel)}</b>${l.slug === 'bio' ? '<span class="badge pink">Link in Bio</span>' : ''}${+l.aktiv ? '' : '<span class="badge warn">offline</span>'}</div>
        <div class="url">${esc(linkUrl(l.slug))}</div>
        <div class="muted" style="font-size:13px;margin-top:4px">${fmt(l.aufrufe)} Aufrufe · ${fmt(l.klicks)} Klicks${+l.aufrufe ? ' · ' + Math.round(l.klicks / l.aufrufe * 100) + ' % Klickrate' : ''} · ${fmt(l.klicks30)} Klicks in 30 Tagen · ${l.ziele.length} Buttons</div></div>
      <div class="actions"><button class="btn sm" data-copy="${esc(l.slug)}">${icon('copy')} Kopieren</button><button class="btn sm" data-qr="${esc(l.slug)}">${icon('qr')}</button>
        <button class="btn sm" data-stat="${l.id}">Statistik</button><a class="btn sm" href="${esc(linkUrl(l.slug))}" target="_blank" rel="noopener">${icon('ext')}</a><button class="btn sm" data-edit="${l.id}">${icon('edit')}</button></div>
    </div>`).join('') : '<div class="empty">Noch keine Smart Links.</div>'}</div>`;
  $('#neu').onclick = () => linkForm();
  const mb = $('#mkBio');
  if (mb) mb.onclick = async e => {
    e.preventDefault();
    const s = (await api('settings_get')).settings;
    linkForm({ slug: 'bio', titel: s.kuenstler || ME.kuenstler, untertitel: 'Progressive House · Festival EDM', ziele: [{ key: 'spotify', label: 'Spotify', url: s.spotify_artist || '' }, { key: 'youtube', label: 'YouTube', url: '' }, { key: 'instagram', label: 'Instagram', url: '' }, { key: 'tiktok', label: 'TikTok', url: '' }, { key: 'soundcloud', label: 'SoundCloud', url: '' }, { key: 'website', label: 'ozeemusic.com', url: 'https://ozeemusic.com' }] });
  };
  $$('[data-copy]', view).forEach(b => b.onclick = () => linkMitQuelle(b.dataset.copy));
  $$('[data-qr]', view).forEach(b => b.onclick = () => qrModal(linkUrl(b.dataset.qr) + '?q=qr', b.dataset.qr));
  $$('[data-edit]', view).forEach(b => b.onclick = () => linkForm(rows.find(l => String(l.id) === b.dataset.edit)));
  $$('[data-stat]', view).forEach(b => b.onclick = async () => {
    const l = rows.find(x => String(x.id) === b.dataset.stat);
    const s = await api('link_stats', null, { qs: '&id=' + l.id });
    const m = modal(`<div class="mh"><h2>${esc(l.titel)} · 90 Tage</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
      <div style="height:240px"><canvas id="cS"></canvas></div><hr><h3>Klicks nach Ziel</h3>
      ${s.ziele.length ? `<ul class="list">${s.ziele.map(z => `<li><div class="grow">${esc(ZIEL_TYPEN[z.ziel] || z.ziel)}</div><b>${fmt(z.anzahl)}</b></li>`).join('')}</ul>` : '<div class="empty">Noch keine Klicks.</div>'}
      <hr><h3>Woher kommen die Leute?</h3>
      ${s.quellen && s.quellen.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Quelle</th><th class="num">Aufrufe</th><th class="num">Klicks</th><th class="num">Klickrate</th></tr></thead><tbody>
        ${s.quellen.map(q => `<tr><td>${esc(s.quellen_namen[q.quelle] || q.quelle)}</td><td class="num">${fmt(q.aufrufe)}</td><td class="num">${fmt(q.klicks)}</td><td class="num">${+q.aufrufe ? Math.round(q.klicks / q.aufrufe * 100) + ' %' : '–'}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted" style="font-size:13px">Noch keine Daten. Tipp: Beim Kopieren die passende Quelle wählen (TikTok-Bio, Story, Newsletter …) – dann siehst du hier, welcher Kanal wirklich Hörer bringt.</p>'}`, { wide: true });
    $$('[data-close]', m.el).forEach(x => x.onclick = m.close);
    if (s.tage.length) lineChart($('#cS', m.el), [
      { label: 'Aufrufe', data: s.tage.map(t => +t.aufrufe), borderColor: '#8a93ab', backgroundColor: '#8a93ab' },
      { label: 'Klicks', data: s.tage.map(t => +t.klicks), borderColor: '#29e3ff', backgroundColor: '#29e3ff' }], { labels: s.tage.map(t => datum(t.datum)), zero: true });
    else $('#cS', m.el).parentElement.innerHTML = '<div class="empty">Noch keine Aufrufe.</div>';
  });
};

// =====================================================================
// Downloads & Fans
// =====================================================================
VIEWS.downloads = async view => {
  const [{ rows, max_upload }, { rows: fans }] = await Promise.all([api('downloads_list'), api('fans_list')]);
  const mb = b => (b / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' MB';
  view.innerHTML = `
  <div class="head"><div><h1>Downloads</h1><p>FL-Studio-Projekte, Samples & Co. zum Gratis-Download – optional mit E-Mail-Eintrag, damit aus Producern Fans werden.</p></div>
    <div class="actions"><button class="btn primary" id="neu">${icon('plus')} Download</button></div></div>
  <div class="grid g3">
    <div class="span2">${rows.length ? rows.map(d => `
      <div class="panel link-card" style="margin-bottom:12px">
        ${d.cover_url ? `<img src="${esc(d.cover_url)}" alt="">` : `<div class="noimg" style="display:grid;place-items:center">${icon('downloads')}</div>`}
        <div style="min-width:0"><b>${esc(d.titel)}</b> ${+d.aktiv ? '' : '<span class="badge warn">offline</span>'}${+d.exklusiv ? ' <span class="badge pink">exklusiv</span>' : ''}${+d.email_feld ? ' <span class="badge acc">mit E-Mail-Feld</span>' : ''}
          <div class="url">${esc(ME.base + '/dl/' + d.slug)}</div>
          <div class="muted" style="font-size:13px">${esc(d.original_name)} · ${mb(d.groesse || 0)} · <b style="color:var(--text)">${fmt(d.anzahl)}</b> Downloads</div></div>
        <div class="actions"><button class="btn sm" data-copy="${esc(d.slug)}">${icon('copy')} Kopieren</button><button class="btn sm" data-qr="${esc(d.slug)}">${icon('qr')}</button><button class="btn sm" data-edit="${d.id}">${icon('edit')}</button></div>
      </div>`).join('') : '<div class="empty">Noch keine Downloads. Auf YouTube funktionieren die Gratis-FLPs schon – hier bekommen sie eine eigene Seite, zählen mit und sammeln E-Mails.</div>'}</div>
    <div class="panel"><div class="ph"><h2>Fans (${fans.length})</h2><a class="btn sm" href="api.php?a=fans_csv">CSV</a></div>
      <p class="muted" style="font-size:12.5px">Nur Leute, die beim Download aktiv zugestimmt haben. CSV lässt sich z. B. in Brevo oder Mailchimp importieren.</p>
      ${fans.length ? `<ul class="list" style="max-height:480px;overflow:auto">${fans.map(f => `<li><div class="grow"><div class="t">${esc(f.email)}</div><div class="s">${esc(f.quelle || '')} · ${esc((f.created || '').slice(0, 10))}</div></div><button class="iconbtn" data-fdel="${f.id}" title="Entfernen">${icon('trash')}</button></li>`).join('')}</ul>` : '<div class="empty">Noch niemand eingetragen.</div>'}
    </div>
  </div>`;
  const form = (d = {}) => {
    const m = modal(`<div class="mh"><h2>${d.id ? 'Download bearbeiten' : 'Neuer Download'}</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
      <form class="form" enctype="multipart/form-data">
        <div class="row2"><label>Titel<input name="titel" required value="${esc(d.titel || '')}" placeholder="z. B. Ozee – Skyline (FLP)"></label>
        <label>Adresse<div style="display:flex;align-items:center;gap:6px"><span class="muted" style="font-size:13px">/dl/</span><input name="slug" value="${esc(d.slug || '')}" placeholder="automatisch"></div></label></div>
        <label>Beschreibung<textarea name="beschreibung" rows="3" placeholder="Was ist drin? Welche Plugins braucht man?">${esc(d.beschreibung || '')}</textarea></label>
        <label>Datei ${d.id ? '(leer lassen = bleibt)' : ''}<input type="file" name="datei" ${d.id ? '' : 'required'}><small>Maximal ${mb(max_upload)} (Server-Grenze). ZIP, FLP, WAV, MP3, MIDI, PDF …</small></label>
        <label>Cover-Bild (Link)<input name="cover_url" type="url" value="${esc(d.cover_url || '')}"></label>
        <label class="check"><input type="checkbox" name="email_feld" value="1" ${d.email_feld === undefined || +d.email_feld ? 'checked' : ''}> Freiwilliges E-Mail-Feld anzeigen (mit Einwilligungs-Häkchen)</label>
        <label class="check"><input type="checkbox" name="aktiv" value="1" ${d.aktiv === undefined || +d.aktiv ? 'checked' : ''}> Öffentlich erreichbar</label>
        <label class="check"><input type="checkbox" name="exklusiv" value="1" ${+d.exklusiv ? 'checked' : ''}> Exklusiv für bestätigte Fans (nur über Newsletter-/Belohnungs-Link)</label>
        <div class="mf"><div>${d.id ? `<button type="button" class="btn ghost danger" data-del>${icon('trash')} Löschen</button>` : ''}</div><div class="actions"><button type="button" class="btn ghost" data-close>Abbrechen</button><button class="btn primary">Hochladen & speichern</button></div></div>
      </form>`);
    $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
    const f = $('form', m.el);
    if (d.id) $('[data-del]', m.el).onclick = async () => { if (!confirm('Download samt Datei löschen?')) return; await api('download_delete', { id: d.id }); m.close(); route(); };
    f.onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(f);
      fd.set('email_feld', f.email_feld.checked ? 1 : 0); fd.set('aktiv', f.aktiv.checked ? 1 : 0); fd.set('exklusiv', f.exklusiv.checked ? 1 : 0);
      if (d.id) fd.set('id', d.id);
      const file = f.datei.files[0];
      if (file && file.size > max_upload) return toast(`Datei ist ${mb(file.size)} – der Server erlaubt ${mb(max_upload)}. Größere Dateien z. B. auf Google Drive legen und als Smart Link verlinken.`, true);
      const btn = $('button.primary', f); btn.disabled = true; btn.textContent = 'Lädt hoch …';
      try { await api('download_save', fd); m.close(); toast('Gespeichert'); route(); } catch (err) { btn.disabled = false; btn.textContent = 'Hochladen & speichern'; }
    };
  };
  $('#neu').onclick = () => form();
  $$('[data-edit]', view).forEach(b => b.onclick = () => form(rows.find(d => String(d.id) === b.dataset.edit)));
  $$('[data-copy]', view).forEach(b => b.onclick = () => copy(ME.base + '/dl/' + b.dataset.copy, 'Link kopiert'));
  $$('[data-qr]', view).forEach(b => b.onclick = () => qrModal(ME.base + '/dl/' + b.dataset.qr, b.dataset.qr));
  $$('[data-fdel]', view).forEach(b => b.onclick = async () => { if (!confirm('E-Mail-Adresse entfernen?')) return; await api('fan_delete', { id: b.dataset.fdel }); route(); });
};

// =====================================================================
// Einstellungen
// =====================================================================
VIEWS.einstellungen = async view => {
  const admin = ME.user.rolle === 'admin';
  const { settings: s, spotify_last_sync, youtube_last_sync } = await api('settings_get');
  const users = admin ? (await api('users_list')).rows : [];
  const F = (k, label, opt = {}) => `<label>${esc(label)}<${opt.ta ? 'textarea' : 'input'} name="${k}" ${opt.type ? `type="${opt.type}"` : ''} ${opt.ph ? `placeholder="${esc(opt.ph)}"` : ''} ${!admin ? 'disabled' : ''} ${opt.ta ? `rows="${opt.rows || 4}">${esc(s[k] || '')}</textarea>` : `value="${esc(s[k] || opt.def || '')}">`}${opt.help ? `<small>${opt.help}</small>` : ''}</label>`;
  view.innerHTML = `
  <div class="head"><div><h1>Einstellungen</h1><p>${admin ? '' : 'Nur Admins können hier etwas ändern. '}Version ${esc(ME.version)}</p></div></div>
  <form id="sForm" class="grid g2" style="align-items:start">
    <div class="grid" style="gap:16px">
      <div class="panel form"><h2>Allgemein</h2>
        ${F('kuenstler', 'Künstlername', { def: 'Ozee' })}
        ${F('personen', 'Team (Namen mit Komma)', { ph: 'Fabian, …', help: 'Für „Zuständig“-Felder in Plan und Checklisten.' })}
      </div>
      <div class="panel form"><h2>Spotify</h2>
        <div class="note">So geht's: <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a> → „Create app“ → Web API ankreuzen, als Redirect-URI <code>${esc(ME.base)}/</code> eintragen → Client-ID & Secret hier rein.<br><br>
        <b>Wichtig:</b> Seit Februar 2026 braucht der App-Besitzer Spotify Premium, und Spotify gibt kleinen Apps keine Follower-Zahlen mehr heraus. Die Plattform holt deshalb Profil + komplette Diskografie (Cover, Datum, Links); Hörer und Follower trägst du unter „Zahlen“ aus Spotify for Artists ein.</div>
        ${F('spotify_artist', 'Künstler-Link', { ph: 'https://open.spotify.com/artist/…' })}
        <div class="row2">${F('spotify_client_id', 'Client-ID')}${F('spotify_client_secret', 'Client-Secret', { type: 'password' })}</div>
        <div class="actions"><button type="button" class="btn sm" data-test="spotify_sync" ${!admin ? 'disabled' : ''}>${icon('sync')} Speichern & testen</button><span class="muted" style="font-size:12.5px">${spotify_last_sync ? 'Zuletzt: ' + esc(spotify_last_sync.slice(0, 16)) : ''}</span></div>
      </div>
      <div class="panel form"><h2>YouTube</h2>
        <div class="note"><a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">Google Cloud Console</a> → Projekt anlegen → „YouTube Data API v3“ aktivieren → Anmeldedaten → API-Schlüssel. Abos, Aufrufe und Videoanzahl kommen dann täglich automatisch.</div>
        <div class="row2">${F('youtube_channel', 'Kanal', { ph: '@ozeemusic oder UC…' })}${F('youtube_key', 'API-Schlüssel', { type: 'password' })}</div>
        <div class="actions"><button type="button" class="btn sm" data-test="youtube_sync" ${!admin ? 'disabled' : ''}>${icon('sync')} Speichern & testen</button><span class="muted" style="font-size:12.5px">${youtube_last_sync ? 'Zuletzt: ' + esc(youtube_last_sync.slice(0, 16)) : ''}</span></div>
      </div>
    </div>
    <div class="grid" style="gap:16px">
      <div class="panel form"><h2>Öffentliche Seiten</h2>
        ${F('bio_text', 'Text für die Link-in-Bio-Seite', { ta: true, rows: 2, ph: 'Progressive House · Festival EDM · Released on Revealed, Interplay & Stardust' })}
        <label>Akzentfarbe<input type="color" name="farbe" value="${esc(s.farbe || '#29e3ff')}" ${!admin ? 'disabled' : ''}></label>
        <div class="row2">${F('impressum_url', 'Impressum-Link', { ph: 'https://ozeemusic.com/impressum' })}${F('datenschutz_url', 'Datenschutz-Link', { ph: 'https://ozeemusic.com/datenschutz' })}</div>
        <small>Smart-Link- und Download-Seiten zeigen diese Links unten an. In Deutschland braucht so eine Seite ein Impressum; in die Datenschutzerklärung gehört der Abschnitt zum E-Mail-Feld.</small>
      </div>
      <div class="panel form"><h2>Release-Checkliste</h2>
        ${F('checkliste', 'Vorlage (eine Zeile pro Aufgabe: Tage relativ zum Release | Aufgabe)', { ta: true, rows: 12 })}
        <small>Gilt für neu angelegte Releases. Bestehende Releases bleiben unverändert.</small>
      </div>
      <div class="panel form"><h2>KI (optional)</h2>
        <p class="muted" style="font-size:13px;margin-top:-6px">Ohne Schlüssel läuft alles mit Vorlagen und „Prompt für Claude“ (dein Abo, keine Kosten). Mit Schlüssel von <a href="https://console.anthropic.com" target="_blank" rel="noopener">console.anthropic.com</a> generiert die App direkt – ein Text kostet Bruchteile eines Cents.</p>
        <div class="row2">${F('anthropic_key', 'Claude-API-Schlüssel', { type: 'password', ph: 'sk-ant-…' })}${F('ki_modell', 'Modell', { ph: 'claude-haiku-5-5' })}</div>
      </div>
      <div class="panel form"><h2>Playlist-Register</h2>
        ${F('genre_keywords', 'Genre-Begriffe für die Bewertung (mit Komma)', { help: 'Playlists mit diesen Wörtern in Name oder Beschreibung bekommen mehr Punkte.' })}
        ${F('pitch_vorlage', 'Pitch-Vorlage für Kuratoren', { ta: true, rows: 9, help: 'Platzhalter: {kurator} {playlist} {titel} {artists} {label} {datum} {link} {kuenstler}' })}
      </div>
      <div class="panel form"><h2>Hashtag-Sets</h2>
        ${F('hashtags', 'Ein Set pro Zeile', { ta: true, rows: 4, ph: '#progressivehouse #edm #flstudio #producer\n#festivalmusic #edmproducer #newmusic' })}
      </div>
    </div>
    ${admin ? '<div style="grid-column:1/-1"><button class="btn primary">Einstellungen speichern</button></div>' : ''}
  </form>

  <div class="grid g2" style="margin-top:16px;align-items:start">
    <div class="panel"><h2>Kalender-Abo</h2>
      <p class="muted" style="font-size:13.5px">Content-Plan, Releases und fällige Promo-Aufgaben im eigenen Kalender. Google Kalender: „Weitere Kalender“ → „Per URL“. iPhone: Einstellungen → Kalender → Accounts → Kalenderabo.</p>
      <div class="url" style="margin-bottom:8px">${esc(ME.kalender_url)}</div><button class="btn sm" data-c="${esc(ME.kalender_url)}">${icon('copy')} Kopieren</button>
      ${admin && ME.cron_url ? `<hr><h3>Täglicher Abgleich (Cron-Job)</h3><p class="muted" style="font-size:13.5px">Ohne Cron gleicht die Übersicht automatisch ab, wenn sie länger als 12 Stunden nicht geöffnet war. Mit Cron läuft's jeden Morgen: hPanel → Erweitert → Cron-Jobs → „Benutzerdefiniert“, täglich, Befehl:</p>
      <div class="url" style="margin-bottom:8px">curl -s "${esc(ME.cron_url)}" &gt;/dev/null</div><button class="btn sm" data-c='curl -s "${esc(ME.cron_url)}" >/dev/null'>${icon('copy')} Kopieren</button>` : ''}
      <hr><h3>Updates</h3><p class="muted" style="font-size:13.5px">Neue Versionen spielst du über die Wartungsseite ein: ZIP hochladen, Vorschau, installieren. Vorher wird automatisch gesichert.</p>
      <a class="btn sm" href="admin.php">Zur Wartung (admin.php)</a>
    </div>
    <div class="panel"><div class="ph"><h2>${admin ? 'Team' : 'Mein Konto'}</h2>${admin ? `<button class="btn sm" id="uNeu">${icon('plus')} Person</button>` : ''}</div>
      ${admin ? `<ul class="list">${users.map(u => `<li><div class="grow"><div class="t">${esc(u.name)}</div><div class="s">${esc(u.login)} · ${u.rolle === 'admin' ? 'Admin' : 'Team'}</div></div><button class="btn sm" data-u="${u.id}">${icon('edit')}</button></li>`).join('')}</ul>` : ''}
      <hr><button class="btn sm" id="pw">Mein Passwort ändern</button>
    </div>
  </div>`;
  const form = $('#sForm');
  const save = async () => {
    const data = {};
    $$('input[name],textarea[name]', form).forEach(el => data[el.name] = el.value);
    await api('settings_save', data);
  };
  form.onsubmit = async e => { e.preventDefault(); await save(); toast('Gespeichert'); ME = await api('me'); renderShell(); route(); };
  $$('[data-test]', view).forEach(b => b.onclick = async () => {
    b.disabled = true;
    try {
      await save();
      const r = await api(b.dataset.test, {});
      toast(b.dataset.test === 'spotify_sync' ? `✓ ${r.name}: ${r.gesamt} Releases, ${r.neu} neu` : `✓ ${r.kanal}: ${fmt(r.abonnenten)} Abos`);
    } catch (e) { } finally { b.disabled = false; }
  });
  $$('[data-c]', view).forEach(b => b.onclick = () => copy(b.dataset.c));
  const userForm = (u = {}) => formModal({
    title: u.id ? u.name : 'Neue Person', values: { rolle: 'team', ...u },
    fields: [...(u.id ? [] : [{ k: 'login', label: 'Benutzername', req: true }]), { k: 'name', label: 'Anzeigename' },
      { k: 'rolle', label: 'Rolle', type: 'select', opts: { team: 'Team (alles außer Einstellungen)', admin: 'Admin' } },
      { k: 'pass', label: u.id ? 'Neues Passwort (leer = bleibt)' : 'Passwort', type: 'password', help: 'Mindestens 8 Zeichen.' }],
    onSave: async d => { await api('user_save', { ...d, id: u.id }); toast('Gespeichert'); route(); },
    onDelete: u.id && String(u.id) !== String(ME.user.id) ? async () => { await api('user_delete', { id: u.id }); route(); } : null,
  });
  if (admin) {
    $('#uNeu').onclick = () => userForm();
    $$('[data-u]', view).forEach(b => b.onclick = () => userForm(users.find(u => String(u.id) === b.dataset.u)));
  }
  $('#pw').onclick = () => formModal({
    title: 'Mein Passwort', fields: [{ k: 'pass', label: 'Neues Passwort', type: 'password', help: 'Mindestens 8 Zeichen.' }],
    onSave: async d => { await api('user_save', { id: ME.user.id, pass: d.pass }); toast('Passwort geändert'); },
  });
};

