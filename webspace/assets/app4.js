/* Ozee HQ 1.4 – Posteingang, Verbindungen, Website-Baustein, Autopilot */
'use strict';

const MAIL_KAT = {
  booking: ['🎧', 'Booking & Gigs'], label: ['💿', 'Labels & Demos'], playlist: ['🎯', 'Playlists & Kuratoren'], kollab: ['🤝', 'Collabs & Remixe'],
  presse: ['📰', 'Presse & Radio'], fan: ['💌', 'Fans'], plattform: ['🔔', 'Plattformen'], newsletter: ['📨', 'Newsletter'], werbung: ['🚫', 'Promo-Angebote'], sonstiges: ['✉️', 'Sonstiges'],
};
const MAIL_ZU_KONTAKT = { booking: 'veranstalter', label: 'label', playlist: 'kurator', presse: 'presse', kollab: 'artist', fan: 'sonstige' };
const vorZeit = z => {
  if (!z) return '–';
  const s = (Date.now() - new Date(z.replace(' ', 'T')).getTime()) / 1000;
  if (s < 90) return 'gerade eben';
  if (s < 3600) return `vor ${Math.round(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.round(s / 3600)} Std.`;
  if (s < 7 * 86400) return `vor ${Math.round(s / 86400)} Tag${s >= 1.5 * 86400 ? 'en' : ''}`;
  return datum(z.slice(0, 10));
};
const mailZeit = z => {
  const d = z.slice(0, 10);
  return d === heute() ? z.slice(11, 16) : (tageBis(d) > -7 ? kurz(d) : datum(d));
};

// =====================================================================
// Ungelesen-Zähler in der Navigation + Abruf im Hintergrund
// =====================================================================
function postBadge(n) {
  if (ME) ME.posteingang_neu = n;
  $$('[data-nav="posteingang"], a[href="#/posteingang"]').forEach(a => {
    let b = $('.navbadge', a);
    if (!n) { b?.remove(); return; }
    if (!b) { b = document.createElement('em'); b.className = 'navbadge'; a.appendChild(b); }
    b.textContent = n > 99 ? '99+' : n;
  });
}
let postTimer = null;
async function postHintergrund() {
  if (!ME || !ME.hat_postfach) return;
  try { const r = await api('mail_sync', { auto: 1 }, { quiet: true }); postBadge(r.neu); }
  catch (e) { /* still */ }
}
const _renderShell14 = renderShell;
renderShell = function () {
  _renderShell14();
  postBadge(ME.posteingang_neu || 0);
  clearInterval(postTimer);
  if (ME.hat_postfach) { setTimeout(postHintergrund, 2500); postTimer = setInterval(postHintergrund, 10 * 60 * 1000); }
};

// Vorschläge auf der Übersicht: wichtige Mails zuerst
if (typeof dashVorschlaege === 'function') {
  const _dv = dashVorschlaege;
  dashVorschlaege = d => {
    const v = _dv(d), w = d.mails_wichtig || [];
    if (w.length) v.unshift({ icon: '📥', titel: w.length === 1 ? `Mail von ${w[0].von_name || w[0].von}` : `${w.length} wichtige Mails`, text: w.length === 1 ? (w[0].hinweis || w[0].betreff) : w.slice(0, 2).map(x => (MAIL_KAT[x.kategorie] || [''])[0] + ' ' + (x.von_name || x.von)).join(', '), knopf: 'Lesen', href: w.length === 1 ? '#/posteingang/' + w[0].id : '#/posteingang?kat=wichtig' });
    return v.slice(0, 4);
  };
}
if (typeof dashExtras === 'function') {
  const _de = dashExtras;
  dashExtras = d => {
    const t = d.termine || [];
    const box = t.length ? `<div class="panel" style="margin-bottom:16px"><div class="ph"><h2>📅 Diese Woche im Kalender</h2><a class="btn sm" href="#/verbindungen">Kalender</a></div>
      <div class="termine">${t.map(x => `<div class="termin"><b>${kurz(x.start.slice(0, 10))}</b><span>${+x.ganztags ? 'ganztags' : x.start.slice(11, 16)}</span><div>${esc(x.titel)}${x.ort ? `<small>${esc(x.ort)}</small>` : ''}</div></div>`).join('')}</div></div>` : '';
    const html = _de(d), sk = typeof serieKarte === 'function' ? serieKarte(d.serie) : '';
    return sk && html.startsWith(sk) ? sk + box + html.slice(sk.length) : box + html;
  };
}

// =====================================================================
// Posteingang
// =====================================================================
VIEWS.posteingang = async (view, id) => {
  const qp = new URLSearchParams((location.hash.split('?')[1]) || '');
  let filter = { kat: qp.get('kat') || '', status: 'offen', q: '' };
  const admin = ME.user.rolle === 'admin';
  view.innerHTML = `<div class="head"><div><h1>Posteingang</h1><p id="pInfo">Lädt …</p></div>
    <div class="actions"><button class="btn sm" id="pSync">${icon('sync')} Abrufen</button><a class="btn sm" href="#/verbindungen">${icon('verbindungen')} Postfächer</a></div></div>
    <div id="pBody"></div>`;
  const laden = async () => {
    const qs = '&status=' + filter.status + (filter.kat ? '&kat=' + filter.kat : '') + (filter.q ? '&q=' + encodeURIComponent(filter.q) : '');
    const d = await api('posteingang', null, { qs });
    postBadge(d.neu);
    const z = Object.fromEntries(d.zaehler.map(x => [x.kategorie, x]));
    const wichtigN = ['booking', 'label', 'playlist', 'kollab', 'presse', 'fan'].reduce((a, k) => a + +(z[k]?.n || 0), 0);
    const fehler = d.konten.filter(k => k.fehler);
    $('#pInfo').innerHTML = d.konten.length ? d.konten.map(k => `${esc(k.name)} · ${k.fehler ? '<span class="bad">Fehler</span>' : 'abgerufen ' + vorZeit(k.abruf)}`).join(' &nbsp;|&nbsp; ') : 'Noch kein Postfach verbunden';
    if (!d.konten.length) {
      $('#pBody').innerHTML = `<div class="panel leerkarte"><div style="font-size:40px">📥</div><h2>Alle Mails an einem Ort</h2>
        <p class="muted">Verbinde <b>ozeemusic.contact@gmail.com</b> und <b>info@ozeemusic.com</b>. Das HQ liest mit, sortiert nach Booking, Labels, Kuratoren, Fans und Promo-Spam – und ordnet Antworten auf Playlist-Pitches automatisch zu. Im Postfach selbst ändert sich nichts.</p>
        ${admin ? `<button class="btn primary" id="pNeu">${icon('plus')} Postfach verbinden</button>` : '<p class="muted">Ein Admin kann das unter „Verbindungen“ einrichten.</p>'}</div>`;
      if (admin) $('#pNeu').onclick = () => postfachForm({}, () => route());
      return;
    }
    $('#pBody').innerHTML = `
      ${fehler.map(k => `<div class="alert" style="margin-bottom:12px">${esc(k.name)}: ${esc(k.fehler)} – <a href="#/verbindungen">Postfach prüfen</a></div>`).join('')}
      <div class="ptools">
        <div class="chips">
          <button class="chip-btn ${filter.kat === 'wichtig' ? 'on' : ''}" data-k="wichtig">⭐ Wichtig ${wichtigN ? `<b>${wichtigN}</b>` : ''}</button>
          <button class="chip-btn ${filter.kat === '' ? 'on' : ''}" data-k="">Alle</button>
          ${Object.entries(MAIL_KAT).filter(([k]) => z[k] || filter.kat === k).map(([k, [e, n]]) => `<button class="chip-btn ${filter.kat === k ? 'on' : ''}" data-k="${k}">${e} ${n} <b>${z[k]?.n || 0}</b></button>`).join('')}
        </div>
        <div class="ptools-r"><input type="search" id="pQ" placeholder="Suchen …" value="${esc(filter.q)}">
          <select id="pSt"><option value="offen">Offen</option><option value="neu">Ungelesen</option><option value="erledigt">Erledigt</option><option value="alle">Alle</option></select></div>
      </div>
      ${d.rows.length ? `<div class="panel mails">${d.rows.map(m => `<a class="mailz ${m.status}" href="#/posteingang/${m.id}" data-id="${m.id}">
          <span class="mkat" title="${esc(MAIL_KAT[m.kategorie]?.[1] || '')}">${MAIL_KAT[m.kategorie]?.[0] || '✉️'}</span>
          <div class="mmitte"><div class="mvon"><b>${esc(m.von_name || m.von)}</b>${m.kontakt_id ? '<span class="badge good">Kontakt</span>' : ''}${m.bezug?.startsWith('pitch') ? '<span class="badge">Pitch</span>' : ''}${+m.anhaenge ? ' 📎' : ''}</div>
            <div class="mbetr">${esc(m.betreff)}</div>
            <div class="mvor">${m.hinweis ? `<em>${esc(m.hinweis)}</em> · ` : ''}${esc(m.vorschau)}</div></div>
          <div class="mrechts"><span>${mailZeit(m.datum)}</span>${m.status !== 'erledigt' ? `<button class="iconbtn" data-erl="${m.id}" title="Erledigt">${icon('check')}</button>` : ''}</div></a>`).join('')}</div>
          ${['werbung', 'newsletter', 'plattform'].includes(filter.kat) && filter.status !== 'erledigt' ? `<button class="btn sm" id="pAlle" style="margin-top:10px">Alle ${esc(MAIL_KAT[filter.kat][1])} als erledigt markieren</button>` : ''}`
        : `<div class="empty">${filter.kat || filter.q ? 'Nichts gefunden.' : 'Alles erledigt – Posteingang leer 🎉'}</div>`}`;
    $('#pSt').value = filter.status;
    $$('[data-k]').forEach(b => b.onclick = () => { filter.kat = b.dataset.k; laden(); });
    $('#pSt').onchange = e => { filter.status = e.target.value; laden(); };
    let t; $('#pQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { filter.q = e.target.value.trim(); laden().then(() => { const q = $('#pQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 300); };
    $$('[data-erl]').forEach(b => b.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); const r = await api('mail_status', { id: b.dataset.erl, status: 'erledigt' }); postBadge(r.neu); b.closest('.mailz').remove(); });
    $$('.mailz').forEach(a => a.onclick = ev => { ev.preventDefault(); mailOeffnen(a.dataset.id, laden); });
    const alle = $('#pAlle'); if (alle) alle.onclick = async () => { const r = await api('mail_aufraeumen', { kategorie: filter.kat }); toast(`${r.n} erledigt`); laden(); };
  };
  $('#pSync').onclick = async e => {
    e.target.disabled = true;
    try {
      const r = await api('mail_sync', {});
      const n = Object.values(r.ergebnis).reduce((a, x) => a + (x.neu || 0), 0);
      const f = Object.entries(r.ergebnis).filter(([, x]) => x.fehler);
      f.length ? toast(f.map(([k, x]) => k + ': ' + x.fehler).join(' · '), true) : toast(n ? `${n} neue Mail${n > 1 ? 's' : ''}` : 'Nichts Neues');
      await laden();
    } finally { e.target.disabled = false; }
  };
  await laden();
  if (id) mailOeffnen(id, laden);
};

function linkify(text) {
  return esc(text).replace(/https?:\/\/[^\s<>"')\]]+/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.length > 70 ? u.slice(0, 67) + '…' : u}</a>`);
}
function mailKoerper(text) {
  // Zitierte Antworten (> …) und alles ab „Am … schrieb“ einklappen
  const zeilen = String(text || '').split('\n');
  let cut = zeilen.findIndex((z, i) => i > 2 && (/^(Am|On) .{6,120}(schrieb|wrote).{0,40}:?\s*$/.test(z) || /^-{2,}\s*(Original|Ursprüngliche)/i.test(z) || /^>/.test(z)));
  const haupt = cut > 0 ? zeilen.slice(0, cut).join('\n') : text;
  const rest = cut > 0 ? zeilen.slice(cut).join('\n') : '';
  return `<div class="mtext">${linkify(haupt.trim())}</div>${rest ? `<details class="mzitat"><summary>Frühere Nachricht anzeigen</summary><div class="mtext">${linkify(rest)}</div></details>` : ''}`;
}

async function mailOeffnen(id, nachher) {
  const m = await api('mail_get', null, { qs: '&id=' + id });
  if (m.war_neu) postBadge(Math.max(0, (ME.posteingang_neu || 1) - 1));
  const an = m.antwort_an || m.von;
  const mailto = (body = '') => `mailto:${encodeURIComponent(an)}?subject=${encodeURIComponent(/^(re|aw):/i.test(m.betreff) ? m.betreff : 'Re: ' + m.betreff)}${body ? '&body=' + encodeURIComponent(body.slice(0, 1800)) : ''}`;
  const kat = MAIL_KAT[m.kategorie] || MAIL_KAT.sonstiges;
  const mo = modal(`<div class="mh"><h2 style="font-size:18px;line-height:1.3">${esc(m.betreff)}</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <div class="mkopf"><div class="kav">${esc((m.von_name || m.von || '?')[0].toUpperCase())}</div>
      <div class="grow"><b>${esc(m.von_name || m.von)}</b> <span class="muted">&lt;${esc(m.von)}&gt;</span><br><small class="muted">${datum(m.datum.slice(0, 10), true)}, ${m.datum.slice(11, 16)} · an ${esc(m.konto_name)}${+m.anhaenge ? ` · 📎 ${m.anhaenge} Anhang${m.anhaenge > 1 ? 'e' : ''}` : ''}</small></div>
      <select id="mKat">${Object.entries(MAIL_KAT).map(([k, [e, n]]) => `<option value="${k}" ${k === m.kategorie ? 'selected' : ''}>${e} ${n}</option>`).join('')}</select></div>
    ${m.hinweis ? `<div class="note" style="margin:10px 0">${esc(m.hinweis)}</div>` : ''}
    <div class="maktionen">
      <a class="btn sm primary" href="${mailto()}">${icon('send')} Antworten</a>
      <button class="btn sm" id="mKi">${icon('assistent')} Antwort entwerfen</button>
      ${m.webmail ? `<a class="btn sm" href="${esc(m.webmail)}" target="_blank" rel="noopener">${icon('ext')} Im Postfach</a>` : ''}
      ${m.pitch && m.pitch.status !== 'drin' && m.pitch.status !== 'abgelehnt' ? `<button class="btn sm" data-pi="drin">🎉 In der Playlist</button><button class="btn sm" data-pi="abgelehnt">Abgesagt</button>` : ''}
      ${m.kategorie === 'booking' && !String(m.bezug || '').startsWith('event:') ? `<button class="btn sm" id="mGig">🎧 Als Auftritt anlegen</button>` : ''}
      ${m.kontakt ? `<a class="btn sm" href="#/kontakte">👤 ${esc(m.kontakt.name)}</a>` : `<button class="btn sm" id="mKon">${icon('plus')} Als Kontakt</button>`}
      <button class="btn sm ${m.status === 'erledigt' ? '' : 'ghost'}" id="mErl">${icon('check')} ${m.status === 'erledigt' ? 'Wieder öffnen' : 'Erledigt'}</button>
    </div>
    <div id="mEntwurf"></div>
    ${mailKoerper(m.text)}
    ${m.verlauf.length ? `<hr><h3 style="font-size:14px">Frühere Mails von ${esc(m.von_name || m.von)}</h3><ul class="list">${m.verlauf.map(x => `<li><a href="#" data-alt="${x.id}" class="grow">${esc(x.betreff)}</a><small class="muted">${datum(x.datum.slice(0, 10))}</small></li>`).join('')}</ul>` : ''}`, { wide: true });
  mo.el.classList.add('mailmodal');
  const fertig = () => { if (nachher) nachher(); };
  $$('[data-close]', mo.el).forEach(b => b.onclick = () => { mo.close(); fertig(); });
  if (location.hash !== '#/posteingang/' + m.id && location.hash.startsWith('#/posteingang')) history.replaceState(null, '', '#/posteingang/' + m.id);
  $('#mKat', mo.el).onchange = async e => {
    const k = e.target.value;
    const regel = confirm(`Mails von ${m.von} künftig immer als „${MAIL_KAT[k][1]}“ einsortieren?\n\nOK = immer · Abbrechen = nur diese Mail`) ? 'absender' : '';
    const r = await api('mail_kategorie', { id: m.id, kategorie: k, regel });
    toast(regel ? `Gemerkt${r.weitere ? ` – ${r.weitere} weitere umsortiert` : ''}` : 'Umsortiert');
  };
  $('#mErl', mo.el).onclick = async () => { const r = await api('mail_status', { id: m.id, status: m.status === 'erledigt' ? 'gelesen' : 'erledigt' }); postBadge(r.neu); mo.close(); fertig(); };
  $$('[data-pi]', mo.el).forEach(b => b.onclick = async () => {
    await api('pitch_save', { id: m.pitch.id, status: b.dataset.pi });
    await api('mail_status', { id: m.id, status: 'erledigt' });
    toast(b.dataset.pi === 'drin' ? `„${m.pitch.titel}“ ist in „${m.pitch.playlist}“ 🎉` : 'Als Absage eingetragen');
    mo.close(); fertig();
  });
  const gig = $('#mGig', mo.el);
  if (gig) gig.onclick = () => formModal({
    title: 'Auftritt aus Anfrage', values: { titel: m.betreff.replace(/^(re|aw|fwd?|wg):\s*/i, '').slice(0, 120), datum: m.termin || '', oeffentlich: 0 },
    intro: '<p class="muted" style="margin-top:-6px;font-size:13px">Wird erst mal nicht öffentlich angelegt. Sobald der Gig fix ist, unter „Auftritte“ auf öffentlich stellen – dann erscheint er auf Website, Bio-Seite und EPK.</p>',
    fields: [{ k: 'titel', label: 'Titel / Event', req: true }, { k: 'datum', label: 'Datum', type: 'date', half: true }, { k: 'zeit', label: 'Uhrzeit', ph: '23:00', half: true },
      { k: 'ort', label: 'Location', half: true }, { k: 'stadt', label: 'Stadt', half: true }, { k: 'notiz', label: 'Notiz', type: 'textarea', rows: 2, ph: 'Gage, Set-Länge, Ansprechpartner …' }, { k: 'oeffentlich', label: 'Schon öffentlich zeigen', type: 'check' }],
    onSave: async d => { await api('mail_auftritt', { ...d, id: m.id }); toast('Auftritt angelegt'); },
  });
  const kon = $('#mKon', mo.el);
  if (kon) kon.onclick = () => formModal({
    title: 'Als Kontakt speichern', values: { name: m.von_name || m.von.split('@')[0], email: m.von, typ: MAIL_ZU_KONTAKT[m.kategorie] || 'sonstige', firma: '', notizen: 'Erste Mail: ' + m.betreff, letzter_kontakt: m.datum.slice(0, 10) },
    fields: [{ k: 'name', label: 'Name', req: true, half: true }, { k: 'typ', label: 'Typ', type: 'select', opts: typeof KONTAKT_TYPEN !== 'undefined' ? KONTAKT_TYPEN : { sonstige: 'Sonstige' }, half: true },
      { k: 'firma', label: 'Firma / Label / Club', half: true }, { k: 'email', label: 'E-Mail', half: true }, { k: 'followup', label: 'Nachfassen am', type: 'date', half: true }, { k: 'letzter_kontakt', label: 'Letzter Kontakt', type: 'date', half: true }, { k: 'notizen', label: 'Notizen', type: 'textarea', rows: 2 }],
    onSave: async d => { await api('contact_save', d); toast('Kontakt gespeichert – künftige Mails werden zugeordnet'); },
  });
  $$('[data-alt]', mo.el).forEach(a => a.onclick = e => { e.preventDefault(); mo.close(); mailOeffnen(a.dataset.alt, nachher); });
  $('#mKi', mo.el).onclick = async () => {
    const ziele = { booking: 'Interesse zeigen und nach Datum, Location, Set-Länge und Gage fragen', label: 'freundlich danken und nach den nächsten Schritten fragen', playlist: 'kurz und herzlich danken', kollab: 'Interesse zeigen und nächste Schritte vorschlagen', presse: 'zusagen und nach Details fragen', fan: 'persönlich und herzlich danken', werbung: 'höflich, aber klar absagen' };
    const box = $('#mEntwurf', mo.el);
    box.innerHTML = `<div class="entwurf"><label>Was soll die Antwort erreichen?<input id="eZiel" value="${esc(ziele[m.kategorie] || 'freundlich und professionell antworten')}"></label><button class="btn sm primary" id="eLos">${icon('wand')} Entwerfen</button></div>`;
    $('#eLos', box).onclick = async ev => {
      ev.target.disabled = true;
      try {
        const r = await api('mail_antwort', { id: m.id, ziel: $('#eZiel', box).value });
        if (r.ki) {
          box.innerHTML = `<div class="entwurf"><textarea id="eText" rows="9">${esc(r.text)}</textarea><div class="actions"><a class="btn sm primary" id="eMail" href="#">${icon('send')} In Mail-App öffnen</a><button class="btn sm" id="eCopy">${icon('copy')} Kopieren</button></div></div>`;
          $('#eMail', box).onclick = e => { e.currentTarget.href = mailto($('#eText', box).value); };
          $('#eCopy', box).onclick = () => copy($('#eText', box).value, 'Antwort kopiert');
        } else {
          box.innerHTML = `<div class="entwurf"><p class="muted" style="font-size:13px;margin:0 0 8px">${r.fehler ? esc(r.fehler) + ' – ' : ''}Ohne Claude-API-Schlüssel: Prompt kopieren, in Claude einfügen, Antwort zurück in die Mail.</p><div class="actions"><button class="btn sm primary" id="eP">${icon('copy')} Prompt für Claude kopieren</button><a class="btn sm" href="https://claude.ai/new" target="_blank" rel="noopener">${icon('ext')} Claude öffnen</a></div></div>`;
          $('#eP', box).onclick = () => copy(r.prompt, 'Prompt kopiert');
        }
      } finally { ev.target.disabled = false; }
    };
  };
}

// =====================================================================
// Verbindungen
// =====================================================================
function postfachForm(pf = {}, nachher) {
  const gmail = e => /@(gmail|googlemail)\.com$/i.test(e || '');
  const m = formModal({
    title: pf.id ? 'Postfach bearbeiten' : 'Postfach verbinden',
    values: { aktiv: 1, port: 993, ordner: 'INBOX', ...pf },
    intro: `<div class="note" style="margin-bottom:12px;font-size:13px" id="pfHilfe"></div>`,
    fields: [
      { k: 'email', label: 'E-Mail-Adresse', type: 'email', req: true, half: true, ph: 'info@ozeemusic.com' }, { k: 'name', label: 'Anzeigename', half: true, ph: 'Info' },
      { k: 'pass', label: 'Passwort', type: 'password', ph: pf.id ? 'leer lassen = bleibt' : '', help: 'Wird verschlüsselt gespeichert und nur zum Abrufen benutzt.' },
      { k: 'host', label: 'IMAP-Server', half: true, third: true, ph: 'automatisch' }, { k: 'port', label: 'Port', half: true, third: true }, { k: 'ordner', label: 'Ordner', half: true, third: true },
      { k: 'user', label: 'Benutzername (falls anders als die Adresse)', ph: 'meist leer lassen' },
      { k: 'aktiv', label: 'Regelmäßig abrufen', type: 'check' },
    ],
    onSave: async d => {
      const r = await api('postfach_save', { ...d, id: pf.id, abrufen: 1 });
      toast(`Verbunden ✓ ${r.im_postfach != null ? r.im_postfach + ' Mails im Postfach' : ''}${r.abruf ? ` · ${r.abruf.neu} der letzten 3 Wochen übernommen` : ''}`);
      ME.hat_postfach = true;
      nachher ? nachher() : route();
    },
    onDelete: pf.id ? async () => { await api('postfach_delete', { id: pf.id, mails: confirm('Auch die schon abgerufenen Mails dieses Postfachs im HQ löschen?') ? 1 : 0 }); route(); } : null,
  });
  const f = $('form', m.el);
  const hilfe = () => {
    const e = f.elements.email.value;
    $('#pfHilfe', m.el).innerHTML = gmail(e)
      ? `<b>Gmail:</b> Google lässt Programme nur mit einem <b>App-Passwort</b> rein (dein normales Passwort klappt nicht).<br>1. <a href="https://myaccount.google.com/signinoptions/twosv" target="_blank" rel="noopener">Bestätigung in zwei Schritten</a> einschalten (falls noch nicht).<br>2. <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">App-Passwort erstellen</a> → Name „Ozee HQ“ → die 16 Zeichen hier einfügen.`
      : /@ozeemusic\.com$/i.test(e) || !e ? `<b>Hostinger-Postfach (z. B. info@ozeemusic.com):</b> einfach das normale Passwort des Postfachs. Server: imap.hostinger.com, Port 993 – wird automatisch gesetzt. Passwort vergessen? hPanel → E-Mails → Postfach → Passwort ändern.`
        : 'Server und Port werden für Gmail, Hostinger, GMX, web.de, Outlook und iCloud automatisch gesetzt. Bei anderen Anbietern steht der IMAP-Server in deren Hilfe.';
  };
  f.elements.email.addEventListener('input', hilfe); hilfe();
  f.elements.host.placeholder = 'automatisch';
}

function kalenderForm(k = {}) {
  formModal({
    title: k.id ? 'Kalender bearbeiten' : 'Kalender ins HQ holen',
    values: { art: 'termine', oeffentlich: 1, ...k, url: k.url_kurz || '' },
    intro: `<div class="note" style="margin-bottom:12px;font-size:13px"><b>So findest du die Adresse in Google Kalender:</b> am Computer calendar.google.com → links beim Kalender auf ⋮ → <i>Einstellungen und Freigabe</i> → ganz unten <b>„Geheime Adresse im iCal-Format“</b> kopieren. Kein Google-Login im HQ nötig; die Adresse bleibt nur hier gespeichert.</div>`,
    fields: [
      { k: 'name', label: 'Name', ph: 'z. B. Ozee Gigs', half: true },
      { k: 'art', label: 'Was ist das für ein Kalender?', type: 'select', half: true, opts: { termine: 'Nur anzeigen (Studio, Shootings, Meetings …)', auftritte: 'Gig-Kalender → wird zu „Auftritte“' } },
      { k: 'url', label: 'Geheime iCal-Adresse', req: !k.id, ph: 'https://calendar.google.com/calendar/ical/…/basic.ics', help: k.id ? 'Leer lassen = bleibt.' : '' },
      { k: 'oeffentlich', label: 'Gigs aus diesem Kalender öffentlich zeigen (Website, Bio-Seite, EPK)', type: 'check' },
    ],
    onSave: async d => { const r = await api('kalender_save', { ...d, id: k.id }); toast(`✓ ${r.termine} Termine${r.neue_auftritte ? `, ${r.neue_auftritte} neue Auftritte` : ''}`); route(); },
    onDelete: k.id ? async () => { await api('kalender_delete', { id: k.id }); route(); } : null,
  });
}

VIEWS.verbindungen = async view => {
  const admin = ME.user.rolle === 'admin';
  const [v, pf, kal] = await Promise.all([api('verbindungen'), admin ? api('postfaecher_get') : { rows: [] }, api('kalender_get')]);
  const status = (an, fehler, zeit, txt = '') => fehler ? `<span class="vstat bad" title="${esc(fehler)}">● Fehler</span>` : an ? `<span class="vstat ok">● ${txt || 'verbunden'}${zeit ? ' · ' + vorZeit(zeit) : ''}</span>` : '<span class="vstat">○ nicht verbunden</span>';
  const abo = v.kalender_abo, webcal = abo.replace(/^https?:/, 'webcal:');
  const cronCmd = v.cron.url ? `curl -s "${v.cron.url}" >/dev/null` : '';
  const cronAlt = !v.cron.lauf || (Date.now() - new Date(v.cron.lauf.replace(' ', 'T'))) > 3 * 3600e3;
  const pl = [['spotify', 'Spotify', '#/einstellungen'], ['youtube', 'YouTube', '#/einstellungen'], ['instagram', 'Instagram', '#/kanaele'], ['tiktok', 'TikTok', '#/kanaele'], ['soundcloud', 'SoundCloud', '#/kanaele']];
  view.innerHTML = `
  <div class="head"><div><h1>Verbindungen</h1><p>Was mit dem HQ verbunden ist – und was automatisch passiert.</p></div></div>
  ${admin && cronAlt ? `<div class="note warnung" style="margin-bottom:16px">⏱ <b>Tipp:</b> Richte den stündlichen Abgleich ein (unten „Automatik“). Dann kommen Mails, Kalender und Release-Autopilot auch, wenn niemand das HQ offen hat.</div>` : ''}
  <div class="grid g2" style="align-items:start">
    <div class="grid" style="gap:16px">
      <div class="panel"><div class="ph"><h2>📥 Postfächer</h2>${admin ? `<button class="btn sm" id="vPf">${icon('plus')} Postfach</button>` : ''}</div>
        <p class="muted vtext">Neue Mails landen sortiert im <a href="#/posteingang">Posteingang</a>. Nur lesend – im Postfach selbst bleibt alles, wie es ist (auch „ungelesen“).</p>
        ${v.postfaecher.length ? `<ul class="list">${v.postfaecher.map(p => `<li><div class="grow"><div class="t">${esc(p.name || p.email)}</div><div class="s">${esc(p.email)}${p.fehler ? ` · <span class="bad">${esc(p.fehler)}</span>` : ''}</div></div>${status(p.aktiv, p.fehler, p.abruf, p.aktiv ? 'aktiv' : '')}${admin ? `<button class="btn sm" data-pf="${p.id}">${icon('edit')}</button>` : ''}</li>`).join('')}</ul>`
          : `<div class="empty" style="padding:14px">Vorschlag: <b>ozeemusic.contact@gmail.com</b> und <b>info@ozeemusic.com</b> verbinden.</div>`}
      </div>
      <div class="panel"><div class="ph"><h2>📅 Google Kalender</h2>${admin ? `<button class="btn sm" id="vKal">${icon('plus')} Kalender</button>` : ''}</div>
        <h3 class="vh3">Google → HQ</h3>
        <p class="muted vtext">Termine aus euren Kalendern erscheinen auf der Übersicht. Ein <b>Gig-Kalender</b> wird automatisch zu „Auftritte“ – und damit auf Website, Bio-Seite und EPK. Einmal in Google eintragen, überall aktuell.</p>
        ${kal.rows.length ? `<ul class="list">${kal.rows.map(k => `<li><div class="grow"><div class="t">${esc(k.name)} <span class="badge">${k.art === 'auftritte' ? '🎧 Gigs' : 'Termine'}</span></div><div class="s">${k.status.termine != null ? k.status.termine + ' Termine' : ''}${k.status.fehler ? ` · <span class="bad">${esc(k.status.fehler)}</span>` : ''}</div></div>${status(true, k.status.fehler, k.status.abruf, 'aktuell')}${admin ? `<button class="btn sm" data-kal="${k.id}">${icon('edit')}</button>` : ''}</li>`).join('')}</ul><button class="btn sm ghost" id="vKalSync" style="margin-top:6px">${icon('sync')} Jetzt abgleichen</button>` : '<p class="muted" style="font-size:13px">Noch kein Kalender verbunden.</p>'}
        <hr><h3 class="vh3">HQ → Google</h3>
        <p class="muted vtext">Releases, Release-Aufgaben, geplante Posts und Auftritte als Kalender-Abo – Google aktualisiert es von selbst (alle paar Stunden).</p>
        <div class="actions"><a class="btn sm primary" href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}" target="_blank" rel="noopener">${icon('plus')} In Google Kalender abonnieren</a><button class="btn sm" data-c="${esc(abo)}">${icon('copy')} Adresse kopieren</button><a class="btn sm ghost" href="${esc(webcal)}">iPhone / Mac</a></div>
      </div>
      <div class="panel"><div class="ph"><h2>🔗 Plattformen</h2></div>
        <ul class="list">${pl.map(([k, n, h]) => `<li><div class="grow"><div class="t">${n}</div>${v[k].user ? `<div class="s">@${esc(v[k].user)}</div>` : ''}</div>${status(v[k].an, v[k].fehler, v[k].zeit)}<a class="btn sm" href="${h}">${v[k].an ? 'Einstellen' : 'Verbinden'}</a></li>`).join('')}
          <li><div class="grow"><div class="t">Claude (KI)</div><div class="s">Antworten, Captions, Skripte direkt im HQ</div></div>${status(v.ki.an, null, null, 'aktiv')}<a class="btn sm" href="#/einstellungen">${v.ki.an ? 'Einstellen' : 'Schlüssel'}</a></li>
          <li><div class="grow"><div class="t">Mail-Versand</div><div class="s">${v.mail_versand.an ? esc(v.mail_versand.absender) : 'Für Fan-Bestätigungen, Newsletter, Wochenbericht'}</div></div>${status(v.mail_versand.an, null, null, 'eingerichtet')}<a class="btn sm" href="#/fans">Einstellen</a></li>
          <li><div class="grow"><div class="t">Website ozeemusic.com</div><div class="s">${v.website.releases} Releases im Feed</div></div><span class="vstat ok">● live</span><a class="btn sm" href="#/website">Baustein</a></li>
        </ul>
      </div>
    </div>
    <div class="grid" style="gap:16px">
      <div class="panel form" id="vPush"><div class="ph"><h2>🔔 Benachrichtigungen</h2>${status(v.push.an, null, null, 'aktiv')}</div>
        <p class="muted vtext" style="margin-top:0">Push aufs Handy, wenn eine Booking-Anfrage reinkommt, ein Release erscheint oder eine Verbindung hakt.</p>
        <label>Wohin?<select name="push_art" ${admin ? '' : 'disabled'}><option value="ntfy">Push aufs Handy (ntfy – kostenlos, ohne Konto)</option><option value="discord">Discord-Kanal (Webhook)</option><option value="json">Make / Zapier / eigener Webhook</option></select></label>
        <label>Adresse<div class="inline"><input name="push_url" value="${esc(v.push.url || '')}" placeholder="https://ntfy.sh/…" ${admin ? '' : 'disabled'}>${admin ? `<button type="button" class="btn sm" id="vNtfy">Neu erzeugen</button>` : ''}</div><small id="vPushHilfe"></small></label>
        <div class="checks">${Object.entries(v.push.alle_themen).map(([k, l]) => `<label class="check"><input type="checkbox" value="${k}" ${v.push.themen.includes(k) ? 'checked' : ''} ${admin ? '' : 'disabled'}> ${esc(l)}</label>`).join('')}</div>
        ${admin ? `<div class="actions"><button type="button" class="btn sm primary" id="vPushSave">Speichern</button><button type="button" class="btn sm" id="vPushTest">Test senden</button></div>` : ''}
      </div>
      <div class="panel form"><div class="ph"><h2>🤖 Autopilot</h2><span class="muted" style="font-size:12.5px">${v.autopilot.lauf ? 'zuletzt ' + vorZeit(v.autopilot.lauf) : ''}</span></div>
        <p class="muted vtext" style="margin-top:0">Am Release-Tag passiert automatisch:</p>
        <ul class="tipps" style="margin-top:0"><li>Status → „Veröffentlicht“, Benachrichtigung ans Team</li><li>Website und Bio-Seite zeigen den Release (über den Feed)</li><li>7 Tage vorher: Erinnerung mit offenen Aufgaben</li><li>Morgens: fällige Follow-ups gesammelt</li></ul>
        <label class="check"><input type="checkbox" id="apLink" ${v.autopilot.link ? 'checked' : ''} ${admin ? '' : 'disabled'}> Smart Link umstellen: Pre-Save raus, Spotify rein (sobald Spotify den Link liefert)</label>
        <label class="check"><input type="checkbox" id="apNl" ${v.autopilot.newsletter ? 'checked' : ''} ${admin ? '' : 'disabled'}> Newsletter-Entwurf „Out now“ anlegen (versendet wird erst, wenn ihr auf Senden drückt)</label>
        <div class="actions"><button class="btn sm" id="apJetzt">${icon('sync')} Jetzt prüfen</button></div>
      </div>
      ${admin ? `<div class="panel"><h2>⏱ Automatik (Cron-Job)</h2>
        <p class="muted vtext">${v.cron.lauf ? `Letzter Lauf: <b>${vorZeit(v.cron.lauf)}</b>.` : '<b>Läuft noch nicht.</b>'} Ohne Cron passiert alles nur, wenn jemand das HQ öffnet.</p>
        <p class="muted vtext">hPanel → <b>Erweitert → Cron-Jobs</b> → „Benutzerdefiniert“ → Häufigkeit <b>stündlich</b> (Minute 7, Stunde *) → Befehl:</p>
        <div class="url" style="margin-bottom:8px">${esc(cronCmd)}</div><button class="btn sm" data-c="${esc(cronCmd)}">${icon('copy')} Kopieren</button>
        <p class="muted" style="font-size:12.5px;margin-bottom:0">Jede Stunde: Postfächer, Kalender, Autopilot. Spotify, YouTube, Insta, TikTok, SoundCloud alle 6 Stunden. Montags der Wochenbericht.</p></div>` : ''}
      <div class="panel"><h2>📜 Was lief automatisch?</h2>
        ${v.protokoll.length ? `<ul class="protokoll">${v.protokoll.map(p => `<li><span>${vorZeit(p.zeit)}</span><b>${({ mail: '✉️', mail_wichtig: '📥', release: '🚀', kalender: '📅', fan: '💌', followup: '📬', fehler: '⚠️', verbindung: '🔗' })[p.thema] || '•'}</b><div>${p.link && p.link.includes('#/') ? `<a href="${esc(p.link.slice(p.link.indexOf('#/')))}">${esc(p.text)}</a>` : esc(p.text)}</div></li>`).join('')}</ul>` : '<p class="muted" style="font-size:13px">Noch nichts – hier erscheint, was das HQ selbstständig erledigt.</p>'}
      </div>
    </div>
  </div>`;
  $$('[data-c]', view).forEach(b => b.onclick = () => copy(b.dataset.c));
  if (admin) {
    $('#vPf').onclick = () => postfachForm();
    $$('[data-pf]', view).forEach(b => b.onclick = () => postfachForm(pf.rows.find(x => x.id === b.dataset.pf)));
    $('#vKal').onclick = () => kalenderForm();
    $$('[data-kal]', view).forEach(b => b.onclick = () => kalenderForm(kal.rows.find(x => x.id === b.dataset.kal)));
    const pbox = $('#vPush'), art = $('[name=push_art]', pbox), url = $('[name=push_url]', pbox);
    art.value = v.push.art || 'ntfy';
    const hilfe = () => {
      $('#vPushHilfe').innerHTML = art.value === 'ntfy'
        ? 'App <b>ntfy</b> installieren (<a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">iPhone</a> / <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">Android</a>) → „+“ → das Thema aus der Adresse abonnieren (der Teil nach ntfy.sh/). Wer das Thema kennt, kann mitlesen – deshalb ein zufälliger Name. Mehrere Leute können dasselbe Thema abonnieren.'
        : art.value === 'discord' ? 'Discord → Server-Einstellungen → Integrationen → Webhooks → „Neuer Webhook“ → Kanal wählen → URL kopieren.'
          : 'Sendet JSON (titel, text, link, zeit) per POST – z. B. an einen Make- oder Zapier-Webhook für alles Weitere (Slack, WhatsApp, Notion …).';
      $('#vNtfy').style.display = art.value === 'ntfy' ? '' : 'none';
    };
    art.onchange = hilfe; hilfe();
    $('#vNtfy').onclick = () => { const z = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 10); url.value = 'https://ntfy.sh/ozee-hq-' + z; };
    const themen = () => $$('.checks input:checked', pbox).map(i => i.value).join(',');
    $('#vPushSave').onclick = async () => { await api('settings_save', { push_art: art.value, push_url: url.value.trim(), push_themen: themen() }); toast('Gespeichert'); };
    $('#vPushTest').onclick = async () => { await api('push_test', { art: art.value, url: url.value.trim() }); toast('Test geschickt – angekommen?'); };
    $('#apLink').onchange = e => api('settings_save', { autopilot_link: e.target.checked ? '1' : '0' }).then(() => toast('Gespeichert'));
    $('#apNl').onchange = e => api('settings_save', { autopilot_newsletter: e.target.checked ? '1' : '0' }).then(() => toast('Gespeichert'));
  }
  const ks = $('#vKalSync'); if (ks) ks.onclick = async () => { ks.disabled = true; try { await api('kalender_sync', {}); toast('Kalender abgeglichen'); route(); } finally { ks.disabled = false; } };
  $('#apJetzt').onclick = async () => { const r = await api('autopilot_jetzt', {}); toast(r.log.length ? r.log.join(' · ') : 'Heute nichts zu tun'); route(); };
};

// =====================================================================
// Website-Baustein (ozeemusic.com)
// =====================================================================
VIEWS.website = async view => {
  const d = await api('website');
  const src = d.embed_url.replace(/\?.*$/, '');
  const BLOECKE = [
    ['neuester', 'Neuester Release', 'Großer Kasten mit Cover und Knöpfen. Vor dem Release: Countdown + Pre-Save (wenn „ankündigen“ gewählt).', '<div data-ozee="neuester" data-player="1"></div>'],
    ['releases', 'Alle Releases', 'Cover-Raster, neueste zuerst. data-anzahl = wie viele, data-art="alle" zeigt auch Features & Remixe.', '<div data-ozee="releases" data-anzahl="8"></div>'],
    ['auftritte', 'Auftritte', 'Kommende Gigs mit Ticket-Knopf. Kommen aus „Auftritte“ – oder direkt aus eurem Google-Gig-Kalender.', '<div data-ozee="auftritte"></div>'],
  ];
  const skript = `<script src="${src}" defer></script>`;
  const prompt = `Bitte baue in meine Website ozeemusic.com einen automatischen Release-Bereich ein. Die Daten kommen ab jetzt aus meiner Marketing-Plattform, ich muss die Website bei neuen Releases nicht mehr ändern.

1. Ersetze die fest eingetragene Release-/Musik-Liste durch:
${BLOECKE[1][3]}

2. Ganz oben im Musik-Bereich (oder auf der Startseite unter dem Hero) den neuesten Release:
${BLOECKE[0][3]}

3. Falls es einen Bereich für Auftritte/Tour gibt, dort:
${BLOECKE[2][3]}

4. Einmal vor </body> einfügen:
${skript}

Hinweise:
- Das Script rendert die Inhalte selbst (Cover, Titel, Knöpfe, Countdown). Es übernimmt Schrift und Textfarbe der Seite; die Akzentfarbe lässt sich per data-akzent="#hex" setzen, für helle Hintergründe data-stil="hell".
- Was im <div> schon drinsteht, bleibt sichtbar, falls der Feed einmal nicht erreichbar ist – gern dort eine kurze Fallback-Liste oder einen Link zu Spotify lassen.
- Feinschliff per CSS ist möglich über die Klassen .ozw-hero, .ozw-raster, .ozw-kachel, .ozw-gigs, .ozw-btn (Akzentfarbe: Variable --ozw-akzent).
- Danach bitte wie gewohnt das ZIP für den Upload erzeugen.`;
  const WEB = { auto: 'Ab Release-Tag', ankuendigen: 'Vorher ankündigen', nein: 'Nicht zeigen' };
  view.innerHTML = `
  <div class="head"><div><h1>Website-Baustein</h1><p>Einmal auf ozeemusic.com einbauen – danach kommen neue Releases und Gigs von selbst auf die Website.</p></div>
    <div class="actions"><a class="btn sm" href="${esc(d.feed_url)}" target="_blank" rel="noopener">${icon('ext')} Feed ansehen</a></div></div>
  <div class="grid g3" style="margin-bottom:16px">
    <div class="panel span2"><h2>So funktioniert's</h2>
      <ol class="schritte"><li><b>Einmalig:</b> Die drei Bausteine unten in die Website einfügen – am einfachsten: <i>Anleitung für Claude</i> kopieren und im Website-Chat einfügen. Danach wie gewohnt ein letztes Mal hochladen.</li>
        <li><b>Ab dann:</b> Release hier im HQ anlegen (oder Spotify findet ihn) → er steht automatisch auf der Website, mit Smart-Link-Knöpfen, Cover und Countdown.</li>
        <li><b>Klicks zählen mit:</b> Knöpfe auf der Website laufen über eure Smart Links mit Quelle „Website“ – in der Link-Statistik siehst du, was die Website bringt.</li></ol>
      <div class="actions"><button class="btn primary" id="wPrompt">${icon('copy')} Anleitung für Claude kopieren</button><button class="btn" id="wAlles">${icon('copy')} Nur den Code kopieren</button></div>
    </div>
    <div class="panel"><h2>Im Feed</h2><div class="kpi-mini"><b>${d.feed.releases.filter(r => r.art === 'eigen').length}</b> eigene Releases<br><b>${d.feed.releases.filter(r => r.art !== 'eigen').length}</b> Features & Remixe<br><b>${d.feed.auftritte.length}</b> kommende Auftritte<br><b>${d.feed.releases.filter(r => r.status === 'bald').length}</b> angekündigt</div>
      <p class="muted" style="font-size:12.5px;margin-bottom:0">Änderungen sind nach spätestens 5 Minuten auf der Website.</p></div>
  </div>
  ${BLOECKE.map(([k, n, info, code]) => `<div class="panel wblock"><div class="ph"><div><h2>${n}</h2><p class="muted" style="font-size:13px;margin:2px 0 0">${info}</p></div><button class="btn sm" data-code="${esc(code)}">${icon('copy')} Code</button></div>
    <code class="wcode">${esc(code)}</code><div class="wvorschau"><div data-ozee="${k}" ${k === 'neuester' ? 'data-player="1"' : k === 'releases' ? 'data-anzahl="8"' : ''}><p class="muted">Vorschau lädt …</p></div></div></div>`).join('')}
  <div class="panel"><div class="ph"><h2>Welche Releases zeigt die Website?</h2></div>
    <p class="muted" style="font-size:13px;margin-top:-4px">Standard: ab dem Release-Tag. „Vorher ankündigen“ zeigt ihn schon vorher mit Countdown und Pre-Save-Knopf (Pre-Save-Link im Smart Link hinterlegen).</p>
    <ul class="list">${d.releases.filter(r => r.datum).slice(0, 60).map(r => `<li>${r.cover_url ? `<img class="mini-cover" src="${esc(r.cover_url)}" alt="">` : '<span class="mini-cover"></span>'}<div class="grow"><div class="t">${esc(r.titel)} ${r.art !== 'eigen' ? '<span class="badge">Erscheint in</span>' : ''}</div><div class="s">${datum(r.datum)}${r.datum > heute() ? ' · <b>noch nicht erschienen</b>' : ''}${r.link_slug ? ' · Smart Link ✓' : ' · <a href="#/links">kein Smart Link</a>'}</div></div>
      <select data-web="${r.id}">${Object.entries(WEB).map(([k, l]) => `<option value="${k}" ${r.website === k ? 'selected' : ''}>${l}</option>`).join('')}</select></li>`).join('')}</ul>
  </div>`;
  $('#wPrompt').onclick = () => copy(prompt, 'Anleitung kopiert – im Website-Chat einfügen');
  $('#wAlles').onclick = () => copy(BLOECKE.map(b => b[3]).join('\n\n') + '\n\n' + skript, 'Code kopiert');
  $$('[data-code]', view).forEach(b => b.onclick = () => copy(b.dataset.code + '\n' + skript, 'Code kopiert'));
  $$('[data-web]', view).forEach(s => s.onchange = async () => { await api('release_website', { id: s.dataset.web, website: s.value }); toast('Gespeichert – Vorschau aktualisiert'); vorschau(true); });
  const vorschau = frisch => {
    if (window.OzeeHQ) { if (frisch) window.OzeeHQ.neu(); else window.OzeeHQ.rendern(view); return; }
    const s = document.createElement('script'); s.src = d.embed_url; s.defer = true; document.body.appendChild(s);
  };
  vorschau(false);
};
