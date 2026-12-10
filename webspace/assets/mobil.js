/* Ozee HQ – Mobile Ansichten: eigene Startseiten aus Bausteinen, frei zusammenstellbar, pro Konto gespeichert. */
'use strict';

// ---------- Einstellungen pro Konto ----------
const istMobil = () => window.matchMedia('(max-width: 900px)').matches;
function prefs() { return (ME && ME.prefs && typeof ME.prefs === 'object') ? ME.prefs : {}; }
let _prefsTimer = null;
function prefsSpeichern(teil, sofort) {
  ME.prefs = { ...prefs(), ...teil };
  clearTimeout(_prefsTimer);
  const los = () => api('prefs_save', { prefs: ME.prefs }, { quiet: true }).catch(() => toast('Konnte Ansicht nicht speichern', true));
  if (sofort) return los();
  _prefsTimer = setTimeout(los, 500);
}
function meineTabs() {
  const t = prefs().tabs;
  return Array.isArray(t) && t.length ? t.filter(k => k === 'm' || NAV.some(n => n[0] === k)).slice(0, 4) : TABS;
}
const KURZNAMEN = { posteingang: 'Post', verbindungen: 'Verbind.', website: 'Website', bericht: 'Bericht', dashboard: 'Start', m: 'Ansichten', content: 'Plan', assistent: 'KI', releases: 'Releases', vorlagen: 'Formate', ideen: 'Ideen', playlists: 'Playlists', kanaele: 'Kanäle', zahlen: 'Zahlen', links: 'Links', fans: 'Fans', downloads: 'Downloads', brand: 'Branding', epk: 'Presse', kontakte: 'Kontakte', events: 'Gigs', einnahmen: 'Geld', score: 'Score', einstellungen: 'Setup' };
function tabName(k) { return KURZNAMEN[k] || (NAV.find(n => n[0] === k) || [k, k])[1]; }

// Navigation um „Meine Ansichten“ ergänzen
IC.m = '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M9 6h6M9 10h6M9 14h3"/>';
if (!NAV.some(n => n[0] === 'm')) { NAV_GRUPPEN[0][1].splice(1, 0, ['m', 'Meine Ansichten']); NAV.splice(1, 0, ['m', 'Meine Ansichten']); }

// ---------- Bausteine ----------
const SCHNELL = {
  post: ['➕', 'Neuer Post', () => postForm({ datum: heute(), status: 'idee' })],
  idee: ['💡', 'Idee notieren', () => ideeSchnell()],
  wuerfel: ['🎲', 'Ideen würfeln', () => { const m = modal(`<div class="mh"><h2>Ideen-Würfel</h2><button class="iconbtn" data-close>${icon('x')}</button></div><div id="mw"></div>`, { wide: true }); $$('[data-close]', m.el).forEach(b => b.onclick = m.close); ideenWuerfel($('#mw', m.el)); }],
  skript: ['🎬', 'Skript würfeln', () => skriptZufall()],
  woche: ['🪄', 'Woche füllen', () => wocheFuellen()],
  zahlen: ['📈', 'Zahlen eintragen', () => location.hash = '#/zahlen'],
  caption: ['✍️', 'Caption', () => location.hash = '#/assistent/caption'],
  story: ['🖼', 'Story-Grafik', () => location.hash = '#/brand?story='],
  kampagne: ['🚀', 'Release-Kampagne', async () => { const d = await api('dashboard'); location.hash = d.naechster_release ? '#/release/' + d.naechster_release.id : '#/releases'; }],
  playlist: ['🎯', 'Playlists', () => location.hash = '#/playlists'],
  copy_bio: ['🔗', 'Bio-Link kopieren', () => copy(ME.base + '/l/bio', 'Bio-Link kopiert')],
  qr_bio: ['📱', 'QR Bio-Seite', () => qrModal(ME.base + '/l/bio', 'bio')],
  qr_fans: ['💌', 'QR Fan-Anmeldung', () => qrModal(ME.base + '/fans', 'fans')],
  fan: ['🙋', 'Fan eintragen', () => formModal({ title: 'Fan eintragen', fields: [{ k: 'email', label: 'E-Mail', type: 'email', req: true }, { k: 'name', label: 'Vorname' }], onSave: async d => { await api('fan_save', { ...d, quelle: 'Handy', interessen: 'releases' }); toast('Eingetragen – Bestätigungs-Mail folgt'); } })],
  suche: ['🔍', 'Suchen', () => sucheOeffnen()],
  bericht: ['📰', 'Wochenbericht', () => location.hash = '#/bericht'],
  einnahme: ['💶', 'Einnahme', () => formModal({ title: 'Einnahme', values: { datum: heute(), quelle: 'gage' }, fields: [{ k: 'betrag', label: 'Betrag (€)', req: true, half: true }, { k: 'datum', label: 'Datum', type: 'date', half: true }, { k: 'quelle', label: 'Quelle', type: 'select', opts: QUELLEN }, { k: 'notiz', label: 'Notiz' }], onSave: async d => { await api('revenue_save', d); toast('Gespeichert'); } })],
  support: ['🎧', 'DJ-Support melden', async () => { const { rows } = await api('releases_list'); formModal({ title: 'Wer hat deinen Track gespielt?', values: { datum: heute(), release_id: rows[0]?.id }, fields: [{ k: 'dj', label: 'DJ', req: true }, { k: 'release_id', label: 'Track', type: 'select', opts: Object.fromEntries(rows.map(r => [r.id, r.titel])) }, { k: 'wo', label: 'Wo?' }, { k: 'datum', label: 'Datum', type: 'date' }], onSave: async d => { await api('support_save', d); toast('Gespeichert 🙌'); } }); }],
};
const SCHNELL_STANDARD = ['post', 'idee', 'zahlen', 'woche', 'skript', 'suche'];

const WIDGETS = {
  vorschlaege: { emoji: '✨', name: 'Vorschläge', info: 'Was heute sinnvoll ist – automatisch', render(el, D) {
    const v = dashVorschlaege(D);
    el.innerHTML = v.length ? `<div class="mlist">${v.map((x, i) => `<div class="mrow"><span class="mi-e">${x.icon}</span><div class="grow"><b>${esc(x.titel)}</b><small>${esc(x.text)}</small></div>${x.href ? `<a class="btn sm" href="${x.href}">${esc(x.knopf.split(' ')[0])}</a>` : `<button class="btn sm primary" data-v="${i}">Los</button>`}</div>`).join('')}</div>` : '<p class="mleer">Alles erledigt 🎉</p>';
    $$('[data-v]', el).forEach(b => b.onclick = () => postForm(v[+b.dataset.v].post));
  } },
  heute: { emoji: '📅', name: 'Heute dran', info: 'Posts von heute und Überfälliges', render(el, D) {
    const xs = D.posts.filter(p => p.datum <= heute());
    el.innerHTML = xs.length ? `<div class="mlist">${xs.map(p => `<div class="mrow"><span class="dotp" style="--c:${PL_FARBE[p.plattform] || '#888'}"></span><div class="grow" data-open="${p.id}"><b>${esc(p.titel)}</b><small>${[PLATTFORMEN[p.plattform], STATUS_NAME[p.status], p.datum < heute() ? 'überfällig' : ''].filter(Boolean).join(' · ')}</small></div><button class="btn sm" data-on="${p.id}">✓ Online</button></div>`).join('')}</div>` : '<p class="mleer">Heute nichts geplant. <a href="#" data-neu>Schnell was planen?</a></p>';
    $$('[data-open]', el).forEach(d => d.onclick = () => postForm(D.posts.find(p => String(p.id) === d.dataset.open), route));
    $$('[data-on]', el).forEach(b => b.onclick = async () => { await api('post_move', { id: b.dataset.on, status: 'online', datum: heute() }); toast('🎉 Online!'); b.closest('.mrow').remove(); });
    const n = $('[data-neu]', el); if (n) n.onclick = e => { e.preventDefault(); SCHNELL.post[2](); };
  } },
  woche: { emoji: '🗓', name: 'Nächste 7 Tage', info: 'Geplante Posts als Mini-Zeitleiste', render(el, D) {
    const tage = Array.from({ length: 7 }, (_, i) => addDays(heute(), i));
    el.innerHTML = `<div class="mweek">${tage.map(d => { const xs = D.posts.filter(p => p.datum === d); return `<div class="mday ${d === heute() ? 'on' : ''}"><span>${kurz(d).split(',')[0]}</span><b>${+d.slice(8)}</b>${xs.map(p => `<i style="background:${PL_FARBE[p.plattform] || 'var(--accent)'}" title="${esc(p.titel)}"></i>`).join('')}</div>`; }).join('')}</div>
      <div class="mlist">${D.posts.filter(p => p.datum > heute()).slice(0, 4).map(p => `<div class="mrow" data-open="${p.id}"><span class="date-chip">${kurz(p.datum)}</span><div class="grow"><b>${esc(p.titel)}</b></div></div>`).join('')}</div>`;
    $$('[data-open]', el).forEach(d => d.onclick = () => postForm(D.posts.find(p => String(p.id) === d.dataset.open), route));
  } },
  aufgaben: { emoji: '☑️', name: 'Release-Aufgaben', info: 'Fällige Promo-Aufgaben abhaken', cfg: [['anzahl', 'Wie viele?', [3, 5, 8, 12]]], render(el, D, cfg) {
    const xs = D.aufgaben.slice(0, +(cfg.anzahl || 5));
    el.innerHTML = xs.length ? `<div class="mlist">${xs.map(t => { const tb = tageBis(t.faellig); return `<label class="mrow"><input type="checkbox" data-t="${t.id}"><div class="grow"><b>${esc(t.titel)}</b><small>${esc(t.release_titel)}</small></div><span class="date-chip ${tb < 0 ? 'over' : tb === 0 ? 'today' : ''}">${tb < 0 ? 'überfällig' : tb === 0 ? 'heute' : kurz(t.faellig)}</span></label>`; }).join('')}</div>` : '<p class="mleer">Keine fälligen Aufgaben 👌</p>';
    $$('[data-t]', el).forEach(c => c.onchange = async () => { await api('task_save', { id: c.dataset.t, erledigt: c.checked ? 1 : 0 }); c.closest('.mrow').classList.toggle('done', c.checked); });
  } },
  release: { emoji: '🚀', name: 'Nächster Release', info: 'Countdown und Abkürzungen', render(el, D) {
    const r = D.naechster_release;
    if (!r) { el.innerHTML = '<p class="mleer">Kein Release geplant. <a href="#/releases">Anlegen →</a></p>'; return; }
    const tb = tageBis(r.datum), pitches = (D.pitches_next || []).reduce((a, x) => a + +x.n, 0);
    el.innerHTML = `<div class="mrel">${r.cover_url ? `<img src="${esc(r.cover_url)}" alt="">` : '<div class="mrel-ph"></div>'}<div><small>${datum(r.datum, true)}</small><b>${esc(r.titel)}</b><div class="mcount">${tb === 0 ? 'Heute! 🚀' : tb + '<span> Tage</span>'}</div></div></div>
      <div class="mbtns"><a class="btn sm" href="#/release/${r.id}">Kampagne</a><a class="btn sm" href="#/playlists/${r.id}">Playlists${pitches ? ' · ' + pitches : ''}</a><a class="btn sm" href="#/brand?story=${r.id}">Story</a></div>`;
  } },
  kpis: { emoji: '📊', name: 'Kennzahlen', info: 'Deine wichtigsten Zahlen', cfg: [['keys', 'Welche Zahlen?', 'kennzahlen']], render(el, D, cfg) {
    const keys = cfg.keys && cfg.keys.length ? cfg.keys : D.kpis.slice(0, 4).map(k => k.plattform + '.' + k.kennzahl);
    const xs = keys.map(k => D.kpis.find(x => x.plattform + '.' + x.kennzahl === k)).filter(Boolean);
    el.innerHTML = xs.length ? `<div class="mkpis">${xs.map(k => { const d = k.vorher != null ? k.wert - k.vorher : null; return `<div class="mkpi c-${k.plattform}"><small><span class="dotp"></span> ${esc(k.pl)} ${esc(k.label.replace('Monatliche ', ''))}</small><b>${fmt(k.wert)}</b>${d != null ? `<em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : ''}${fmt(d)}</em>` : ''}</div>`; }).join('')}</div>` : '<p class="mleer">Noch keine Zahlen. <a href="#/zahlen">Eintragen →</a></p>';
  } },
  wachstum: { emoji: '📈', name: 'Wachstumskurve', info: 'Follower-Entwicklung in %', render(el, D) {
    const r = reihen(D.verlauf, ME.kennzahlen.filter(k => ['follower', 'abonnenten'].includes(k[1])));
    if (!r.ds.length) { el.innerHTML = '<p class="mleer">Noch keine Daten.</p>'; return; }
    r.ds.forEach(ds => { const s0 = ds.data.find(v => v != null); ds.roh = ds.data; ds.data = ds.data.map(v => v == null || !s0 ? null : Math.round((v / s0 - 1) * 1000) / 10); ds.pointRadius = 0; });
    el.innerHTML = '<div style="height:170px"><canvas></canvas></div>';
    lineChart($('canvas', el), r.ds, { labels: r.labels, prozent: true });
  } },
  links: { emoji: '🔗', name: 'Smart Links', info: 'Klicks und Link kopieren', render(el, D) {
    el.innerHTML = `${D.klicks.length ? `<div class="mlist">${D.klicks.map(k => `<div class="mrow"><div class="grow"><b>${esc(k.titel)}</b><small>/l/${esc(k.slug)} · ${fmt(k.aufrufe)} Aufrufe</small></div><b>${fmt(k.klicks)}</b><button class="iconbtn" data-cp="${esc(k.slug)}">${icon('copy')}</button></div>`).join('')}</div>` : '<p class="mleer">Noch keine Klicks in 30 Tagen.</p>'}
      <div class="mbtns"><button class="btn sm" data-cp="bio">${icon('copy')} Bio-Link</button><button class="btn sm" data-qr>${icon('qr')} QR</button></div>`;
    $$('[data-cp]', el).forEach(b => b.onclick = () => copy(ME.base + '/l/' + b.dataset.cp, 'Link kopiert'));
    $('[data-qr]', el).onclick = () => qrModal(ME.base + '/l/bio', 'bio');
  } },
  fans: { emoji: '💌', name: 'Fans', info: 'Fan-Liste und schnell eintragen', render(el, D) {
    el.innerHTML = `<div class="mkpis"><div class="mkpi"><small>Bestätigt</small><b>${fmt(D.fans_bestaetigt)}</b></div><div class="mkpi"><small>Gesamt</small><b>${fmt(D.fans)}</b></div></div>
      <div class="mbtns"><button class="btn sm primary" data-f>🙋 Fan eintragen</button><button class="btn sm" data-q>${icon('qr')} Anmelde-QR</button><a class="btn sm" href="#/fans">Newsletter</a></div>`;
    $('[data-f]', el).onclick = SCHNELL.fan[2]; $('[data-q]', el).onclick = SCHNELL.qr_fans[2];
  } },
  score: { emoji: '🎯', name: 'Profil-Score', info: 'Score und nächster Hebel', async render(el, D) {
    el.innerHTML = `<div class="mscore">${scoreRing(D.score, 74)}<div id="msTip" class="grow"><small>Nächster Hebel …</small></div></div>`;
    try { const s = await api('profil_score', null, { quiet: true }); const p = s.punkte.find(x => x.punkte < x.max); if (p) $('#msTip', el).innerHTML = `<b>${esc(p.titel)}</b><small>${esc(p.tipp)}</small><a class="btn sm" href="${p.link}" style="margin-top:6px">+${p.max - p.punkte} holen</a>`; } catch (e) { }
  } },
  events: { emoji: '🎧', name: 'Auftritte', info: 'Nächste Gigs', render(el, D) {
    el.innerHTML = D.events.length ? `<div class="mlist">${D.events.map(e => `<div class="mrow"><span class="date-chip ${e.datum === heute() ? 'today' : ''}">${kurz(e.datum)}</span><div class="grow"><b>${esc(e.titel)}</b><small>${esc([e.ort, e.stadt, e.zeit].filter(Boolean).join(' · '))}</small></div>${e.ticket_url ? `<button class="iconbtn" data-cp="${esc(e.ticket_url)}">${icon('copy')}</button>` : ''}</div>`).join('')}</div>` : '<p class="mleer">Keine Auftritte geplant. <a href="#/events">Eintragen →</a></p>';
    $$('[data-cp]', el).forEach(b => b.onclick = () => copy(b.dataset.cp, 'Ticket-Link kopiert'));
  } },
  ideen: { emoji: '💡', name: 'Top-Ideen', info: 'Die besten offenen Ideen', render(el, D) {
    el.innerHTML = D.ideen.length ? `<div class="mlist">${D.ideen.map(i => `<div class="mrow"><span class="badge acc">${i.wirkung * 2 - i.aufwand}</span><div class="grow"><b>${esc(i.titel)}</b><small>${esc(i.format || '')}</small></div><button class="btn sm" data-p="${i.id}">Planen</button></div>`).join('')}</div>` : '<p class="mleer">Ideen-Pool ist leer.</p>';
    $$('[data-p]', el).forEach(b => b.onclick = () => { const i = D.ideen.find(x => String(x.id) === b.dataset.p); const v = VORLAGEN.find(x => x.name === i.format); postForm({ titel: i.titel, vorlage: v?.id, notizen: i.beschreibung, datum: addDays(heute(), 1), status: 'skript' }, async () => { await api('idea_save', { ...i, status: 'geplant' }); route(); }); });
  } },
  idee: { emoji: '📝', name: 'Idee festhalten', info: 'Eingabefeld – Gedanke rein, fertig', render(el) {
    el.innerHTML = `<form class="mquick"><input placeholder="Idee in einem Satz …" maxlength="190"><button class="btn primary sm">Rein</button></form>`;
    $('form', el).onsubmit = async e => { e.preventDefault(); const i = $('input', el); if (!i.value.trim()) return; await api('idea_save', { titel: i.value.trim(), wirkung: 3, aufwand: 3, person: ME.user.name }); i.value = ''; toast('💡 Im Ideen-Pool'); };
  } },
  posteingang: { emoji: '📥', name: 'Posteingang', info: 'Wichtige neue Mails aus euren Postfächern', render(el, D) {
    const w = D.mails_wichtig || [], n = (D.posteingang || []).reduce((a, x) => a + +x.n, 0);
    el.innerHTML = w.length ? `<div class="mlist">${w.map(x => `<a class="mrow" href="#/posteingang/${x.id}"><span class="date-chip">${(MAIL_KAT[x.kategorie] || ['✉️'])[0]}</span><div class="grow"><b>${esc(x.von_name || x.von)}</b><small>${esc(x.betreff)}</small></div></a>`).join('')}</div>${n > w.length ? `<a class="mmehr" href="#/posteingang">${n} neue insgesamt →</a>` : ''}`
      : `<p class="mleer">${n ? `${n} neue Mail${n > 1 ? 's' : ''}, nichts Dringendes. <a href="#/posteingang">Ansehen</a>` : ME.hat_postfach ? 'Nichts Neues im Postfach 👍' : 'Noch kein Postfach verbunden. <a href="#/verbindungen">Verbinden</a>'}</p>`;
  } },
  serie: { emoji: '🔥', name: 'Posting-Serie', info: 'Wochen in Folge mit erreichtem Posting-Ziel', render(el, D) {
    el.innerHTML = serieKarte(D.serie, true) || '<p class="mleer">Noch keine Daten.</p>';
  } },
  hook: { emoji: '🪝', name: 'Hook des Tages', info: 'Fertiger Hook aus deinen Formaten', render(el, D) {
    const zeigen = () => {
      const v = zufall(VORLAGEN.filter(x => !x.story && (!x.release || D.naechster_release))), thema = zufall(THEMEN);
      const ctx = { thema, titel: D.naechster_release?.titel, datum: D.naechster_release?.datum, tage: D.naechster_release ? tageBis(D.naechster_release.datum) : undefined };
      el.innerHTML = `<div class="mhook">„${esc(fuellen(zufall(v.hooks), ctx))}“</div><small class="muted">${SAEULEN[v.saeule].emoji} ${esc(v.name)} · ${esc(v.dauer)}</small>
        <div class="mbtns"><button class="btn sm" data-n>🎲 Anderer</button><button class="btn sm primary" data-p>Planen</button></div>`;
      $('[data-n]', el).onclick = zeigen;
      $('[data-p]', el).onclick = () => postForm({ vorlage: v.id, datum: heute(), status: 'skript', thema, release_id: v.release ? D.naechster_release?.id : '' });
    };
    zeigen();
  } },
  einnahmen: { emoji: '💶', name: 'Einnahmen', info: 'Letzte 30 Tage', render(el, D) {
    el.innerHTML = `<div class="mbig">${euro(D.einnahmen30)}<small> in 30 Tagen</small></div><div class="mbtns"><button class="btn sm" data-e>+ Einnahme</button><a class="btn sm" href="#/einnahmen">Übersicht</a></div>`;
    $('[data-e]', el).onclick = SCHNELL.einnahme[2];
  } },
  saeulen: { emoji: '🎨', name: 'Content-Mix', info: 'Säulen der letzten 30 Tage', render(el, D) {
    el.innerHTML = saeulenMix((D.saeulen30 || []).map(x => ({ saeule: x.saeule, n: x.n, datum: heute() })));
  } },
  followups: { emoji: '📬', name: 'Nachfassen', info: 'Kuratoren & Kontakte, bei denen du dich melden wolltest', render(el, D) {
    el.innerHTML = D.followups.length ? `<div class="mlist">${D.followups.map(f => `<a class="mrow" href="${f.art === 'pitch' ? '#/playlists/' + f.release_id : '#/kontakte'}"><span class="date-chip ${tageBis(f.followup) <= 0 ? 'over' : ''}">${kurz(f.followup)}</span><div class="grow"><b>${esc(f.titel)}</b><small>${esc(f.zusatz || '')}</small></div></a>`).join('')}</div>` : '<p class="mleer">Niemand wartet auf dich 👍</p>';
  } },
  schnell: { emoji: '⚡', name: 'Schnellzugriff', info: 'Deine Knöpfe für unterwegs', cfg: [['aktionen', 'Welche Knöpfe?', 'schnell']], render(el, D, cfg) {
    const a = (cfg.aktionen && cfg.aktionen.length ? cfg.aktionen : SCHNELL_STANDARD).filter(k => SCHNELL[k]);
    el.innerHTML = `<div class="mgridbtn">${a.map(k => `<button data-a="${k}"><span>${SCHNELL[k][0]}</span>${esc(SCHNELL[k][1])}</button>`).join('')}</div>`;
    $$('[data-a]', el).forEach(b => b.onclick = () => SCHNELL[b.dataset.a][2]());
  } },
  notiz: { emoji: '🗒', name: 'Notizzettel', info: 'Eigene Notiz, z. B. Setlist oder To-dos', cfg: [['text', 'Notiz', 'text']], render(el, D, cfg, speichern) {
    el.innerHTML = `<textarea class="mnotiz" rows="4" placeholder="Hier steht, was du dir merken willst …">${esc(cfg.text || '')}</textarea>`;
    $('textarea', el).oninput = e => speichern({ text: e.target.value });
  } },
};

const VORLAGEN_ANSICHTEN = {
  heute: { name: 'Heute', emoji: '☀️', widgets: ['vorschlaege', 'posteingang', 'serie', 'heute', 'aufgaben', 'schnell'] },
  release: { name: 'Release', emoji: '🚀', widgets: ['release', 'aufgaben', 'links', 'followups'] },
  studio: { name: 'Studio', emoji: '🎛', widgets: ['hook', 'idee', 'ideen', { typ: 'schnell', cfg: { aktionen: ['post', 'skript', 'wuerfel', 'woche', 'caption', 'story'] } }] },
  zahlen: { name: 'Zahlen', emoji: '📈', widgets: ['kpis', 'serie', 'wachstum', 'links', 'fans', 'einnahmen', 'score'] },
  gig: { name: 'Gig', emoji: '🎧', widgets: ['events', { typ: 'schnell', cfg: { aktionen: ['qr_fans', 'qr_bio', 'fan', 'support', 'einnahme', 'post'] } }, 'notiz', 'fans'] },
  woche: { name: 'Woche', emoji: '🗓', widgets: ['woche', 'saeulen', 'heute', 'ideen'] },
};
const neueId = () => Math.random().toString(36).slice(2, 9);
function ansichtAusVorlage(key) {
  const v = VORLAGEN_ANSICHTEN[key];
  return { id: neueId(), name: v.name, emoji: v.emoji, widgets: v.widgets.map(w => typeof w === 'string' ? { id: neueId(), typ: w, cfg: {} } : { id: neueId(), typ: w.typ, cfg: { ...w.cfg } }) };
}
function ansichten() {
  let a = prefs().ansichten;
  if (!Array.isArray(a) || !a.length) {
    // Standard-Ansichten einmal anlegen und merken, damit ihre IDs stabil bleiben
    a = ['heute', 'release', 'studio', 'zahlen'].map(ansichtAusVorlage);
    ME.prefs = { ...prefs(), ansichten: a };
    prefsSpeichern({ ansichten: a });
  }
  a.forEach(x => { x.widgets = Array.isArray(x.widgets) ? x.widgets : []; x.widgets.forEach(w => { if (!w.cfg || Array.isArray(w.cfg)) w.cfg = {}; if (!w.id) w.id = neueId(); }); });
  return a;
}

// ---------- Ansicht anzeigen ----------
VIEWS.m = async (view, id) => {
  const alle = ansichten();
  let akt = alle.find(a => a.id === (id || prefs().aktiv)) || alle[0];
  const D = await api('dashboard');
  view.classList.add('mview');
  const stunde = new Date().getHours();
  view.innerHTML = `
  <div class="mhead"><div><small>${stunde < 11 ? 'Guten Morgen' : stunde < 18 ? 'Hi' : 'Guten Abend'}, ${esc(ME.user.name.split(' ')[0])}</small><h1>${akt.emoji} ${esc(akt.name)}</h1></div>
    <button class="btn sm" id="mEdit">${icon('edit')} Anpassen</button></div>
  <div class="mtabs" id="mTabs">${alle.map(a => `<button data-id="${a.id}" class="${a.id === akt.id ? 'on' : ''}">${a.emoji} ${esc(a.name)}</button>`).join('')}<button data-neu title="Neue Ansicht">＋</button></div>
  <div class="mwidgets" id="mW">${akt.widgets.map(w => WIDGETS[w.typ] ? `<section class="mw" data-w="${w.id}"><header><span>${WIDGETS[w.typ].emoji} ${esc(w.titel || WIDGETS[w.typ].name)}</span></header><div class="mwb"></div></section>` : '').join('') || `<div class="empty">Diese Ansicht ist leer. <a href="#" id="mLeer">Bausteine hinzufügen →</a></div>`}</div>
  ${istMobil() ? '' : '<p class="muted" style="font-size:12.5px;margin-top:16px">Tipp: Am Handy öffnet „Start“ automatisch deine Ansichten. Wischen wechselt zwischen ihnen.</p>'}
  <p style="text-align:center;margin-top:18px"><a href="#/uebersicht" class="muted" style="font-size:13px">Klassische Übersicht →</a></p>`;
  for (const w of akt.widgets) {
    const box = $(`[data-w="${w.id}"] .mwb`, view);
    if (!box) continue;
    const speichern = teil => { w.cfg = { ...w.cfg, ...teil }; prefsSpeichern({ ansichten: alle }); };
    try { await WIDGETS[w.typ].render(box, D, w.cfg || {}, speichern); } catch (e) { box.innerHTML = `<p class="mleer">${esc(e.message)}</p>`; }
  }
  const wechseln = a => { prefsSpeichern({ aktiv: a.id }); location.hash = '#/' + (location.hash.startsWith('#/m') ? 'm' : 'dashboard') + '/' + a.id; };
  $$('#mTabs [data-id]').forEach(b => b.onclick = () => wechseln(alle.find(a => a.id === b.dataset.id)));
  $('#mTabs [data-neu]').onclick = () => neueAnsicht(alle);
  $('#mEdit').onclick = () => ansichtBearbeiten(alle, akt);
  const ml = $('#mLeer'); if (ml) ml.onclick = e => { e.preventDefault(); bausteinWaehlen(alle, akt); };
  $('#mTabs .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  // Wischen zwischen Ansichten
  let x0 = null, y0 = 0;
  const w = $('#mW');
  w.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  w.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    if (e.target.closest('canvas,input,textarea,.mweek')) return;
    const i = alle.indexOf(akt), n = alle[(i + (dx < 0 ? 1 : -1) + alle.length) % alle.length];
    if (n !== akt) wechseln(n);
  }, { passive: true });
};
// Start: am Handy die eigenen Ansichten, sonst die klassische Übersicht
VIEWS.uebersicht = VIEWS.dashboard;
VIEWS.dashboard = (view, id) => (istMobil() && prefs().mobil !== false) ? VIEWS.m(view, id) : VIEWS.uebersicht(view, id);

// ---------- Bearbeiten ----------
function neueAnsicht(alle) {
  const m = modal(`<div class="mh"><h2>Neue Ansicht</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <p class="muted" style="margin-top:-6px">Mit einer Vorlage starten oder leer – alles lässt sich danach ändern.</p>
    <div class="mvorlagen">${Object.entries(VORLAGEN_ANSICHTEN).map(([k, v]) => `<button data-k="${k}"><span>${v.emoji}</span><b>${v.name}</b><small>${v.widgets.map(w => WIDGETS[typeof w === 'string' ? w : w.typ].name).join(' · ')}</small></button>`).join('')}
      <button data-k=""><span>⬜</span><b>Leer</b><small>Selbst zusammenstellen</small></button></div>`, { wide: true });
  m.el.classList.add('sheet');
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  $$('[data-k]', m.el).forEach(b => b.onclick = () => {
    const a = b.dataset.k ? ansichtAusVorlage(b.dataset.k) : { id: neueId(), name: 'Meine Ansicht', emoji: '⭐', widgets: [] };
    alle.push(a); prefsSpeichern({ ansichten: alle, aktiv: a.id }, true);
    m.close(); location.hash = '#/m/' + a.id;
  });
}
function bausteinWaehlen(alle, akt, nachher) {
  const m = modal(`<div class="mh"><h2>Baustein hinzufügen</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <div class="mkatalog">${Object.entries(WIDGETS).map(([k, w]) => `<button data-t="${k}"><span>${w.emoji}</span><b>${w.name}</b><small>${esc(w.info)}</small>${akt.widgets.some(x => x.typ === k) ? '<em>schon drin</em>' : ''}</button>`).join('')}</div>`, { wide: true });
  m.el.classList.add('sheet');
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  $$('[data-t]', m.el).forEach(b => b.onclick = () => {
    akt.widgets.push({ id: neueId(), typ: b.dataset.t, cfg: {} });
    prefsSpeichern({ ansichten: alle }, true); m.close(); toast(WIDGETS[b.dataset.t].name + ' hinzugefügt');
    nachher ? nachher() : route();
  });
}
function bausteinEinstellen(alle, w, nachher) {
  const def = WIDGETS[w.typ];
  const felder = def.cfg || [];
  const m = modal(`<div class="mh"><h2>${def.emoji} ${esc(def.name)}</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <form class="form">
      <label>Überschrift<input name="titel" value="${esc(w.titel || '')}" placeholder="${esc(def.name)}"></label>
      ${felder.map(([k, l, typ]) => {
        if (typ === 'kennzahlen') return `<div class="fld">${l}<div class="chips">${ME.kennzahlen.map(([p, kz, pl, lab]) => { const key = p + '.' + kz; return `<label class="chip-btn ${(w.cfg[k] || []).includes(key) ? 'on' : ''}"><input type="checkbox" name="${k}" value="${key}" ${(w.cfg[k] || []).includes(key) ? 'checked' : ''} hidden>${pl} ${lab}</label>`; }).join('')}</div></div>`;
        if (typ === 'schnell') { const akt = w.cfg[k] && w.cfg[k].length ? w.cfg[k] : SCHNELL_STANDARD; return `<div class="fld">${l} <small>(Reihenfolge = Antippen-Reihenfolge)</small><div class="chips">${Object.entries(SCHNELL).map(([s, [e, n]]) => `<label class="chip-btn ${akt.includes(s) ? 'on' : ''}"><input type="checkbox" name="${k}" value="${s}" ${akt.includes(s) ? 'checked' : ''} hidden>${e} ${esc(n)}</label>`).join('')}</div></div>`; }
        if (typ === 'text') return `<label>${l}<textarea name="${k}" rows="5">${esc(w.cfg[k] || '')}</textarea></label>`;
        return `<label>${l}<select name="${k}">${typ.map(o => `<option ${String(o) === String(w.cfg[k] || 5) ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`;
      }).join('')}
      <div class="mf"><span></span><button class="btn primary">Fertig</button></div></form>`);
  m.el.classList.add('sheet');
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  // Chips: in Klick-Reihenfolge merken
  const reihenfolge = {};
  $$('.chip-btn input', m.el).forEach(c => {
    reihenfolge[c.name] ||= $$(`input[name="${c.name}"]:checked`, m.el).map(x => x.value);
    c.onchange = () => { c.parentElement.classList.toggle('on', c.checked); const r = reihenfolge[c.name]; c.checked ? r.push(c.value) : r.splice(r.indexOf(c.value), 1); };
  });
  $('form', m.el).onsubmit = e => {
    e.preventDefault();
    const f = e.target;
    w.titel = f.titel.value.trim();
    felder.forEach(([k, , typ]) => { if (Array.isArray(typ)) w.cfg[k] = f[k].value; else if (typ === 'text') w.cfg[k] = f[k].value; else w.cfg[k] = reihenfolge[k] || []; });
    prefsSpeichern({ ansichten: alle }, true); m.close(); nachher ? nachher() : route();
  };
}
function ansichtBearbeiten(alle, akt) {
  const m = modal(`<div class="mh"><h2>Ansichten anpassen</h2><button class="iconbtn" data-close>${icon('x')}</button></div><div id="aeBody"></div>`, { wide: true });
  m.el.classList.add('sheet');
  $$('[data-close]', m.el).forEach(b => b.onclick = () => { m.close(); route(); });
  const EMOJIS = ['☀️', '🚀', '🎛', '📈', '🎧', '🗓', '⭐', '🔥', '💡', '🎯', '💌', '🌙'];
  const zeichnen = () => {
    const i = alle.indexOf(akt);
    const tabs = meineTabs();
    $('#aeBody', m.el).innerHTML = `
      <div class="ae-sec"><h3>Diese Ansicht</h3>
        <div class="row2"><label class="fld">Name<input id="aeName" value="${esc(akt.name)}" maxlength="24"></label>
        <div class="fld">Symbol<div class="chips">${EMOJIS.map(e => `<button type="button" class="chip-btn ${e === akt.emoji ? 'on' : ''}" data-emo="${e}">${e}</button>`).join('')}</div></div></div>
        <ul class="ae-liste">${akt.widgets.map((w, j) => `<li><span class="ae-e">${WIDGETS[w.typ]?.emoji || '?'}</span><b>${esc(w.titel || WIDGETS[w.typ]?.name || w.typ)}</b>
          <button class="iconbtn" data-up="${j}" ${j === 0 ? 'disabled' : ''} title="Nach oben">↑</button><button class="iconbtn" data-down="${j}" ${j === akt.widgets.length - 1 ? 'disabled' : ''} title="Nach unten">↓</button>
          <button class="iconbtn" data-cfg="${j}" title="Einstellen">${icon('edit')}</button><button class="iconbtn" data-rm="${j}" title="Entfernen">${icon('x')}</button></li>`).join('') || '<li class="muted">Noch keine Bausteine.</li>'}</ul>
        <button class="btn sm primary" id="aeAdd">${icon('plus')} Baustein hinzufügen</button>
      </div>
      <div class="ae-sec"><h3>Alle Ansichten <small class="muted">(Reihenfolge = Wisch-Reihenfolge)</small></h3>
        <ul class="ae-liste">${alle.map((a, j) => `<li class="${a === akt ? 'on' : ''}"><span class="ae-e">${a.emoji}</span><b data-wahl="${j}" style="cursor:pointer">${esc(a.name)}</b><small class="muted">${a.widgets.length} Bausteine</small>
          <button class="iconbtn" data-aup="${j}" ${j === 0 ? 'disabled' : ''}>↑</button><button class="iconbtn" data-adown="${j}" ${j === alle.length - 1 ? 'disabled' : ''}>↓</button><button class="iconbtn" data-adup="${j}" title="Duplizieren">⧉</button>
          ${alle.length > 1 ? `<button class="iconbtn" data-adel="${j}" title="Löschen">${icon('trash')}</button>` : ''}</li>`).join('')}</ul>
        <button class="btn sm" id="aeNeu">${icon('plus')} Neue Ansicht</button>
      </div>
      <div class="ae-sec"><h3>Leiste unten (Handy)</h3><p class="muted" style="font-size:13px;margin-top:-4px">4 Plätze frei wählbar, „Mehr“ ist immer dabei.</p>
        <div class="ae-tabs">${[0, 1, 2, 3].map(n => `<select data-tab="${n}">${[['dashboard', 'Start'], ...NAV.filter(x => x[0] !== 'dashboard')].map(([k, l]) => `<option value="${k}" ${tabs[n] === k ? 'selected' : ''}>${esc(k === 'dashboard' ? 'Start' : l)}</option>`).join('')}</select>`).join('')}</div>
        <label class="check" style="margin-top:12px"><input type="checkbox" id="aeMobil" ${prefs().mobil !== false ? 'checked' : ''}> Am Handy mit meinen Ansichten starten (statt klassischer Übersicht)</label>
        <div class="actions" style="margin-top:10px"><button class="btn sm ghost" id="aeReset">Alles auf Standard zurücksetzen</button></div>
      </div>`;
    const B = $('#aeBody', m.el), sp = () => prefsSpeichern({ ansichten: alle });
    $('#aeName', B).oninput = e => { akt.name = e.target.value || 'Ansicht'; sp(); };
    $$('[data-emo]', B).forEach(b => b.onclick = () => { akt.emoji = b.dataset.emo; sp(); zeichnen(); });
    const tausch = (arr, a, b) => { [arr[a], arr[b]] = [arr[b], arr[a]]; };
    $$('[data-up]', B).forEach(b => b.onclick = () => { tausch(akt.widgets, +b.dataset.up, +b.dataset.up - 1); sp(); zeichnen(); });
    $$('[data-down]', B).forEach(b => b.onclick = () => { tausch(akt.widgets, +b.dataset.down, +b.dataset.down + 1); sp(); zeichnen(); });
    $$('[data-rm]', B).forEach(b => b.onclick = () => { akt.widgets.splice(+b.dataset.rm, 1); sp(); zeichnen(); });
    $$('[data-cfg]', B).forEach(b => b.onclick = () => bausteinEinstellen(alle, akt.widgets[+b.dataset.cfg], zeichnen));
    $('#aeAdd', B).onclick = () => bausteinWaehlen(alle, akt, zeichnen);
    $$('[data-wahl]', B).forEach(b => b.onclick = () => { akt = alle[+b.dataset.wahl]; prefsSpeichern({ aktiv: akt.id }); zeichnen(); });
    $$('[data-aup]', B).forEach(b => b.onclick = () => { tausch(alle, +b.dataset.aup, +b.dataset.aup - 1); sp(); zeichnen(); });
    $$('[data-adown]', B).forEach(b => b.onclick = () => { tausch(alle, +b.dataset.adown, +b.dataset.adown + 1); sp(); zeichnen(); });
    $$('[data-adup]', B).forEach(b => b.onclick = () => { const q = alle[+b.dataset.adup]; const k = JSON.parse(JSON.stringify(q)); k.id = neueId(); k.name = q.name + ' 2'; k.widgets.forEach(w => w.id = neueId()); alle.splice(+b.dataset.adup + 1, 0, k); sp(); zeichnen(); });
    $$('[data-adel]', B).forEach(b => b.onclick = () => { if (!confirm('Ansicht löschen?')) return; const weg = alle.splice(+b.dataset.adel, 1)[0]; if (weg === akt) akt = alle[0]; prefsSpeichern({ ansichten: alle, aktiv: akt.id }); zeichnen(); });
    $('#aeNeu', B).onclick = () => { m.close(); neueAnsicht(alle); };
    $$('[data-tab]', B).forEach(s => s.onchange = () => { const t = $$('[data-tab]', B).map(x => x.value); prefsSpeichern({ tabs: t }, true); tabbarNeu(); });
    $('#aeMobil', B).onchange = e => prefsSpeichern({ mobil: e.target.checked });
    $('#aeReset', B).onclick = async () => { if (!confirm('Alle eigenen Ansichten und die Leiste zurücksetzen?')) return; await prefsSpeichern({ ansichten: null, tabs: null, aktiv: null, mobil: true }, true); m.close(); tabbarNeu(); if (location.hash === '#/dashboard') route(); else location.hash = '#/dashboard'; };
  };
  zeichnen();
}
function tabbarNeu() {
  const tb = $('.tabbar');
  if (!tb) return;
  tb.innerHTML = `${meineTabs().map(k => `<a href="#/${k}" data-nav="${k}">${icon(k === 'dashboard' && istMobil() ? 'm' : k)}<span>${tabName(k)}</span></a>`).join('')}<a href="#" id="mehr">${icon('menu')}<span>Mehr</span></a>`;
  $('#mehr').onclick = mehrMenue;
  const name = (location.hash.split('?')[0].split('/')[1]) || 'dashboard';
  $$('.tabbar [data-nav]').forEach(x => x.classList.toggle('on', x.dataset.nav === name));
}

// ---------- Schnell-Aktionen (Plus-Knopf) ----------
function ideeSchnell() {
  formModal({ title: '💡 Idee notieren', fields: [{ k: 'titel', label: 'Idee', req: true, ph: 'In einem Satz …' }, { k: 'format', label: 'Format (optional)', type: 'list', opts: FORMATE }],
    onSave: async d => { await api('idea_save', { ...d, wirkung: 3, aufwand: 3, person: ME.user.name }); toast('Im Ideen-Pool'); } });
}
function skriptZufall() {
  const v = zufall(VORLAGEN.filter(x => !x.story && !x.release)), txt = GEN.skript(v, { thema: zufall(THEMEN) });
  const m = modal(`<div class="mh"><h2>🎬 ${esc(v.name)}</h2><button class="iconbtn" data-close>${icon('x')}</button></div><pre class="pre">${esc(txt)}</pre>
    <div class="mf"><button class="btn ghost" id="sN">🎲 Anderes</button><div class="actions"><button class="btn" id="sC">${icon('copy')} Kopieren</button><button class="btn primary" id="sP">Planen</button></div></div>`);
  m.el.classList.add('sheet');
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  $('#sN', m.el).onclick = () => { m.close(); skriptZufall(); };
  $('#sC', m.el).onclick = () => copy(txt, 'Skript kopiert');
  $('#sP', m.el).onclick = () => { m.close(); postForm({ vorlage: v.id, datum: heute(), status: 'skript', notizen: txt }); };
}
function plusMenue() {
  const fav = prefs().plus && prefs().plus.length ? prefs().plus : ['post', 'idee', 'skript', 'zahlen', 'fan', 'support', 'einnahme', 'copy_bio'];
  const m = modal(`<div class="mh"><h2>Schnell …</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <div class="mgridbtn gross">${fav.filter(k => SCHNELL[k]).map(k => `<button data-a="${k}"><span>${SCHNELL[k][0]}</span>${esc(SCHNELL[k][1])}</button>`).join('')}</div>
    <p style="text-align:center;margin:14px 0 0"><a href="#" id="plusCfg" class="muted" style="font-size:13px">Knöpfe auswählen</a></p>`);
  m.el.classList.add('sheet');
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  $$('[data-a]', m.el).forEach(b => b.onclick = () => { m.close(); SCHNELL[b.dataset.a][2](); });
  $('#plusCfg', m.el).onclick = e => { e.preventDefault(); m.close(); const w = { typ: 'schnell', cfg: { aktionen: fav } }; bausteinEinstellen([], w, () => { prefsSpeichern({ plus: w.cfg.aktionen }, true); plusMenue(); }); };
}
function mehrMenue(e) {
  if (e) e.preventDefault();
  const m = modal(`<div class="mh"><h2>Mehr</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <nav class="nav mehr-nav">${NAV_GRUPPEN.map(([g, items]) => { const rest = items.filter(([k]) => !meineTabs().includes(k)); return rest.length ? (g ? `<div class="navg">${g}</div>` : '') + rest.map(([k, l]) => `<a href="#/${k}">${icon(k)}<span>${l}</span></a>`).join('') : ''; }).join('')}
    <a href="#" data-such>${icon('suche')}<span>Suchen</span></a><a href="#" data-anp>${icon('edit')}<span>Ansichten & Leiste anpassen</span></a><a href="#" data-out>${icon('x')}<span>Abmelden</span></a></nav>
    <p class="muted" style="font-size:12.5px;margin-bottom:0">${esc(ME.user.name)} · v${esc(ME.version)}</p>`);
  m.el.classList.add('sheet');
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  $$('.nav a[href^="#/"]', m.el).forEach(a => a.addEventListener('click', m.close));
  $('[data-such]', m.el).onclick = ev => { ev.preventDefault(); m.close(); sucheOeffnen(); };
  $('[data-anp]', m.el).onclick = ev => { ev.preventDefault(); m.close(); const alle = ansichten(); ansichtBearbeiten(alle, alle.find(a => a.id === prefs().aktiv) || alle[0]); };
  $('[data-out]', m.el).onclick = ev => { ev.preventDefault(); m.close(); $('#logout').click(); };
}

// Shell ergänzen: Plus-Knopf, eigene Leiste, Mehr-Menü
const _renderShellAlt = renderShell;
renderShell = function () {
  _renderShellAlt();
  const fab = document.createElement('button');
  fab.id = 'fab'; fab.className = 'fab'; fab.setAttribute('aria-label', 'Schnell hinzufügen'); fab.innerHTML = icon('plus');
  fab.onclick = plusMenue;
  $('.app').appendChild(fab);
  const tb = $('.tabbar');
  if (tb) {
    tb.innerHTML = `${meineTabs().map(k => `<a href="#/${k}" data-nav="${k}">${icon(k === 'dashboard' && istMobil() && prefs().mobil !== false ? 'm' : k)}<span>${tabName(k)}</span></a>`).join('')}<a href="#" id="mehr">${icon('menu')}<span>Mehr</span></a>`;
    $('#mehr').onclick = mehrMenue;
  }
};

boot();
