/* Ozee HQ – Erweiterungen 1.1: KI-Assistent, Vorlagen, Kampagnen, Playlists, Kanäle, Fans, Branding, EPK, Kontakte, Auftritte, Einnahmen, Score */
'use strict';

const PITCH_STATUS = { vorgemerkt: 'Vorgemerkt', angefragt: 'Angefragt', drin: 'In der Playlist', abgelehnt: 'Abgelehnt' };
const euro = n => Number(n || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

// =====================================================================
// KI-Bausteine: mit API-Schlüssel direkt, sonst „Prompt für Claude“ (eigenes Abo, keine Kosten)
// =====================================================================
function kiKnoepfe(id, label) {
  return `<button type="button" class="btn sm ki" data-ki="${id}">${icon('assistent')} ${label || (ME.ki ? 'Mit KI erstellen' : 'Prompt für Claude')}</button>`;
}
function kiVerdrahten(root, id, promptFn, onResult) {
  const b = $(`[data-ki="${id}"]`, root);
  if (b) b.onclick = () => kiDialog(promptFn(), onResult);
}
let KI_KONTEXT = null;
async function kiDialog(prompt, onResult, titel = 'KI-Assistent') {
  if (!KI_KONTEXT) KI_KONTEXT = (await api('ki_status')).kontext;
  const voll = `${KI_KONTEXT}\n\nAufgabe:\n${prompt}`;
  const m = modal(`<div class="mh"><h2>${esc(titel)}</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <div id="kiBody"></div>`, { wide: true });
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  const body = $('#kiBody', m.el);
  const ergebnis = text => {
    body.innerHTML = `<label class="fld">Ergebnis (bearbeitbar)<textarea id="kiOut" rows="14">${esc(text)}</textarea></label>
      <div class="mf"><div>${ME.ki ? '<button type="button" class="btn ghost" id="kiNochmal">↻ Nochmal</button>' : ''}</div>
      <div class="actions"><button type="button" class="btn" id="kiCopy">${icon('copy')} Kopieren</button>${onResult ? '<button type="button" class="btn primary" id="kiTake">Übernehmen</button>' : ''}</div></div>`;
    $('#kiCopy', m.el).onclick = () => copy($('#kiOut', m.el).value);
    if (onResult) $('#kiTake', m.el).onclick = () => { onResult($('#kiOut', m.el).value); m.close(); toast('Übernommen'); };
    const n = $('#kiNochmal', m.el); if (n) n.onclick = laufen;
  };
  async function laufen() {
    body.innerHTML = '<div class="ki-laden"><span class="spinner"></span> Die KI schreibt …</div>';
    try { const r = await api('ki_run', { prompt }); ergebnis(r.text); }
    catch (e) { body.innerHTML = `<div class="alert">${esc(e.message)}</div>`; }
  }
  if (ME.ki) return laufen();
  body.innerHTML = `<p class="muted" style="margin-top:-6px">Kein API-Schlüssel hinterlegt – kein Problem: Prompt kopieren, in <a href="https://claude.ai/new" target="_blank" rel="noopener">Claude</a> einfügen (läuft über dein Abo), Antwort hier unten einfügen.</p>
    <label class="fld">Prompt<textarea rows="9" readonly id="kiPrompt">${esc(voll)}</textarea></label>
    <div class="actions" style="margin:10px 0 16px"><button type="button" class="btn primary" id="kiCp">${icon('copy')} Prompt kopieren</button><a class="btn" href="https://claude.ai/new" target="_blank" rel="noopener">${icon('ext')} Claude öffnen</a></div>
    ${onResult ? `<label class="fld">Antwort von Claude einfügen<textarea rows="8" id="kiIn" placeholder="Hier einfügen …"></textarea></label>
    <div class="mf"><div></div><button type="button" class="btn primary" id="kiTake2">Übernehmen</button></div>` : ''}`;
  $('#kiCp', m.el).onclick = () => copy(voll, 'Prompt kopiert – jetzt in Claude einfügen');
  if (onResult) $('#kiTake2', m.el).onclick = () => { const t = $('#kiIn', m.el).value.trim(); if (!t) return toast('Erst die Antwort einfügen', true); onResult(t); m.close(); toast('Übernommen'); };
}

// =====================================================================
// Übersicht: Vorschläge, Score, Säulen-Mix, Follow-ups
// =====================================================================
function dashVorschlaege(d) {
  const v = [];
  if (d.heute_geplant) v.push({ icon: '📅', titel: `Heute ${d.heute_geplant === 1 ? 'steht 1 Post' : 'stehen ' + d.heute_geplant + ' Posts'} an`, text: 'Hook und Ablauf liegen schon im Post bereit.', knopf: 'Zum Plan', href: '#/content' });
  const tageSeit = d.letzter_post ? -tageBis(d.letzter_post) : 99;
  if (tageSeit >= 3 && !d.heute_geplant) {
    const schnell = mischen(VORLAGEN.filter(x => x.aufwand <= 2 && x.wirkung >= 4 && !x.release && !x.story))[0];
    v.push({ icon: '⚡', titel: tageSeit >= 99 ? 'Erster Post? Starte mit etwas Schnellem' : `Seit ${tageSeit} Tagen nichts gepostet`, text: `Schnell gemacht und stark: „${schnell.name}“ (${schnell.dauer}).`, knopf: 'Für heute planen', post: { vorlage: schnell.id, datum: heute(), status: 'skript', plattform: schnell.plattformen[0] } });
  }
  const nr = d.naechster_release;
  if (nr) {
    const tb = tageBis(nr.datum);
    const pitches = (d.pitches_next || []).reduce((a, x) => a + +x.n, 0);
    if (tb <= 35 && !pitches) v.push({ icon: '🎯', titel: `Playlists für „${nr.titel}“ suchen`, text: `Noch ${tb} Tage – jetzt Kuratoren finden, dann bleibt Zeit fürs Pitchen.`, knopf: 'Playlist-Finder', href: '#/playlists/' + nr.id });
    if (tb <= 30 && tb >= 0) v.push({ icon: '🚀', titel: `Kampagne für „${nr.titel}“`, text: 'Ein Klick legt Teaser, Storys und Aufgaben für 14 oder 30 Tage an.', knopf: 'Release öffnen', href: '#/release/' + nr.id });
  }
  if ((d.followups || []).length) v.push({ icon: '📬', titel: `${d.followups.length} Follow-up${d.followups.length > 1 ? 's' : ''} fällig`, text: d.followups.slice(0, 2).map(f => f.titel).join(', ') + (d.followups.length > 2 ? ' …' : ''), knopf: 'Ansehen', href: d.followups[0].art === 'pitch' ? '#/playlists/' + d.followups[0].release_id : '#/kontakte' });
  if (d.zahlen_alt == null || d.zahlen_alt >= 7) v.push({ icon: '📈', titel: 'Zahlen der Woche eintragen', text: '2 Minuten aus Spotify for Artists – sonst stimmt die Kurve nicht.', knopf: 'Eintragen', href: '#/zahlen' });
  if (!d.fans_bestaetigt) v.push({ icon: '💌', titel: 'Eigene Fan-Liste starten', text: 'Fan-Box auf der Bio-Seite ist eingebaut – fehlt nur der Absender für die Bestätigungs-Mail.', knopf: 'Fans & Newsletter', href: '#/fans' });
  return v.slice(0, 4);
}
function scoreRing(score, gross = 92) {
  const r = 40, u = 2 * Math.PI * r, farbe = score >= 75 ? 'var(--good)' : score >= 50 ? 'var(--accent)' : 'var(--warn)';
  return `<svg viewBox="0 0 100 100" width="${gross}" height="${gross}" class="ring"><circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--panel2)" stroke-width="10"/>
    <circle cx="50" cy="50" r="${r}" fill="none" stroke="${farbe}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${u * score / 100} ${u}" transform="rotate(-90 50 50)"/>
    <text x="50" y="57" text-anchor="middle" font-size="24" font-weight="700" fill="var(--text)" font-family="var(--head)">${score}</text></svg>`;
}
function saeulenMix(rows) {
  const seit = addDays(heute(), -30), bis = addDays(heute(), 7);
  const z = {}; let n = 0;
  (rows || []).forEach(p => { if (p.saeule && p.datum >= seit && p.datum <= bis) { z[p.saeule] = (z[p.saeule] || 0) + (+p.n || 1); n += (+p.n || 1); } });
  if (!n) return `<div class="mixbar leer"><span class="muted">Säulen-Mix: Posts mit Vorlage planen, dann siehst du hier, ob die Mischung stimmt.</span></div>`;
  return `<div class="mix"><div class="mixbar">${Object.entries(SAEULEN).map(([k, s]) => z[k] ? `<i style="flex:${z[k]};background:${s.farbe}" title="${s.name}: ${z[k]}"></i>` : '').join('')}</div>
    <div class="mixleg">${Object.entries(SAEULEN).map(([k, s]) => { const ist = Math.round((z[k] || 0) / n * 100); return `<span><i style="background:${s.farbe}"></i>${s.emoji} ${s.name} <b>${ist}%</b><small> / Ziel ${s.ziel}%</small></span>`; }).join('')}</div></div>`;
}
function dashExtras(d) {
  const v = dashVorschlaege(d);
  const mixRows = (d.saeulen30 || []).map(x => ({ saeule: x.saeule, n: x.n, datum: heute() }));
  return `<div class="grid g3" style="margin-bottom:16px">
    <div class="panel span2 vorschlaege"><div class="ph"><h2>${icon('assistent')} Vorschläge für dich</h2><a class="btn sm" href="#/assistent">KI-Assistent</a></div>
      ${v.length ? `<div class="vgrid">${v.map((x, i) => `<div class="vcard"><div class="vi">${x.icon}</div><div><b>${esc(x.titel)}</b><p>${esc(x.text)}</p>${x.href ? `<a class="btn sm" href="${x.href}">${esc(x.knopf)}</a>` : `<button class="btn sm primary" data-vpost="${i}">${esc(x.knopf)}</button>`}</div></div>`).join('')}</div>` : '<div class="empty">Alles erledigt – stark! 🎉</div>'}
      <div style="margin-top:14px">${saeulenMix(mixRows)}</div></div>
    <div class="panel"><div class="ph"><h2>Profil-Score</h2><a class="btn sm" href="#/score">Details</a></div>
      <div style="display:flex;gap:16px;align-items:center">${scoreRing(d.score)}<p class="muted" style="font-size:13px;margin:0">Wie professionell wirkt dein Auftritt? Bio, Fotos, Kanäle, Posting-Rhythmus, Fan-Liste.</p></div>
      ${d.events && d.events.length ? `<hr><h3>Nächste Auftritte</h3><ul class="list">${d.events.map(e => `<li><span class="date-chip">${kurz(e.datum)}</span><div class="grow"><div class="t">${esc(e.titel)}</div><div class="s">${esc([e.ort, e.stadt].filter(Boolean).join(', '))}</div></div></li>`).join('')}</ul>` : ''}
      ${d.einnahmen30 ? `<hr><div class="muted" style="font-size:13px">Einnahmen 30 Tage</div><div class="big-count" style="font-size:24px">${euro(d.einnahmen30)}</div>` : ''}
    </div></div>`;
}
function dashBind(view, d) {
  const v = dashVorschlaege(d);
  $$('[data-vpost]', view).forEach(b => b.onclick = () => postForm(v[+b.dataset.vpost].post));
}

// =====================================================================
// Release: Kampagne mit einem Klick, Kampagnen-Check, Editorial-Pitch, DJ-Supports
// =====================================================================
async function releaseExtras(view, r) {
  const el = $('#relExtras', view);
  if (!el) return;
  const k = await api('kampagne', null, { qs: '&id=' + r.id });
  const z = k.ziele || {};
  const STAND = { gut: ['good', 'Im Plan'], knapp: ['warn', 'Knapp'], zurueck: ['bad', 'Hinter dem Ziel'], start: ['', 'Gerade gestartet'], unbekannt: ['', 'Keine Daten'] };
  const NAMEN = { klicks: 'Smart-Link-Klicks', follower: 'Neue Spotify-Follower', views: 'Views der Kampagnen-Posts', posts: 'Posts online', presaves: 'Pre-Save-Klicks' };
  const tipps = kampagnenTipps(k, r);
  el.innerHTML = `<div class="grid g3" style="margin-bottom:16px">
    <div class="panel kampagne-cta"><h2>🚀 Kampagne mit einem Klick</h2>
      <p class="muted" style="font-size:13.5px">Teaser, Storys, Release-Tag, Nachklapp und Promo-Aufgaben – alles mit Datum, Hook und Caption vorausgefüllt.</p>
      <div class="actions"><button class="btn primary" data-kamp="14">14-Tage-Plan</button><button class="btn" data-kamp="30">30-Tage-Plan</button></div>
      <hr><h3>Material</h3><div class="actions"><a class="btn sm" href="#/brand?story=${r.id}">${icon('brand')} Story-Grafiken</a><button class="btn sm" id="nlRel">${icon('fans')} Newsletter</button></div>
    </div>
    <div class="panel span2"><div class="ph"><h2>Kampagnen-Check</h2><span class="muted" style="font-size:12.5px">${datum(k.start)} – ${datum(k.ende)} · ${k.fortschritt}% der Zeit vorbei</span></div>
      ${Object.keys(k.stand).length ? `<div class="ziele">${Object.entries(k.stand).map(([key, s]) => `<div class="ziel-zeile"><div class="zl"><b>${NAMEN[key]}</b><span class="badge ${STAND[s.status][0]}">${STAND[s.status][1]}</span></div>
        <div class="progress big"><i style="width:${Math.min(100, s.ziel ? (s.ist || 0) / s.ziel * 100 : 0)}%"></i><em style="left:${Math.min(100, s.ziel ? s.soll_heute / s.ziel * 100 : 0)}%" title="Soll heute"></em></div>
        <div class="muted" style="font-size:12.5px">${fmt(s.ist)} von ${fmt(s.ziel)} · heute sollten es ~${fmt(s.soll_heute)} sein</div></div>`).join('')}</div>`
        : '<p class="muted">Setz Ziele – dann sagt dir die App, ob die Kampagne läuft, und schlägt Anpassungen vor.</p>'}
      ${tipps.length ? `<h3 style="margin-top:14px">Vorschläge</h3><ul class="tipps">${tipps.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
      <button class="btn sm" id="zieleBtn" style="margin-top:8px">🎯 Ziele ${Object.keys(z).length ? 'ändern' : 'festlegen'}</button>
    </div></div>
  <div class="grid g2" style="margin-bottom:16px">
    <div class="panel"><div class="ph"><h2>Spotify-Editorial-Pitch</h2><span class="muted" id="pitchZ" style="font-size:12.5px"></span></div>
      <p class="muted" style="font-size:13px;margin-top:-6px">In Spotify for Artists bis spätestens 7 Tage vor Release (max. 500 Zeichen). Antippen, was passt – der Text baut sich selbst.</p>
      <div class="chips" id="pitchChips">${['euphorisch', 'melodisch', 'emotional', 'energiegeladen', 'hymnisch', 'dunkel', 'sommerlich', 'nostalgisch'].map(x => `<button type="button" class="chip-btn" data-mood="${x}">${x}</button>`).join('')}</div>
      <div class="chips" style="margin-top:6px">${['Supersaw-Leads', 'Piano', 'Vocals', 'Big-Room-Drop', 'Breakdown mit Gänsehaut', 'Festival-Mainstage', 'Sunset-Set', 'Club'].map(x => `<button type="button" class="chip-btn" data-inst="${x}">${x}</button>`).join('')}</div>
      <textarea id="pitchText" rows="6" maxlength="500" style="margin-top:10px">${esc(r.pitch_text || '')}</textarea>
      <div class="actions" style="margin-top:8px"><button class="btn sm primary" id="pitchSave">Speichern</button><button class="btn sm" id="pitchCopy">${icon('copy')} Kopieren</button>${kiKnoepfe('kiPitch')}</div>
    </div>
    <div class="panel"><div class="ph"><h2>DJ-Supports</h2><button class="btn sm" id="supAdd">${icon('plus')} Support</button></div>
      ${r.supports && r.supports.length ? `<ul class="list">${r.supports.map(s => `<li><span class="date-chip">${s.datum ? kurz(s.datum) : '–'}</span><div class="grow"><div class="t">${esc(s.dj)}</div><div class="s">${esc(s.wo || '')}</div></div>
        ${s.link ? `<a class="iconbtn" href="${esc(s.link)}" target="_blank" rel="noopener">${icon('ext')}</a>` : ''}<button class="btn sm" data-suppost="${s.id}">Post daraus</button><button class="iconbtn" data-supdel="${s.id}">${icon('trash')}</button></li>`).join('')}</ul>`
        : '<p class="muted" style="font-size:13.5px">Wer hat den Track gespielt? 1001Tracklists, Radioshows, Festival-Sets – hier sammeln. Jeder Support ist ein fertiger Social-Proof-Post.</p>'}
    </div></div>`;

  $$('[data-kamp]', el).forEach(b => b.onclick = () => kampagneWizard(r, +b.dataset.kamp));
  $('#nlRel', el).onclick = () => newsletterForm(GEN.newsletter(r.datum > heute() ? 'presave' : 'release', { titel: r.titel, label: r.label, datum: datum(r.datum, true), tage: tageBis(r.datum), link: r.link ? ME.base + '/l/' + r.link.slug : r.spotify_url }), { release_id: r.id });
  $('#zieleBtn', el).onclick = () => formModal({
    title: 'Kampagnen-Ziele', values: { tage: 30, ...z },
    intro: '<p class="muted" style="margin-top:-6px;font-size:13.5px">Grobe Richtwerte für den Anfang: 300–500 Smart-Link-Klicks, 50–100 neue Follower, 6–10 Posts. Lieber ehrlich als utopisch.</p>',
    fields: [{ k: 'klicks', label: 'Smart-Link-Klicks', type: 'number', half: true }, { k: 'follower', label: 'Neue Spotify-Follower', type: 'number', half: true },
      { k: 'views', label: 'Views (alle Kampagnen-Posts)', type: 'number', half: true }, { k: 'posts', label: 'Posts online', type: 'number', half: true },
      { k: 'presaves', label: 'Pre-Save-Klicks', type: 'number', half: true }, { k: 'tage', label: 'Kampagnen-Dauer (Tage)', type: 'number', half: true }],
    onSave: async d => { await api('release_ziele_save', { id: r.id, ...d }); route(); },
  });
  // Editorial-Pitch-Baukasten
  const ta = $('#pitchText', el), zaehler = () => { $('#pitchZ', el).textContent = `${ta.value.length}/500 Zeichen`; };
  const gewaehlt = { mood: new Set(), inst: new Set() };
  const bauen = () => {
    const moods = [...gewaehlt.mood], inst = [...gewaehlt.inst];
    const dna = ME.dna || {};
    ta.value = `"${r.titel}" is ${moods.length ? 'an ' + moods.join(', ') : 'a'} ${dna.genre || 'progressive house'} track${inst.length ? ' built around ' + inst.join(', ') : ''}${r.label ? ', released on ' + r.label : ''}. ${dna.vibe ? 'It captures ' + dna.vibe + '. ' : ''}Made for ${inst.includes('Club') ? 'late-night club moments' : 'big festival moments'} – ${moods.includes('emotional') || moods.includes('melodisch') ? 'an emotional breakdown that explodes into a euphoric drop' : 'a driving build-up and a drop that hits hard'}. ${dna.referenzen ? 'For fans of ' + dna.referenzen + '. ' : ''}${ME.kuenstler} is building momentum with ${dna.labels || 'releases on Revealed Recordings, Interplay and Stardust'} and a growing producer community.`.slice(0, 500);
    zaehler();
  };
  $$('[data-mood],[data-inst]', el).forEach(b => b.onclick = () => { const set = b.dataset.mood ? gewaehlt.mood : gewaehlt.inst, x = b.dataset.mood || b.dataset.inst; set.has(x) ? set.delete(x) : set.add(x); b.classList.toggle('on'); bauen(); });
  ta.oninput = zaehler; zaehler();
  $('#pitchSave', el).onclick = async () => { await api('release_pitch_save', { id: r.id, pitch_text: ta.value }); toast('Pitch gespeichert'); };
  $('#pitchCopy', el).onclick = () => copy(ta.value, 'Pitch kopiert – jetzt in Spotify for Artists einfügen');
  kiVerdrahten(el, 'kiPitch', () => `Schreib einen Spotify-Editorial-Pitch (Englisch, max. 480 Zeichen) für „${r.titel}“${r.label ? ' (' + r.label + ')' : ''}, Release ${r.datum || 'bald'}. Stimmung: ${[...gewaehlt.mood].join(', ') || 'euphorisch, melodisch'}. Elemente: ${[...gewaehlt.inst].join(', ') || 'Supersaw-Leads, Breakdown, Festival-Drop'}. ${r.notizen ? 'Notizen: ' + r.notizen : ''}\nNur den Pitch-Text ausgeben, ohne Anführungszeichen.`, t => { ta.value = t.slice(0, 500); zaehler(); });
  // DJ-Supports
  $('#supAdd', el).onclick = () => formModal({ title: 'DJ-Support', values: { datum: heute() },
    fields: [{ k: 'dj', label: 'DJ / Artist', req: true }, { k: 'wo', label: 'Wo? (Festival, Radioshow, Club)', half: true }, { k: 'datum', label: 'Datum', type: 'date', half: true }, { k: 'link', label: 'Link (1001Tracklists, Video …)', type: 'url' }],
    onSave: async d => { await api('support_save', { ...d, release_id: r.id }); route(); } });
  $$('[data-supdel]', el).forEach(b => b.onclick = async () => { await api('support_delete', { id: b.dataset.supdel }); route(); });
  $$('[data-suppost]', el).forEach(b => b.onclick = () => { const s = r.supports.find(x => String(x.id) === b.dataset.suppost);
    postForm({ vorlage: 'track_in_the_wild', titel: `${s.dj} spielt ${r.titel}`, release_id: r.id, datum: heute(), status: 'skript', saeule: 'live', plattform: 'instagram',
      hook: `${r.titel} supported by ${s.dj} 🤯`, caption: `Huge thanks to ${s.dj} for playing "${r.titel}"${s.wo ? ' at ' + s.wo : ''} 🙏\n\nStream it – link in bio.`, notizen: s.link || '' }); });
}

function kampagnenTipps(k, r) {
  const t = [];
  const st = k.stand || {};
  if (!k.link) t.push(`Noch kein Smart Link – <a href="#/release/${r.id}" onclick="document.getElementById('mkLink')?.click();return false">jetzt anlegen</a>, sonst lassen sich Klicks nicht messen.`);
  if (k.klickrate != null && k.aufrufe >= 30 && k.klickrate < 35) t.push(`Nur ${k.klickrate}% der Besucher klicken auf deinem Smart Link. Spotify-Button nach oben, Text „Jetzt anhören“, Cover groß – und ein Pre-Save mit klarem Datum.`);
  if (st.views && ['zurueck', 'knapp'].includes(st.views.status)) {
    const beste = VORLAGEN.filter(v => v.release && v.wirkung >= 4 && !(k.formate || []).includes(v.id)).slice(0, 2);
    t.push(`Views hinken hinterher. Probier ein anderes Format: ${beste.map(v => `<b>${esc(v.name)}</b> (z. B. „${esc(fuellen(v.hooks[0], { titel: r.titel, datum: r.datum, tage: tageBis(r.datum) }))}“)`).join(' oder ')}.`);
  }
  if (k.schnitt_kampagne && k.schnitt_alle && k.schnitt_kampagne < k.schnitt_alle * 0.7) t.push(`Kampagnen-Posts liegen bei ${fmt(k.schnitt_kampagne)} Views, dein Schnitt ist ${fmt(k.schnitt_alle)}. Weniger „Werbung“, mehr Mehrwert: Vorher/Nachher oder Mistake/Fail mit dem Track-Sound.`);
  if (st.posts && ['zurueck', 'knapp'].includes(st.posts.status)) t.push(`Es sind weniger Posts online als geplant (${st.posts.ist}/${st.posts.soll_heute}). ${k.posts_geplant ? k.posts_geplant + ' liegen schon im Plan – den nächsten heute drehen.' : '„Woche füllen“ im Content-Plan legt sofort welche an.'}`);
  if (st.follower && ['zurueck', 'knapp'].includes(st.follower.status)) t.push('Follower wachsen zu langsam: am Ende jedes Clips „Follow for part 2“, in Storys den Spotify-Follow-Link teilen und im Newsletter bitten, zu folgen statt nur zu streamen.');
  if (st.klicks && st.klicks.status === 'zurueck') t.push('Smart Link öfter zeigen: in jede Story als Link-Sticker, als angehefteter Kommentar unter TikToks und als ersten Link in der Bio.');
  if (!t.length && Object.values(st).every(x => x.status === 'start')) t.push('Die Kampagne startet am ' + datum(k.start) + ' – bis dahin Teaser drehen und Playlists raussuchen.');
  if (!t.length && Object.values(st).some(x => x.status === 'gut')) t.push('Läuft! Mach mehr von dem, was funktioniert – schau in die Auswertung im Content-Plan, welches Format gerade am besten zieht.');
  return t;
}

function kampagneWizard(r, tage) {
  if (!r.datum) return toast('Erst ein Release-Datum setzen', true);
  const plan = (tage === 14 ? KAMPAGNE_14 : KAMPAGNE_30).map(([tag, typ, a, b, c], i) => {
    const d = addDays(r.datum, tag);
    if (typ === 'aufgabe') {
      // Steht so etwas schon im Promo-Fahrplan (gleiches Stichwort, ±3 Tage)? Dann abgewählt lassen.
      const wort = x => x.toLowerCase().split(/[^a-zäöüß0-9]+/).filter(w => w.length > 3)[0];
      const doppelt = (r.tasks || []).some(t => Math.abs(+t.offset_tage - tag) <= 3 && wort(t.titel) === wort(a));
      return { i, tag, typ, datum: d, titel: a, an: d >= addDays(heute(), -1) && !doppelt, doppelt };
    }
    const v = VORLAGE[a];
    const ctx = { titel: r.titel, label: r.label, datum: r.datum, tage: tag < 0 ? -tag : 0, thema: zufall(THEMEN), genre: ME.dna?.genre };
    return { i, tag, typ, datum: d, vorlage: v, plattform: b, titel: `${r.titel}: ${c}`, hook: fuellen(v.hooks[0], ctx), caption: GEN.caption(v, ctx, b === 'instagram' ? 'instagram' : 'tiktok'), ctx, an: d >= heute() };
  });
  const m = modal(`<div class="mh"><h2>${tage}-Tage-Kampagne · ${esc(r.titel)}</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <p class="muted" style="margin-top:-6px">Häkchen weg bei allem, was du nicht willst. Vergangene Tage sind abgewählt. Alles lässt sich danach im Plan ändern.</p>
    <div class="kplan">${plan.map(p => `<label class="kp ${p.typ}"><input type="checkbox" data-i="${p.i}" ${p.an ? 'checked' : ''}>
      <span class="kp-tag">${p.tag === 0 ? 'Release' : (p.tag > 0 ? '+' : '') + p.tag}<small>${kurz(p.datum)}</small></span>
      <span class="kp-txt"><b>${esc(p.typ === 'aufgabe' ? p.titel : p.titel.replace(r.titel + ': ', ''))}</b>${p.vorlage ? `<small>${SAEULEN[p.vorlage.saeule].emoji} ${esc(p.vorlage.name)} · ${esc(PLATTFORMEN[p.plattform] || p.plattform)}${p.typ === 'story' ? ' · Story' : ''} · „${esc(p.hook)}“</small>` : (p.doppelt ? '<small>steht schon im Promo-Fahrplan</small>' : '<small>✓ Aufgabe im Promo-Fahrplan</small>')}</span></label>`).join('')}</div>
    <div class="mf"><span class="muted" id="kpZahl"></span><div class="actions"><button class="btn ghost" data-close>Abbrechen</button><button class="btn primary" id="kpGo">Kampagne anlegen</button></div></div>`, { wide: true });
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  const zaehlen = () => { const n = $$('[data-i]:checked', m.el).length; $('#kpZahl', m.el).textContent = `${n} Einträge ausgewählt`; };
  $$('[data-i]', m.el).forEach(c => c.onchange = zaehlen); zaehlen();
  $('#kpGo', m.el).onclick = async e => {
    e.target.disabled = true; e.target.textContent = 'Lege an …';
    const sel = $$('[data-i]:checked', m.el).map(c => plan[+c.dataset.i]);
    for (const p of sel) {
      if (p.typ === 'aufgabe') await api('task_save', { release_id: r.id, titel: p.titel, offset_tage: p.tag });
      else await api('post_save', { titel: p.titel, vorlage: p.vorlage.id, saeule: p.vorlage.saeule, format: p.vorlage.name, plattform: p.plattform, datum: p.datum, status: 'idee', release_id: r.id, hook: p.hook, caption: p.caption, person: ME.user.name });
    }
    m.close(); toast(`Kampagne angelegt: ${sel.length} Einträge`); route();
  };
}

// =====================================================================
// Content: Woche füllen, Auswertung, Ideen-Würfel
// =====================================================================
async function wocheFuellen() {
  const [{ rows: rels }, posts, sozial] = await Promise.all([api('releases_list'), api('posts_list'), api('social_list').catch(() => ({ zeiten: {} }))]);
  const naechster = rels.filter(r => r.datum && r.datum >= heute() && r.art !== 'erscheint_in').sort((a, b) => a.datum.localeCompare(b.datum))[0] || null;
  const zuletzt = posts.rows.filter(p => p.datum >= addDays(heute(), -21) && p.vorlage).map(p => p.vorlage);
  let opts = { woche: 0, anzahl: 4, plattformen: ['tiktok', 'instagram'] }, vorschlag = [];
  const m = modal(`<div class="mh"><h2>${icon('wand')} Woche füllen</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <div class="wf-opts">
      <div class="seg" id="wfWoche"><button data-w="0" class="on">Diese Woche</button><button data-w="1">Nächste Woche</button></div>
      <div class="seg" id="wfAnz">${[3, 4, 5, 7].map(n => `<button data-n="${n}" class="${n === 4 ? 'on' : ''}">${n} Posts</button>`).join('')}</div>
      <div class="chips" id="wfPl">${['tiktok', 'instagram', 'shorts'].map(p => `<button type="button" class="chip-btn ${opts.plattformen.includes(p) ? 'on' : ''}" data-p="${p}">${PLATTFORMEN[p]}</button>`).join('')}</div>
    </div>
    <p class="muted" style="font-size:13px">${naechster ? `Release „${esc(naechster.titel)}“ am ${datum(naechster.datum)} wird eingeplant, wenn er nah genug ist. ` : ''}${sozial.zeiten?.beste_tage ? 'Tage nach deinen besten Posting-Tagen. ' : 'Standard-Tage Di/Do/Sa/So – mit verbundenem Instagram/TikTok nimmt der Assistent deine besten Tage. '}${sozial.zeiten?.beste_zeit ? 'Beste Uhrzeit bisher: ' + sozial.zeiten.beste_zeit + '.' : ''}</p>
    <div id="wfListe" class="kplan"></div>
    <div class="mf"><button class="btn ghost" id="wfNeu">🎲 Alles neu würfeln</button><div class="actions"><button class="btn ghost" data-close>Abbrechen</button><button class="btn primary" id="wfGo">In den Plan</button></div></div>`, { wide: true });
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  const erzeugen = () => {
    vorschlag = wochenVorschlag({ start: addDays(heute(), opts.woche * 7), anzahl: opts.anzahl, plattformen: opts.plattformen, release: naechster, beste_tage: sozial.zeiten?.beste_tage, zuletzt });
    zeichnen();
  };
  const zeichnen = () => {
    $('#wfListe', m.el).innerHTML = vorschlag.map((p, i) => `<div class="kp post"><input type="checkbox" data-i="${i}" ${p.datum >= heute() ? 'checked' : ''}>
      <span class="kp-tag">${kurz(p.datum).split(',')[0]}<small>${kurz(p.datum).split(',')[1] || ''}</small></span>
      <span class="kp-txt"><b>${SAEULEN[p.vorlage.saeule].emoji} ${esc(p.vorlage.name)}</b><small>${esc(PLATTFORMEN[p.plattform] || p.plattform)} · Thema: ${esc(p.thema)} · „${esc(p.hook)}“</small></span>
      <button type="button" class="iconbtn" data-reroll="${i}" title="Anderen Vorschlag">🎲</button></div>`).join('');
    $$('[data-reroll]', m.el).forEach(b => b.onclick = () => {
      const i = +b.dataset.reroll, alt = vorschlag[i];
      const neu = wochenVorschlag({ start: alt.datum, anzahl: 1, plattformen: opts.plattformen, release: naechster, beste_tage: [((new Date(alt.datum + 'T12:00:00').getDay() + 6) % 7) + 1], zuletzt: [...zuletzt, ...vorschlag.map(x => x.vorlage.id)] })[0];
      vorschlag[i] = { ...neu, datum: alt.datum }; zeichnen();
    });
  };
  $$('#wfWoche button', m.el).forEach(b => b.onclick = () => { $$('#wfWoche button', m.el).forEach(x => x.classList.toggle('on', x === b)); opts.woche = +b.dataset.w; erzeugen(); });
  $$('#wfAnz button', m.el).forEach(b => b.onclick = () => { $$('#wfAnz button', m.el).forEach(x => x.classList.toggle('on', x === b)); opts.anzahl = +b.dataset.n; erzeugen(); });
  $$('#wfPl [data-p]', m.el).forEach(b => b.onclick = () => { b.classList.toggle('on'); opts.plattformen = $$('#wfPl .on', m.el).map(x => x.dataset.p); if (!opts.plattformen.length) { b.classList.add('on'); opts.plattformen = [b.dataset.p]; } erzeugen(); });
  $('#wfNeu', m.el).onclick = erzeugen;
  $('#wfGo', m.el).onclick = async e => {
    e.target.disabled = true;
    const sel = $$('#wfListe [data-i]:checked', m.el).map(c => vorschlag[+c.dataset.i]);
    for (const p of sel) await api('post_save', { titel: `${p.vorlage.name}: ${p.thema}`, vorlage: p.vorlage.id, saeule: p.vorlage.saeule, format: p.vorlage.name, plattform: p.plattform, datum: p.datum, status: 'idee', hook: p.hook, caption: GEN.caption(p.vorlage, p.ctx, p.plattform === 'instagram' ? 'instagram' : 'tiktok'), release_id: p.release_id, person: ME.user.name });
    m.close(); toast(`${sel.length} Posts eingeplant – Hook, Ablauf & Caption sind schon drin`); route();
  };
  erzeugen();
}

async function auswertung(el) {
  const [s, soz] = await Promise.all([api('posts_stats'), api('social_list').catch(() => ({ zeiten: null }))]);
  const z = soz.zeiten;
  const tabelle = (rows, nameFn) => rows.length ? `<table class="tbl"><thead><tr><th></th><th class="num">Posts</th><th class="num">Ø Views</th><th class="num">Engagement</th><th class="num">Shares+Saves</th><th>Bester Post</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td><b>${esc(nameFn(r.name))}</b></td><td class="num">${r.posts}</td><td class="num">${fmt(r.avg_views)}</td><td class="num">${String(r.engagement).replace('.', ',')} %</td><td class="num">${String(r.share_rate).replace('.', ',')} %</td><td class="muted" style="font-size:12.5px">${esc(r.best?.titel || '')} (${fmt(r.best?.views)})</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Noch keine Zahlen.</div>';
  const topFormat = s.formate[0];
  const v = topFormat && (VORLAGE[topFormat.name] || VORLAGEN.find(x => x.name === topFormat.name));
  el.innerHTML = `${s.anzahl ? '' : `<div class="note" style="margin-bottom:16px">Sobald Posts „Online“ sind und Zahlen haben (automatisch über Instagram/TikTok oder per Hand im Post), siehst du hier, welche Formate wirklich ziehen.${s.ohne_zahlen ? ` ${s.ohne_zahlen} Online-Posts haben noch keine Zahlen.` : ''}</div>`}
  ${topFormat ? `<div class="panel highlight" style="margin-bottom:16px"><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div style="font-size:34px">🏆</div><div style="flex:1;min-width:200px"><div class="muted" style="font-size:13px">Dein stärkstes Format</div><h2 style="margin:2px 0">${esc(v ? v.name : topFormat.name)}</h2><div class="muted">Ø ${fmt(topFormat.avg_views)} Views · ${String(topFormat.engagement).replace('.', ',')} % Engagement · Gesamtschnitt ${fmt(s.schnitt)}</div></div>
    ${v ? `<button class="btn primary" id="mehrDavon">Nochmal planen</button>` : ''}</div></div>` : ''}
  <div class="grid g2" style="align-items:start">
    <div class="panel"><h2>Nach Format</h2><div class="tbl-wrap">${tabelle(s.formate, n => VORLAGE[n] ? SAEULEN[VORLAGE[n].saeule].emoji + ' ' + VORLAGE[n].name : n)}</div></div>
    <div class="panel"><h2>Nach Plattform</h2><div class="tbl-wrap">${tabelle(s.plattformen, n => PLATTFORMEN[n] || n)}</div>
      ${z && z.posts ? `<hr><h3>Beste Posting-Zeiten</h3><div class="wtage">${z.wochentage.map(w => { const max = Math.max(...z.wochentage.map(x => x.avg || 0)) || 1; return `<div><i style="height:${w.avg ? Math.max(6, w.avg / max * 70) : 3}px"></i><span>${w.tag}</span></div>`; }).join('')}</div><p class="muted" style="font-size:12.5px">Ø Views je Wochentag aus ${z.posts} Instagram/TikTok-Posts${z.beste_zeit ? ' · stärkstes Zeitfenster: ' + z.beste_zeit : ''}.</p>` : '<hr><p class="muted" style="font-size:13px">Mit verbundenem Instagram/TikTok siehst du hier deine besten Wochentage und Uhrzeiten.</p>'}
    </div></div>
  ${s.recycle.length ? `<div class="panel" style="margin-top:16px"><h2>♻️ Nochmal posten?</h2><p class="muted" style="font-size:13px">Lief deutlich über Schnitt und ist älter als 6 Wochen – neue Follower kennen das noch nicht.</p><ul class="list">${s.recycle.map(p => `<li><div class="grow"><div class="t">${esc(p.titel)}</div><div class="s">${datum(p.datum)} · ${fmt(p.views)} Views</div></div><button class="btn sm" data-recycle="${p.id}">Neu einplanen</button></li>`).join('')}</ul></div>` : ''}`;
  const md = $('#mehrDavon', el); if (md) md.onclick = () => postForm({ vorlage: v.id, datum: addDays(heute(), 1), status: 'skript' });
  $$('[data-recycle]', el).forEach(b => b.onclick = async () => { const { rows } = await api('posts_list'); const p = rows.find(x => String(x.id) === b.dataset.recycle);
    postForm({ titel: p.titel + ' (Re-Post)', vorlage: p.vorlage, saeule: p.saeule, plattform: p.plattform, format: p.format, hook: p.hook, caption: p.caption, datum: addDays(heute(), 2), status: 'geplant', notizen: 'Re-Post von ' + datum(p.datum) }); });
}

function ideenWuerfel(box) {
  let feste = null;
  const zeichnen = () => {
    const ideen = [0, 1, 2].map(() => GEN.idee({}));
    if (feste) ideen.forEach(i => { i.thema = feste; i.titel = `${i.vorlage.name}: ${feste} ${i.twist}`; });
    box.innerHTML = `<div class="panel wuerfel"><div class="ph"><h2>🎲 Ideen-Würfel</h2><div class="actions"><select id="wThema" style="width:auto"><option value="">Thema: zufällig</option>${THEMEN.map(t => `<option ${t === feste ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="btn sm" id="wNochmal">Nochmal würfeln</button><button class="iconbtn" id="wZu">${icon('x')}</button></div></div>
      <div class="vgrid">${ideen.map((i, n) => `<div class="vcard"><div class="vi">${SAEULEN[i.vorlage.saeule].emoji}</div><div><b>${esc(i.titel)}</b><p>${esc(i.text)}</p><div class="actions"><button class="btn sm" data-pool="${n}">In den Pool</button><button class="btn sm primary" data-jetzt="${n}">Planen</button></div></div></div>`).join('')}</div></div>`;
    $('#wNochmal', box).onclick = zeichnen;
    $('#wZu', box).onclick = () => box.innerHTML = '';
    $('#wThema', box).onchange = e => { feste = e.target.value || null; zeichnen(); };
    $$('[data-pool]', box).forEach(b => b.onclick = async () => { const i = ideen[+b.dataset.pool]; await api('idea_save', { titel: i.titel, beschreibung: i.text, format: i.vorlage.name, plattform: i.vorlage.plattformen[0], wirkung: i.vorlage.wirkung, aufwand: i.vorlage.aufwand, person: ME.user.name }); toast('Im Pool'); b.disabled = true; b.textContent = '✓ Im Pool'; });
    $$('[data-jetzt]', box).forEach(b => b.onclick = () => { const i = ideen[+b.dataset.jetzt]; postForm({ titel: i.titel, vorlage: i.vorlage.id, saeule: i.vorlage.saeule, plattform: i.vorlage.plattformen[0], datum: addDays(heute(), 1), status: 'skript', notizen: i.text, thema: i.thema }); });
  };
  zeichnen();
}

// =====================================================================
// Formate & Vorlagen
// =====================================================================
VIEWS.vorlagen = async view => {
  let filter = { saeule: '', plattform: '', schnell: false };
  view.innerHTML = `
  <div class="head"><div><h1>Formate & Vorlagen</h1><p>${VORLAGEN.length} erprobte Formate mit Hooks, Ablauf und Caption. Antippen, einplanen, filmen.</p></div>
    <div class="actions"><button class="btn" id="woche">${icon('wand')} Woche füllen</button></div></div>
  <div class="saeulen-info">${Object.entries(SAEULEN).map(([k, s]) => `<button class="sinfo" data-s="${k}" style="--c:${s.farbe}"><b>${s.emoji} ${s.name}</b><span>${s.ziel}% · ${esc(s.info)}</span></button>`).join('')}</div>
  <div class="actions" style="margin:14px 0"><div class="chips" id="vfPl">${['', 'tiktok', 'instagram', 'shorts'].map(p => `<button class="chip-btn ${p === '' ? 'on' : ''}" data-p="${p}">${p ? PLATTFORMEN[p] : 'Alle Plattformen'}</button>`).join('')}</div>
    <label class="check" style="margin-left:auto"><input type="checkbox" id="vfSchnell"> Nur schnell gemacht (Aufwand ≤ 2)</label></div>
  <div class="vorlagen-grid" id="vg"></div>`;
  const zeichnen = () => {
    const liste = VORLAGEN.filter(v => (!filter.saeule || v.saeule === filter.saeule) && (!filter.plattform || v.plattformen.includes(filter.plattform) || v.plattformen.includes('alle')) && (!filter.schnell || v.aufwand <= 2));
    $('#vg').innerHTML = liste.map(v => `<div class="vk" style="--c:${SAEULEN[v.saeule].farbe}">
      <div class="vk-top"><span class="badge" style="color:${SAEULEN[v.saeule].farbe}">${SAEULEN[v.saeule].emoji} ${SAEULEN[v.saeule].name}</span><span class="muted" style="font-size:12px">⏱ ${esc(v.dauer)}</span></div>
      <h3>${esc(v.name)}</h3><p class="muted vk-warum">${esc(v.warum)}</p>
      <p class="vk-hook">„${esc(fuellen(v.hooks[0], { thema: 'Lead' }))}“</p>
      <div class="vk-meta"><span>Wirkung ${meter(v.wirkung)}</span><span>Aufwand ${meter(v.aufwand, 'eff')}</span>${v.release ? '<span class="badge pink">Release</span>' : ''}${v.story ? '<span class="badge">Story</span>' : ''}</div>
      <div class="actions"><button class="btn sm primary" data-plan="${v.id}">Einplanen</button><button class="btn sm" data-zeig="${v.id}">Details</button><button class="btn sm ghost" data-skript="${v.id}">${icon('copy')} Skript</button></div></div>`).join('') || '<div class="empty">Kein Format passt zum Filter.</div>';
    $$('[data-plan]').forEach(b => b.onclick = () => { const v = VORLAGE[b.dataset.plan]; postForm({ vorlage: v.id, plattform: v.plattformen[0] === 'alle' ? 'alle' : v.plattformen[0], datum: addDays(heute(), 1), status: 'skript' }); });
    $$('[data-skript]').forEach(b => b.onclick = () => copy(GEN.skript(VORLAGE[b.dataset.skript], { thema: zufall(THEMEN) }), 'Skript kopiert'));
    $$('[data-zeig]').forEach(b => b.onclick = () => vorlageDetail(VORLAGE[b.dataset.zeig]));
  };
  $$('.sinfo').forEach(b => b.onclick = () => { filter.saeule = filter.saeule === b.dataset.s ? '' : b.dataset.s; $$('.sinfo').forEach(x => x.classList.toggle('on', x.dataset.s === filter.saeule)); zeichnen(); });
  $$('#vfPl [data-p]').forEach(b => b.onclick = () => { filter.plattform = b.dataset.p; $$('#vfPl [data-p]').forEach(x => x.classList.toggle('on', x === b)); zeichnen(); });
  $('#vfSchnell').onchange = e => { filter.schnell = e.target.checked; zeichnen(); };
  $('#woche').onclick = () => wocheFuellen();
  zeichnen();
};
function vorlageDetail(v) {
  const ctx = { thema: zufall(THEMEN), titel: 'Skyline' };
  const m = modal(`<div class="mh"><h2>${SAEULEN[v.saeule].emoji} ${esc(v.name)}</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <p>${esc(v.warum)}</p><div class="help-meta"><span>⏱ ${esc(v.dauer)}</span><span>${v.plattformen.map(p => PLATTFORMEN[p] || p).join(', ')}</span><span>Wirkung ${meter(v.wirkung)}</span><span>Aufwand ${meter(v.aufwand, 'eff')}</span></div>
    <h3>Hooks</h3><ul class="tipps">${v.hooks.map(h => `<li>„${esc(fuellen(h, ctx))}“</li>`).join('')}</ul>
    <h3>Ablauf</h3><ol class="tipps">${v.shots.map(s => `<li>${esc(fuellen(s, ctx))}</li>`).join('')}</ol>
    ${v.caption ? `<h3>Caption-Beispiel</h3><pre class="pre">${esc(GEN.caption(v, ctx, 'instagram'))}</pre>` : ''}
    <p class="muted"><b>Tipp:</b> ${esc(v.tipps || '')}</p>
    <div class="mf"><span></span><div class="actions"><button class="btn" id="vdS">${icon('copy')} Skript</button><button class="btn primary" id="vdP">Einplanen</button></div></div>`, { wide: true });
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  $('#vdS', m.el).onclick = () => copy(GEN.skript(v, ctx), 'Skript kopiert');
  $('#vdP', m.el).onclick = () => { m.close(); postForm({ vorlage: v.id, plattform: v.plattformen[0], datum: addDays(heute(), 1), status: 'skript', thema: ctx.thema }); };
}

// =====================================================================
// KI-Marketing-Assistent
// =====================================================================
const DNA_FELDER = [
  ['dna_genre', 'Genre', 'z. B. Progressive House, Festival EDM'], ['dna_vibe', 'Sound & Stimmung', 'euphorisch, melodisch, große Breakdowns, Supersaws'],
  ['dna_referenzen', 'Referenz-Artists', 'Avicii, Martin Garrix, Dannic …'], ['dna_zielgruppe', 'Zielgruppe', 'Festival-Fans 18–30, Bedroom-Producer'],
  ['dna_usp', 'Was dich besonders macht', 'Gratis-FLPs, Releases auf Revealed, Student mit Festival-Sound'], ['dna_themen', 'Themen, über die du gern sprichst', 'Sound Design, Studio-Alltag, Uni & Musik'],
  ['dna_ton', 'Tonfall', 'locker, ehrlich, ein bisschen selbstironisch'], ['dna_labels', 'Labels', 'Revealed Recordings, Interplay, Stardust'], ['dna_stadt', 'Stadt / Region', 'Karlsruhe / Baden-Baden'],
];
async function dnaBearbeiten(after) {
  const { settings: s } = await api('settings_get');
  formModal({ title: 'Künstler-DNA', values: s, wide: true,
    intro: '<p class="muted" style="margin-top:-6px;font-size:13.5px">Einmal ausfüllen – daraus entstehen Bios, Captions, Pitches und alle KI-Texte. Stichworte reichen.</p>',
    fields: DNA_FELDER.map(([k, l, ph], i) => ({ k, label: l, ph, half: i < 8 })),
    onSave: async d => { await api('settings_save', d); ME = await api('me'); toast('DNA gespeichert'); (after || route)(); } });
}
const ASSI_TOOLS = [
  ['caption', '✍️', 'Captions', 'Für Instagram & TikTok, passend zum Format'], ['hashtags', '#️⃣', 'Hashtags', 'Mix aus groß, mittel und Nische'],
  ['ideen', '💡', 'Content-Ideen', 'Würfeln oder KI fragen'], ['skript', '🎬', 'Reel-/TikTok-Skript', 'Hook, Ablauf mit Sekunden, CTA'],
  ['release', '🚀', 'Release-Marketing', 'Alles für den nächsten Song'], ['plan30', '🗓', '30-Tage-Plan', 'Kompletter Monat, Release eingerechnet'],
  ['bio', '🪪', 'Bio & Profiltext', 'Kurz für Profile, lang fürs Presse-Kit'], ['newsletter', '💌', 'Newsletter', 'Release, Pre-Save, FLP, Gig'],
];
VIEWS.assistent = async (view, tool) => {
  const aktiv = tool || 'caption';
  const dna = ME.dna || {};
  const dnaVoll = DNA_FELDER.filter(([k]) => dna[k.replace('dna_', '')]).length;
  const { rows: rels } = await api('releases_list');
  const relOpts = `<option value="">– ohne Release –</option>${rels.slice(0, 30).map(r => `<option value="${r.id}">${esc(r.titel)}${r.datum ? ' · ' + datum(r.datum) : ''}</option>`).join('')}`;
  view.innerHTML = `
  <div class="head"><div><h1>${icon('assistent')} KI-Marketing-Assistent</h1><p>${ME.ki ? 'Claude ist verbunden – alles wird direkt generiert.' : 'Arbeitet sofort mit eingebauten Vorlagen. „Prompt für Claude“ nutzt dein Claude-Abo – ohne API-Kosten.'}</p></div>
    <div class="actions"><button class="btn" id="dnaBtn">🧬 Künstler-DNA ${dnaVoll < 4 ? '<span class="badge warn">ausfüllen</span>' : ''}</button></div></div>
  ${dnaVoll < 4 ? `<div class="note" style="margin-bottom:16px">Tipp: Erst die <b>Künstler-DNA</b> ausfüllen (2 Minuten, Stichworte reichen). Dann klingen alle Texte nach dir statt nach Vorlage.</div>` : ''}
  <div class="assi"><nav class="assi-nav">${ASSI_TOOLS.map(([k, e, n, d]) => `<a href="#/assistent/${k}" class="${k === aktiv ? 'on' : ''}"><span class="ae">${e}</span><span><b>${n}</b><small>${d}</small></span></a>`).join('')}</nav>
  <div class="panel assi-body" id="ab"></div></div>`;
  $('#dnaBtn').onclick = () => dnaBearbeiten();
  const ab = $('#ab');
  const ausgabe = (items) => `<div class="ausgabe">${items.map((t, i) => `<div class="out"><pre>${esc(t)}</pre><button class="btn sm" data-cp="${i}">${icon('copy')} Kopieren</button></div>`).join('')}</div>`;
  const kopierbar = (items) => $$('[data-cp]', ab).forEach(b => b.onclick = () => copy(items[+b.dataset.cp]));
  const relCtx = id => { const r = rels.find(x => String(x.id) === String(id)); return r ? { titel: r.titel, label: r.label, datum: r.datum, tage: r.datum ? tageBis(r.datum) : undefined, genre: dna.genre } : { genre: dna.genre }; };
  const vSel = (id, nur) => `<select id="${id}">${VORLAGEN.filter(v => !nur || nur(v)).map(v => `<option value="${v.id}">${SAEULEN[v.saeule].emoji} ${esc(v.name)}</option>`).join('')}</select>`;
  const T = {
    caption() {
      ab.innerHTML = `<h2>✍️ Captions</h2><div class="row3"><label class="fld">Format${vSel('cV')}</label><label class="fld">Plattform<select id="cP"><option value="instagram">Instagram</option><option value="tiktok">TikTok</option></select></label><label class="fld">Release<select id="cR">${relOpts}</select></label></div>
        <label class="fld" style="margin-top:10px">Worum geht's? <input id="cT" placeholder="optional, z. B. der neue Lead-Sound"></label>
        <div class="actions" style="margin:12px 0"><button class="btn primary" id="cGo">3 Captions erzeugen</button>${kiKnoepfe('kiCap', ME.ki ? '5 Captions mit KI' : 'Prompt für Claude')}</div><div id="cOut"></div>`;
      const go = () => { const v = VORLAGE[$('#cV').value], ctx = { ...relCtx($('#cR').value), thema: $('#cT').value || zufall(THEMEN) }; const items = [0, 1, 2].map(() => GEN.caption(v, ctx, $('#cP').value)); $('#cOut').innerHTML = ausgabe(items); kopierbar(items); };
      $('#cGo').onclick = go; go();
      kiVerdrahten(ab, 'kiCap', () => { const v = VORLAGE[$('#cV').value], r = relCtx($('#cR').value); return `Schreib 5 verschiedene ${$('#cP').value === 'instagram' ? 'Instagram' : 'TikTok'}-Captions (Englisch) für ein Video im Format „${v.name}“. ${v.warum}${$('#cT').value ? '\nThema: ' + $('#cT').value : ''}${r.titel ? `\nRelease: „${r.titel}“, ${r.datum || 'bald'}` : ''}\nJe Caption: starke erste Zeile, 1–2 Sätze, klare Handlungsaufforderung, dann ${$('#cP').value === 'instagram' ? '8–12' : '3–5'} Hashtags. Nummeriert, durch Leerzeilen getrennt.`; }, null);
    },
    hashtags() {
      ab.innerHTML = `<h2>#️⃣ Hashtags</h2><div class="row2"><label class="fld">Säule<select id="hS">${Object.entries(SAEULEN).map(([k, s]) => `<option value="${k}">${s.emoji} ${s.name}</option>`).join('')}</select></label><label class="fld">Plattform<select id="hP"><option value="tiktok">TikTok (3–5)</option><option value="instagram">Instagram (8–12)</option></select></label></div>
        <div class="actions" style="margin:12px 0"><button class="btn primary" id="hGo">Neu mischen</button>${kiKnoepfe('kiHt')}</div><div id="hOut"></div>
        <p class="muted" style="font-size:12.5px">Faustregel: wenige große (#edm), mehrere mittlere (#progressivehouse) und 1–2 Nischen-Tags (#producertok). Dauerhafte Sets speicherst du unter Einstellungen → Hashtag-Sets.</p>`;
      const go = () => { const items = [0, 1, 2].map(() => GEN.hashtags($('#hS').value, $('#hP').value)); $('#hOut').innerHTML = ausgabe(items); kopierbar(items); };
      $('#hGo').onclick = go; $('#hS').onchange = go; $('#hP').onchange = go; go();
      kiVerdrahten(ab, 'kiHt', () => `Stell 3 Hashtag-Sets für ${$('#hP').value} zusammen (Säule: ${SAEULEN[$('#hS').value].name}). Mische große, mittlere und Nischen-Hashtags im EDM/Producer-Bereich, keine verbotenen oder Spam-Tags. Gib nur die Sets aus, eins pro Zeile.`, null);
    },
    ideen() {
      ab.innerHTML = `<h2>💡 Content-Ideen</h2><p class="muted">Kombiniert Formate, die bei dir funktionieren, mit Themen und einem Twist.</p><div class="actions" style="margin-bottom:12px"><button class="btn primary" id="iGo">🎲 6 Ideen würfeln</button>${kiKnoepfe('kiIdeen', ME.ki ? '10 Ideen mit KI' : 'Prompt für Claude')}</div><div id="iOut" class="vgrid"></div>`;
      const go = () => { const ideen = Array.from({ length: 6 }, () => GEN.idee({}));
        $('#iOut').innerHTML = ideen.map((i, n) => `<div class="vcard"><div class="vi">${SAEULEN[i.vorlage.saeule].emoji}</div><div><b>${esc(i.titel)}</b><p>${esc(i.text)}</p><div class="actions"><button class="btn sm" data-pool="${n}">In den Pool</button><button class="btn sm primary" data-plan="${n}">Planen</button></div></div></div>`).join('');
        $$('[data-pool]', ab).forEach(b => b.onclick = async () => { const i = ideen[+b.dataset.pool]; await api('idea_save', { titel: i.titel, beschreibung: i.text, format: i.vorlage.name, plattform: i.vorlage.plattformen[0], wirkung: i.vorlage.wirkung, aufwand: i.vorlage.aufwand }); b.disabled = true; b.textContent = '✓ Im Pool'; });
        $$('[data-plan]', ab).forEach(b => b.onclick = () => { const i = ideen[+b.dataset.plan]; postForm({ titel: i.titel, vorlage: i.vorlage.id, plattform: i.vorlage.plattformen[0], datum: addDays(heute(), 1), status: 'skript', notizen: i.text, thema: i.thema }); }); };
      $('#iGo').onclick = go; go();
      kiVerdrahten(ab, 'kiIdeen', () => `Gib mir 10 konkrete Short-Video-Ideen (TikTok/Reels) für mich. Mischung aus Producer-Wissen, Release-Teasern, Community-Fragen, DJ/Live und Persönlichem. Bevorzugt Formate mit wenig Aufwand und starkem Algorithmus-Signal (Kommentare, Rewatches, Saves).\nFormat je Idee: Titel – Hook (Text im Bild, Englisch) – 1 Satz Umsetzung – Säule.`, async t => {
        const zeilen = t.split('\n').map(z => z.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(z => z.length > 12).slice(0, 10);
        for (const z of zeilen) await api('idea_save', { titel: z.split(' – ')[0].slice(0, 190), beschreibung: z, wirkung: 4, aufwand: 2 });
        toast(`${zeilen.length} Ideen im Pool`); });
    },
    skript() {
      ab.innerHTML = `<h2>🎬 Reel-/TikTok-Skript</h2><div class="row3"><label class="fld">Format${vSel('sV', v => !v.story)}</label><label class="fld">Thema<select id="sT">${THEMEN.map(t => `<option>${t}</option>`).join('')}</select></label><label class="fld">Release<select id="sR">${relOpts}</select></label></div>
        <div class="actions" style="margin:12px 0"><button class="btn primary" id="sGo">Skript erstellen</button>${kiKnoepfe('kiSk')}<button class="btn" id="sPlan">In den Plan</button></div><div id="sOut"></div>`;
      let txt = '';
      const go = () => { txt = GEN.skript(VORLAGE[$('#sV').value], { ...relCtx($('#sR').value), thema: $('#sT').value }); $('#sOut').innerHTML = ausgabe([txt]); kopierbar([txt]); };
      ['sV', 'sT', 'sR'].forEach(id => $('#' + id).onchange = go); $('#sGo').onclick = go; go();
      $('#sPlan').onclick = () => { const v = VORLAGE[$('#sV').value]; postForm({ vorlage: v.id, release_id: $('#sR').value, plattform: v.plattformen[0], datum: addDays(heute(), 1), status: 'skript', notizen: txt, thema: $('#sT').value }); };
      kiVerdrahten(ab, 'kiSk', () => { const v = VORLAGE[$('#sV').value], r = relCtx($('#sR').value); return `Schreib ein Short-Video-Skript im Format „${v.name}“ (${v.dauer}). Warum es funktioniert: ${v.warum}\nThema: ${$('#sT').value}${r.titel ? `\nRelease: „${r.titel}“, ${r.datum || 'bald'}` : ''}\nAusgabe: 3 Hooks zur Auswahl (Text im Bild, Englisch, max. 8 Wörter) · Ablauf mit Sekunden · Text-Overlays · Kameraperspektive · Caption (Englisch) + 5 Hashtags · 1 Tipp für mehr Watchtime.`; }, t => { $('#sOut').innerHTML = ausgabe([t]); kopierbar([t]); txt = t; });
    },
    async release() {
      const kommend = rels.filter(r => r.datum && r.datum >= addDays(heute(), -14)).sort((a, b) => a.datum.localeCompare(b.datum));
      ab.innerHTML = `<h2>🚀 Release-Marketing</h2><label class="fld">Release<select id="rR">${(kommend.length ? kommend : rels).map(r => `<option value="${r.id}">${esc(r.titel)}${r.datum ? ' · ' + datum(r.datum) : ''}</option>`).join('')}</select></label><div id="rOut" style="margin-top:14px"></div>`;
      if (!rels.length) { $('#rOut').innerHTML = '<div class="empty">Erst einen Release anlegen.</div>'; return; }
      const go = async () => {
        const r = await api('release_get', null, { qs: '&id=' + $('#rR').value });
        const tb = r.datum ? tageBis(r.datum) : null;
        const schritte = [
          ['🗓', 'Kampagne anlegen', `14 oder 30 Tage, ${r.posts.length} Posts schon geplant`, `#/release/${r.id}`, r.posts.length >= 5],
          ['🔗', 'Smart Link + Pre-Save', r.link ? '/l/' + r.link.slug : 'noch nicht angelegt', r.link ? '#/links' : `#/release/${r.id}`, !!r.link],
          ['📝', 'Spotify-Editorial-Pitch', r.pitch_text ? 'Text steht' : 'spätestens 7 Tage vorher', `#/release/${r.id}`, !!r.pitch_text],
          ['🎯', 'Playlist-Kuratoren', (r.pitch_stand || []).reduce((a, x) => a + +x.n, 0) + ' auf der Liste', `#/playlists/${r.id}`, (r.pitch_stand || []).length > 0],
          ['🖼', 'Story- & Post-Grafiken', 'Out now, Countdown, Pre-Save', `#/brand?story=${r.id}`, false],
          ['💌', 'Newsletter an die Fans', 'Pre-Save und Out now', '#/fans', false],
        ];
        $('#rOut').innerHTML = `<div class="hero compact" style="margin-bottom:14px">${r.cover_url ? `<img src="${esc(r.cover_url)}" alt="">` : '<div class="noimg"></div>'}<div><h3 style="margin:0">${esc(r.titel)}</h3><div class="muted">${tb == null ? 'ohne Datum' : tb > 0 ? `in ${tb} Tagen` : tb === 0 ? 'heute!' : `seit ${-tb} Tagen draußen`}</div></div></div>
          <div class="checkliste">${schritte.map(([e, t, s, h, ok]) => `<a href="${h}" class="cl ${ok ? 'ok' : ''}"><span>${ok ? '✅' : e}</span><div><b>${t}</b><small>${esc(s)}</small></div></a>`).join('')}</div>
          <div class="actions" style="margin-top:14px">${kiKnoepfe('kiRel', ME.ki ? 'Kompletten Marketing-Plan mit KI' : 'Marketing-Plan: Prompt für Claude')}</div>`;
        kiVerdrahten(ab, 'kiRel', () => `Erstelle einen Release-Marketing-Plan für „${r.titel}“ (${r.artists || ''}, ${r.label || 'independent'}), Release ${r.datum || 'bald'}. Notizen: ${r.notizen || '–'}\nKanäle: TikTok, Instagram, YouTube Shorts, Spotify, Newsletter.\nGib aus: 1) Kernbotschaft & Hook-Idee, 2) Zeitplan von −21 bis +14 Tagen (Tag – Kanal – Inhalt), 3) 5 Video-Ideen mit Hook, 4) Spotify-Editorial-Pitch (max. 480 Zeichen, Englisch), 5) Playlist-Pitch-Mail (Englisch, kurz), 6) Story-Ideen für den Release-Tag.`, null);
      };
      $('#rR').onchange = go; go();
    },
    plan30() {
      ab.innerHTML = `<h2>🗓 Marketingplan für 30 Tage</h2><p class="muted">Vier Wochen Content mit ausgewogenem Säulen-Mix. Steht ein Release an, plant der Assistent die Release-Formate rund ums Datum ein.</p>
        <div class="row3"><label class="fld">Start<input type="date" id="pS" value="${heute()}"></label><label class="fld">Posts pro Woche<select id="pN">${[3, 4, 5, 7].map(n => `<option ${n === 4 ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="fld">Release<select id="pR">${relOpts}</select></label></div>
        <div class="chips" id="pPl" style="margin-top:10px">${['tiktok', 'instagram', 'shorts'].map(p => `<button type="button" class="chip-btn ${p !== 'shorts' ? 'on' : ''}" data-p="${p}">${PLATTFORMEN[p]}</button>`).join('')}</div>
        <div class="actions" style="margin:12px 0"><button class="btn primary" id="pGo">Plan erstellen</button>${kiKnoepfe('kiPlan')}</div><div id="pOut"></div>`;
      $$('#pPl [data-p]').forEach(b => b.onclick = () => b.classList.toggle('on'));
      let plan = [];
      $('#pGo').onclick = () => {
        const r = rels.find(x => String(x.id) === $('#pR').value) || null, pl = $$('#pPl .on').map(b => b.dataset.p);
        plan = []; const zuletzt = [];
        for (let w = 0; w < 5; w++) { const woche = wochenVorschlag({ start: addDays($('#pS').value, w * 7), anzahl: +$('#pN').value, plattformen: pl.length ? pl : ['tiktok'], release: r, zuletzt }); woche.forEach(p => zuletzt.push(p.vorlage.id)); plan.push(...woche.filter(p => p.datum >= $('#pS').value && p.datum < addDays($('#pS').value, 30))); }
        const mix = {}; plan.forEach(p => mix[p.vorlage.saeule] = (mix[p.vorlage.saeule] || 0) + 1);
        $('#pOut').innerHTML = `<p class="muted">${plan.length} Posts · ${Object.entries(mix).map(([k, n]) => `${SAEULEN[k].emoji} ${n}`).join(' · ')}</p>
          <div class="kplan">${plan.map((p, i) => `<label class="kp post"><input type="checkbox" data-i="${i}" checked><span class="kp-tag">${kurz(p.datum).split(',')[0]}<small>${kurz(p.datum).split(',')[1] || ''}</small></span><span class="kp-txt"><b>${SAEULEN[p.vorlage.saeule].emoji} ${esc(p.vorlage.name)}</b><small>${esc(PLATTFORMEN[p.plattform] || p.plattform)} · „${esc(p.hook)}“</small></span></label>`).join('')}</div>
          <div class="actions" style="margin-top:12px"><button class="btn primary" id="pTake">Alle ausgewählten einplanen</button><button class="btn" id="pCopy">${icon('copy')} Als Text kopieren</button></div>`;
        $('#pTake').onclick = async e => { e.target.disabled = true; const sel = $$('#pOut [data-i]:checked').map(c => plan[+c.dataset.i]);
          for (const p of sel) await api('post_save', { titel: `${p.vorlage.name}: ${p.thema}`, vorlage: p.vorlage.id, saeule: p.vorlage.saeule, format: p.vorlage.name, plattform: p.plattform, datum: p.datum, status: 'idee', hook: p.hook, caption: GEN.caption(p.vorlage, p.ctx, p.plattform === 'instagram' ? 'instagram' : 'tiktok'), release_id: p.release_id, person: ME.user.name });
          toast(`${sel.length} Posts im Content-Plan`); location.hash = '#/content'; };
        $('#pCopy').onclick = () => copy(plan.map(p => `${datum(p.datum)} · ${PLATTFORMEN[p.plattform] || p.plattform} · ${p.vorlage.name} – „${p.hook}“`).join('\n'));
      };
      $('#pGo').click();
      kiVerdrahten(ab, 'kiPlan', () => { const r = rels.find(x => String(x.id) === $('#pR').value); return `Erstelle einen 30-Tage-Social-Media-Plan ab ${$('#pS').value} mit ${$('#pN').value} Posts pro Woche auf ${$$('#pPl .on').map(b => PLATTFORMEN[b.dataset.p]).join(', ')}.${r ? ` Release „${r.titel}“ am ${r.datum} einbauen (Teaser davor, Nachklapp danach).` : ''}\nSäulen-Mix: Producer-Wissen 35%, Release 25%, Community 20%, DJ/Live 10%, Persönlich 10%.\nAusgabe als Liste: Datum – Plattform – Format – Hook (Englisch) – 1 Satz Umsetzung.`; }, null);
    },
    bio() {
      const k = { ...dna, kuenstler: ME.kuenstler };
      const items = [GEN.bio(k, false), GEN.bio(k, true)];
      ab.innerHTML = `<h2>🪪 Bio & Profiltext</h2><p class="muted">Aus deiner Künstler-DNA. Speichern unter Branding-Studio → Künstlerprofil (wird im Presse-Kit genutzt).</p>${ausgabe(items)}
        <div class="actions" style="margin-top:12px"><a class="btn" href="#/brand">Im Branding-Studio bearbeiten</a>${kiKnoepfe('kiBio', ME.ki ? 'Bio mit KI schreiben' : 'Prompt für Claude')}</div>`;
      kopierbar(items);
      kiVerdrahten(ab, 'kiBio', () => 'Schreib drei Bio-Varianten auf Englisch: 1) Instagram/TikTok-Bio (max. 150 Zeichen, mit 1–2 Emojis), 2) Kurz-Bio (2 Sätze, dritte Person), 3) Presse-Bio (ca. 150 Wörter, dritte Person, für EPK und Labels). Nichts erfinden, was nicht im Profil steht – lieber allgemeiner formulieren.', null);
    },
    newsletter() {
      ab.innerHTML = `<h2>💌 Newsletter</h2><p class="muted">Vorlage wählen, anpassen, verschicken – unter Fans & Newsletter.</p><div class="vgrid">${[['release', '🔊 Out now'], ['presave', '⏳ Pre-Save'], ['flp', '🎁 Gratis-FLP'], ['gig', '🎧 Auftritt'], ['update', '📰 Studio-Update']].map(([k, l]) => `<button class="vcard btnlike" data-nl="${k}"><div class="vi">${l.split(' ')[0]}</div><div><b>${l.split(' ').slice(1).join(' ')}</b><p>${esc(GEN.newsletter(k).betreff)}</p></div></button>`).join('')}</div>`;
      $$('[data-nl]', ab).forEach(b => b.onclick = () => newsletterForm(GEN.newsletter(b.dataset.nl, {})));
    },
  };
  await (T[aktiv] || T.caption)();
};

// =====================================================================
// Playlist-Register
// =====================================================================
VIEWS.playlists = async (view, rid) => {
  const { rows: rels } = await api('releases_list');
  const kommend = rels.filter(r => r.datum && r.datum >= addDays(heute(), -60)).sort((a, b) => a.datum.localeCompare(b.datum));
  rid = rid || (kommend.find(r => r.datum >= heute()) || kommend[0] || rels[0] || {}).id;
  const r = rels.find(x => String(x.id) === String(rid));
  const { settings: s } = await api('settings_get');
  const begriffe = (r?.suchbegriffe || [s.genre_keywords?.split(',').slice(0, 3).join(','), 'new progressive house', 'festival edm 2026'].join(',')).split(',').map(x => x.trim()).filter(Boolean);
  view.innerHTML = `
  <div class="head"><div><h1>Playlist-Register</h1><p>Passende Spotify-Playlists finden, bewerten, pitchen und nachfassen – pro Release.</p></div>
    <div class="actions"><select id="plRel" style="width:auto">${rels.map(x => `<option value="${x.id}" ${String(x.id) === String(rid) ? 'selected' : ''}>${esc(x.titel)}${x.datum ? ' · ' + datum(x.datum) : ''}</option>`).join('')}</select><button class="btn" id="plAdd">${icon('plus')} Per Link</button></div></div>
  ${!r ? '<div class="empty">Erst einen Release anlegen – Pitches gehören immer zu einem Song.</div>' : `
  <div class="panel" style="margin-bottom:16px"><div class="ph"><h2>🔎 Finder</h2><span class="muted" style="font-size:12.5px">bis zu 8 Begriffe · ca. 30 Treffer pro Begriff</span></div>
    <div class="tags-input" id="plBeg">${begriffe.map(b => `<span class="tag">${esc(b)}<button data-rm>×</button></span>`).join('')}<input id="plNeu" placeholder="Begriff + Enter (z. B. melodic progressive)"></div>
    <div class="chips" style="margin-top:8px">${['progressive house', 'big room', 'festival bangers', 'melodic house', 'edm hits 2026', 'mainstage', 'new dance music', 'workout edm', 'summer edm', 'euphoric'].map(b => `<button class="chip-btn" data-vb="${b}">+ ${b}</button>`).join('')}</div>
    <div class="actions" style="margin-top:12px"><button class="btn primary" id="plGo">${icon('playlists')} Playlists suchen</button><label class="check"><input type="checkbox" id="plKontakt"> nur mit Kontaktweg</label><label class="check"><input type="checkbox" id="plGross" checked> realistische Größe (300–200.000)</label></div>
    <div id="plErg" style="margin-top:14px"></div>
    <details class="hinweis"><summary>Wie bewertet der Finder?</summary><p class="muted" style="font-size:13px">Punkte für passende Genre-Begriffe in Name/Beschreibung, eine realistische Größe (2.000–50.000 Follower sind ideal), einen Kontaktweg (E-Mail, Instagram, SubmitHub, Groover …) und Hinweise auf Pflege („weekly“, „2026“). Spotify-eigene Listen (Editorial) gehen nur über den Pitch in Spotify for Artists. Finger weg von Listen, die gegen Geld „garantierte Streams“ versprechen – das kann zur Sperre des Songs führen.</p></details>
  </div>
  <div class="panel"><div class="ph"><h2>📋 Pitch-Liste: ${esc(r.titel)}</h2><span class="muted" id="plZahl" style="font-size:12.5px"></span></div><div id="plBoard"></div></div>`}`;
  $('#plRel').onchange = e => location.hash = '#/playlists/' + e.target.value;
  $('#plAdd').onclick = () => formModal({ title: 'Playlist per Link hinzufügen', fields: [{ k: 'url', label: 'Spotify-Playlist-Link', ph: 'https://open.spotify.com/playlist/…', req: true }],
    onSave: async d => { const x = await api('playlist_add', { url: d.url, release_id: rid }); toast('„' + x.name + '“ auf der Pitch-Liste'); route(); } });
  if (!r) return;
  // Suchbegriffe
  const beg = $('#plBeg');
  const begListe = () => $$('.tag', beg).map(t => t.firstChild.textContent.trim());
  const tagAdd = b => { if (!b || begListe().includes(b) || begListe().length >= 8) return; const sp = document.createElement('span'); sp.className = 'tag'; sp.innerHTML = `${esc(b)}<button data-rm>×</button>`; beg.insertBefore(sp, $('#plNeu')); sp.querySelector('[data-rm]').onclick = () => sp.remove(); };
  $$('[data-rm]', beg).forEach(b => b.onclick = () => b.parentElement.remove());
  $('#plNeu').onkeydown = e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); tagAdd(e.target.value.trim()); e.target.value = ''; } };
  $$('[data-vb]').forEach(b => b.onclick = () => tagAdd(b.dataset.vb));
  let ergebnis = [];
  const zeigeErg = () => {
    const nurK = $('#plKontakt').checked, gross = $('#plGross').checked;
    const liste = ergebnis.filter(p => (!nurK || p.kontakt) && (!gross || p.editorial || p.followers == null || (p.followers >= 300 && p.followers <= 200000)));
    $('#plErg').innerHTML = liste.length ? `<div class="tbl-wrap"><table class="tbl pltab"><thead><tr><th></th><th>Playlist</th><th class="num">Follower</th><th>Kontakt</th><th class="num">Score</th><th></th></tr></thead><tbody>
      ${liste.slice(0, 80).map(p => `<tr class="${p.editorial ? 'dim' : ''}"><td>${p.bild ? `<img src="${esc(p.bild)}" alt="" class="plimg" loading="lazy">` : ''}</td>
        <td><a href="${esc(p.url)}" target="_blank" rel="noopener"><b>${esc(p.name)}</b></a><div class="muted" style="font-size:12px">von ${esc(p.owner_name || '?')}${p.editorial ? ' · <span class="badge">Spotify Editorial → nur über Spotify for Artists</span>' : ''}</div></td>
        <td class="num">${p.followers == null ? '–' : fmt(p.followers)}</td><td style="font-size:12px;max-width:220px">${p.kontakt ? esc(p.kontakt) : (p.einreichen ? '<span class="muted">Einreichung erwähnt</span>' : '<span class="muted">–</span>')}</td>
        <td class="num"><span class="badge ${p.score >= 60 ? 'good' : p.score >= 40 ? 'acc' : ''}">${p.score}</span></td>
        <td>${p.pitch_status ? `<span class="badge">${esc(PITCH_STATUS[p.pitch_status])}</span>` : p.editorial ? '' : `<button class="btn sm" data-merk="${p.id}">+ Liste</button>`}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted" style="font-size:12.5px">${liste.length} Treffer${ergebnis.length > liste.length ? ` (${ergebnis.length - liste.length} ausgeblendet)` : ''}. Tipp: Lieber 20 gut passende Listen persönlich anschreiben als 200 per Copy-Paste.</p>` : '<div class="empty">Keine Treffer mit diesen Filtern.</div>';
    $$('[data-merk]').forEach(b => b.onclick = async () => { await api('pitch_save', { release_id: rid, playlist_id: b.dataset.merk }); const p = ergebnis.find(x => String(x.id) === b.dataset.merk); p.pitch_status = 'vorgemerkt'; b.outerHTML = '<span class="badge">Vorgemerkt</span>'; board(); });
  };
  $('#plKontakt').onchange = zeigeErg; $('#plGross').onchange = zeigeErg;
  $('#plGo').onclick = async e => {
    if ($('#plNeu').value.trim()) { tagAdd($('#plNeu').value.trim()); $('#plNeu').value = ''; }
    e.currentTarget.disabled = true; $('#plErg').innerHTML = '<div class="ki-laden"><span class="spinner"></span> Durchsuche Spotify … (dauert ca. 10–30 Sekunden)</div>';
    try { const x = await api('playlists_search', { release_id: rid, begriffe: begListe() }); ergebnis = x.rows; zeigeErg(); if (x.fehler?.length) toast(x.fehler[0], true); }
    catch (err) { $('#plErg').innerHTML = `<div class="alert">${esc(err.message)}${/Zugangsdaten|Spotify/.test(err.message) ? ' – <a href="#/einstellungen">Spotify in den Einstellungen verbinden</a>' : ''}</div>`; }
    finally { $('#plGo').disabled = false; }
  };
  // Pitch-Board
  async function board() {
    const { rows } = await api('pitches_list', null, { qs: '&release_id=' + rid });
    $('#plZahl').textContent = `${rows.length} Playlists · ${rows.filter(x => x.status === 'drin').length} drin`;
    if (!rows.length) { $('#plBoard').innerHTML = '<div class="empty">Noch leer. Oben suchen und „+ Liste“ klicken.</div>'; return; }
    $('#plBoard').innerHTML = `<div class="pboard">${Object.entries(PITCH_STATUS).map(([st, l]) => { const xs = rows.filter(x => x.status === st); return `<div class="pcol"><h3>${l} <span>${xs.length}</span></h3>${xs.map(p => {
      const fu = p.followup ? tageBis(p.followup) : null;
      return `<div class="pcard"><div style="display:flex;gap:8px;align-items:center">${p.bild ? `<img src="${esc(p.bild)}" class="plimg" alt="">` : ''}<div style="min-width:0"><a href="${esc(p.url)}" target="_blank" rel="noopener"><b>${esc(p.name)}</b></a><div class="muted" style="font-size:11.5px">${p.followers != null ? fmt(p.followers) + ' Follower · ' : ''}${esc(p.owner_name || '')}</div></div></div>
        ${p.kontakt ? `<div class="pk">${esc(p.kontakt)}</div>` : ''}${p.notiz ? `<div class="muted" style="font-size:12px;margin-top:4px">${esc(p.notiz)}</div>` : ''}
        <div class="m" style="margin-top:8px">${fu != null && st === 'angefragt' ? `<span class="date-chip ${fu <= 0 ? 'over' : ''}">Nachfassen ${fu <= 0 ? 'fällig' : kurz(p.followup)}</span>` : ''}${p.datum ? `<span class="date-chip">gepitcht ${kurz(p.datum)}</span>` : ''}</div>
        <div class="actions" style="margin-top:8px">${st !== 'drin' && st !== 'abgelehnt' ? `<button class="btn sm primary" data-pt="${p.id}">Pitch</button>` : ''}<select data-st="${p.id}" style="width:auto;padding:4px 8px;font-size:12.5px">${Object.entries(PITCH_STATUS).map(([k, l2]) => `<option value="${k}" ${k === st ? 'selected' : ''}>${l2}</option>`).join('')}</select><button class="iconbtn" data-pe="${p.id}">${icon('edit')}</button></div></div>`; }).join('')}</div>`; }).join('')}</div>`;
    $$('[data-st]').forEach(sel => sel.onchange = async () => { await api('pitch_save', { id: sel.dataset.st, status: sel.value }); if (sel.value === 'drin') toast('🎉 Geschafft! Gleich ein Danke an den Kurator posten?'); board(); });
    $$('[data-pe]').forEach(b => b.onclick = () => { const p = rows.find(x => String(x.id) === b.dataset.pe); formModal({ title: p.name, values: p,
      fields: [{ k: 'kontakt', label: 'Kontakt (E-Mail, @instagram, Einreich-Link)' }, { k: 'followup', label: 'Nachfassen am', type: 'date' }, { k: 'notiz', label: 'Notiz', type: 'textarea', rows: 3 }],
      onSave: async d => { await api('playlist_update', { id: p.playlist_id, kontakt: d.kontakt }); await api('pitch_save', { id: p.id, followup: d.followup, notiz: d.notiz }); board(); },
      onDelete: async () => { await api('pitch_delete', { id: p.id }); board(); } }); });
    $$('[data-pt]').forEach(b => b.onclick = async () => { const p = rows.find(x => String(x.id) === b.dataset.pt); pitchDialog(p, rid, board); });
  }
  board();
  // Bekannte Playlists anzeigen, solange nicht gesucht wurde
  const bekannt = await api('playlists_list', null, { qs: '&release_id=' + rid });
  if (bekannt.rows.length && !ergebnis.length) { ergebnis = bekannt.rows; zeigeErg(); $('#plErg').insertAdjacentHTML('afterbegin', '<p class="muted" style="font-size:12.5px;margin-top:0">Bisher gefundene Playlists (ohne neue Suche):</p>'); }
};
async function pitchDialog(p, rid, after) {
  const x = await api('pitch_text', null, { qs: `&release_id=${rid}&playlist_id=${p.playlist_id}` });
  const ig = (p.kontakt || '').match(/ig:@([\w.]+)/);
  const link = (p.kontakt || '').match(/https?:\/\/\S+|(?:submithub|groover)\.\S+/);
  const m = modal(`<div class="mh"><h2>Pitch an „${esc(p.name)}“</h2><button class="iconbtn" data-close>${icon('x')}</button></div>
    <label class="fld">Betreff<input id="ptB" value="${esc(x.betreff)}"></label>
    <label class="fld" style="margin-top:10px">Nachricht<textarea id="ptT" rows="12">${esc(x.text)}</textarea><small>Vorlage änderst du unter Einstellungen → Pitch-Vorlage. Persönlicher Satz zur Playlist wirkt Wunder.</small></label>
    <div class="actions" style="margin-top:12px">${x.email ? `<a class="btn primary" id="ptMail">${icon('fans')} Per Mail öffnen</a>` : ''}${ig ? `<a class="btn" href="https://instagram.com/${esc(ig[1])}" target="_blank" rel="noopener">Instagram-DM @${esc(ig[1])}</a>` : ''}${link ? `<a class="btn" href="${esc(link[0].startsWith('http') ? link[0] : 'https://' + link[0])}" target="_blank" rel="noopener">${icon('ext')} Einreich-Seite</a>` : ''}
      <button class="btn" id="ptCp">${icon('copy')} Text kopieren</button>${kiKnoepfe('kiPt', 'Persönlicher mit KI')}</div>
    <div class="mf"><span class="muted" style="font-size:12.5px">Danach auf „Angefragt“ setzen – Erinnerung zum Nachfassen kommt nach 7 Tagen.</span><button class="btn primary" id="ptDone">Als angefragt markieren</button></div>`, { wide: true });
  $$('[data-close]', m.el).forEach(b => b.onclick = m.close);
  const mail = $('#ptMail', m.el);
  if (mail) mail.onclick = () => { mail.href = `mailto:${x.email}?subject=${encodeURIComponent($('#ptB', m.el).value)}&body=${encodeURIComponent($('#ptT', m.el).value)}`; };
  $('#ptCp', m.el).onclick = () => copy($('#ptT', m.el).value, 'Pitch kopiert');
  kiVerdrahten(m.el, 'kiPt', () => `Mach diese Playlist-Pitch-Nachricht persönlicher und kürzer (max. 120 Wörter, Englisch, freundlich, kein Betteln). Playlist: „${p.name}“ von ${p.owner_name || 'unbekannt'}. Beschreibung der Playlist: ${p.beschreibung || '–'}\n\nEntwurf:\n${$('#ptT', m.el).value}\n\nNur die fertige Nachricht ausgeben.`, t => { $('#ptT', m.el).value = t; });
  $('#ptDone', m.el).onclick = async () => { await api('pitch_save', { id: p.id, status: 'angefragt' }); m.close(); toast('Angefragt – Nachfassen in 7 Tagen'); after(); };
}

// =====================================================================
// Instagram & TikTok
// =====================================================================
VIEWS.kanaele = async view => {
  const admin = ME.user.rolle === 'admin';
  const [st, { settings: s }, soz] = await Promise.all([api('oauth_status'), api('settings_get'), api('social_list')]);
  const karte = (p, name, farbe, info, felder, anleitung) => {
    const v = st[p];
    return `<div class="panel kanal" style="--c:${farbe}"><div class="ph"><h2><span class="dotp" style="--c:${farbe}"></span> ${name}</h2>${v ? `<span class="badge good">verbunden${v.user ? ': ' + esc(v.user) : ''}</span>` : '<span class="badge">nicht verbunden</span>'}</div>
      ${v ? `<p class="muted" style="font-size:13px">Letzter Abgleich: ${v.sync ? esc(v.sync.slice(0, 16)) : 'noch nie'} · Verbindung gültig bis ${datum(v.bis)}</p>
        <div class="actions"><button class="btn primary" data-sync="${p}">${icon('sync')} Jetzt abgleichen</button>${admin ? `<button class="btn ghost danger" data-trennen="${p}">Trennen</button>` : ''}</div>`
      : `<p class="muted" style="font-size:13.5px">${info}</p>
        ${admin ? `<details ${!s[felder[0]] ? 'open' : ''}><summary>Einrichtung (einmalig, ca. 15 Min.)</summary><ol class="tipps">${anleitung.map(a => `<li>${a}</li>`).join('')}</ol>
          <div class="row2">${felder.map(f => `<label class="fld">${f.includes('secret') ? 'Secret' : f.startsWith('ig') ? 'App-ID' : 'Client Key'}<input name="${f}" ${f.includes('secret') ? 'type="password"' : ''} value="${esc(s[f] || '')}"></label>`).join('')}</div>
          <p class="muted" style="font-size:12.5px">Redirect-URI zum Eintragen: <code>${esc(st.redirect)}</code> <button class="btn sm" data-cpu>${icon('copy')}</button></p>
          <div class="actions"><button class="btn" data-save="${p}">Speichern</button><a class="btn primary" href="oauth.php?p=${p}">Mit ${name} verbinden</a></div>
          ${p === 'instagram' ? `<hr><p class="muted" style="font-size:13px">Abkürzung: Im Meta-Dashboard unter „Instagram-API → Zugriffstoken generieren“ ein Token für dein Konto erzeugen und hier einfügen.</p><div class="actions"><input id="igTok" placeholder="IGAA…" style="flex:1"><button class="btn" id="igTokGo">Token verwenden</button></div>` : ''}</details>` : '<p class="muted">Ein Admin kann die Verbindung einrichten.</p>'}`}
    </div>`;
  };
  const posts = soz.rows;
  const z = soz.zeiten;
  view.innerHTML = `
  <div class="head"><div><h1>Instagram, TikTok & SoundCloud</h1><p>Follower, Posts und deren Zahlen kommen automatisch. Die Auswertung zeigt, welche Formate und Zeiten bei dir funktionieren.</p></div></div>
  <div class="grid g3 kanalgrid" style="align-items:start;margin-bottom:16px">
    ${karte('instagram', 'Instagram', '#e45fff', 'Braucht ein Profi-Konto (Creator oder Business – in der Instagram-App kostenlos umstellbar).', ['ig_app_id', 'ig_app_secret'],
      ['<a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com/apps</a> → App erstellen → Anwendungsfall „Nachrichten und Inhalte auf Instagram verwalten“.', 'Unter „API-Einrichtung mit Instagram-Login“ dein Instagram-Konto als Tester hinzufügen und in der Instagram-App die Einladung annehmen.', '„Business-Login einrichten“: Redirect-URI (unten) eintragen.', 'Instagram-App-ID und -Secret hier eintragen → Speichern → „Mit Instagram verbinden“.', 'Für dich selbst ist keine App-Prüfung nötig. Das Token wird automatisch alle 7 Tage verlängert.'])}
    ${karte('tiktok', 'TikTok', '#29e3ff', 'Läuft über TikToks Display API. Im Sandbox-Modus reicht es, dein eigenes Konto als Test-Nutzer einzutragen.', ['tt_client_key', 'tt_client_secret'],
      ['<a href="https://developers.tiktok.com/apps" target="_blank" rel="noopener">developers.tiktok.com</a> → Developer-Konto → „Connect an app“.', 'Produkte: „Login Kit“ und „Display API“ hinzufügen, Scopes user.info.basic, user.info.stats, video.list.', 'Redirect-URI (unten) bei Login Kit → Web eintragen.', 'Oben auf „Sandbox“ wechseln und dein TikTok-Konto unter „Target Users“ hinzufügen.', 'Client Key und Secret hier eintragen → Speichern → „Mit TikTok verbinden“.'])}
    <div class="panel kanal" style="--c:#ff7a1a"><div class="ph"><h2><span class="dotp" style="--c:#ff7a1a"></span> SoundCloud</h2>${st.soundcloud ? `<span class="badge good">verbunden${st.soundcloud.user ? ': ' + esc(st.soundcloud.user) : ''}</span>` : '<span class="badge">nicht verbunden</span>'}</div>
      ${st.soundcloud ? `<p class="muted" style="font-size:13px">Letzter Abgleich: ${st.soundcloud.sync ? esc(st.soundcloud.sync.slice(0, 16)) : 'noch nie'} · Follower, Plays je Track, Likes, Reposts, Kommentare.</p>
        <div class="actions"><button class="btn primary" data-sync="soundcloud">${icon('sync')} Jetzt abgleichen</button>${admin ? '<button class="btn ghost danger" data-trennen="soundcloud">Trennen</button>' : ''}</div>`
      : `<p class="muted" style="font-size:13.5px">Die SoundCloud-API gibt es nur mit <b>Artist Pro</b>. Ohne Pro: SoundCloud-Link am Release eintragen – dann läuft der Player trotzdem auf der Release-Seite, Follower unter „Zahlen“.</p>
        ${admin ? `<details ${!s.sc_client_id ? 'open' : ''}><summary>Einrichtung (ca. 5 Min.)</summary><ol class="tipps"><li><a href="https://soundcloud.com/you/apps" target="_blank" rel="noopener">soundcloud.com/you/apps</a> → „Register a new application“ (Name, Beschreibung, Website eintragen).</li><li>Client ID und Client Secret kopieren und hier einfügen.</li><li>Link zu deinem Profil eintragen → „Speichern & testen“.</li></ol>
          <div class="row2"><label class="fld">Client ID<input name="sc_client_id" value="${esc(s.sc_client_id || '')}"></label><label class="fld">Client Secret<input name="sc_client_secret" type="password" value="${esc(s.sc_client_secret || '')}"></label></div>
          <label class="fld" style="margin-top:8px">Profil-Link<input name="sc_profil" value="${esc(s.sc_profil || '')}" placeholder="https://soundcloud.com/ozeemusic"></label>
          <div class="actions" style="margin-top:10px"><button class="btn primary" id="scTest">Speichern & testen</button></div></details>` : ''}`}
    </div>
  </div>
  ${z && z.posts ? `<div class="panel" style="margin-bottom:16px"><div class="ph"><h2>Beste Posting-Zeiten</h2><span class="muted" style="font-size:12.5px">aus ${z.posts} Posts</span></div>
    <div class="grid g2"><div><h3>Wochentag (Ø Views)</h3><div class="wtage">${z.wochentage.map(w => { const max = Math.max(...z.wochentage.map(x => x.avg || 0)) || 1; return `<div title="${w.posts} Posts"><i style="height:${w.avg ? Math.max(6, w.avg / max * 90) : 3}px"></i><span>${w.tag}</span></div>`; }).join('')}</div></div>
    <div><h3>Uhrzeit</h3><div class="wtage">${z.stunden.map(w => { const max = Math.max(...z.stunden.map(x => x.avg || 0)) || 1; return `<div title="${w.posts} Posts"><i style="height:${Math.max(6, w.avg / max * 90)}px"></i><span>${w.von}h</span></div>`; }).join('')}</div>
    ${z.beste_zeit ? `<p class="muted" style="font-size:13px">Stärkstes Zeitfenster: <b>${z.beste_zeit}</b>. „Woche füllen“ plant automatisch an deinen besten Tagen.</p>` : ''}</div></div></div>` : ''}
  <div class="panel"><div class="ph"><h2>Letzte Posts</h2><div class="seg" id="sozFlt"><button data-p="" class="on">Alle</button><button data-p="instagram">Instagram</button><button data-p="tiktok">TikTok</button><button data-p="soundcloud">SoundCloud</button></div></div>
    <div id="sozGrid" class="soz-grid"></div></div>`;
  const zeichnen = pl => {
    const liste = posts.filter(p => !pl || p.plattform === pl);
    const avg = liste.length ? liste.reduce((a, p) => a + (+p.views || 0), 0) / liste.length : 0;
    $('#sozGrid').innerHTML = liste.length ? liste.map(p => `<div class="soz"><a href="${esc(p.permalink || '#')}" target="_blank" rel="noopener" class="soz-bild">${p.bild ? `<img src="${esc(p.bild)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span class="badge">${{ tiktok: 'TikTok', instagram: 'Insta', soundcloud: 'SoundCloud' }[p.plattform] || p.plattform}</span>${+p.views > avg * 1.5 && avg ? '<span class="badge good hot">🔥</span>' : ''}</a>
      <div class="soz-zahlen"><span>▶ ${fmt(p.views)}</span><span>♥ ${fmt(p.likes)}</span><span>💬 ${fmt(p.kommentare)}</span>${p.shares != null ? `<span>↗ ${fmt(p.shares)}</span>` : ''}${p.saves != null ? `<span>🔖 ${fmt(p.saves)}</span>` : ''}</div>
      <div class="soz-text">${esc((p.text || '').slice(0, 90))}</div>
      <div class="muted" style="font-size:11.5px">${esc((p.zeit || '').slice(0, 10))}</div>
      ${p.post_id ? `<span class="badge acc">im Plan: ${esc(p.post_format || p.post_titel || '')}</span>` : `<button class="btn sm" data-imp="${p.id}">In Auswertung übernehmen</button>`}</div>`).join('')
      : '<div class="empty">Noch keine Posts – nach dem Verbinden „Jetzt abgleichen“.</div>';
    $$('[data-imp]').forEach(b => b.onclick = () => formModal({ title: 'Welches Format war das?', intro: '<p class="muted" style="margin-top:-6px;font-size:13.5px">Damit die Auswertung weiß, welches Format wie lief.</p>',
      fields: [{ k: 'vorlage', label: 'Format', type: 'select', opts: { '': '– weiß nicht –', ...Object.fromEntries(VORLAGEN.map(v => [v.id, SAEULEN[v.saeule].emoji + ' ' + v.name])) } }],
      onSave: async d => { const v = VORLAGE[d.vorlage]; await api('social_import', { id: b.dataset.imp, vorlage: d.vorlage, format: v?.name, saeule: v?.saeule }); toast('Übernommen'); route(); } }));
  };
  zeichnen('');
  $$('#sozFlt button').forEach(b => b.onclick = () => { $$('#sozFlt button').forEach(x => x.classList.toggle('on', x === b)); zeichnen(b.dataset.p); });
  $$('[data-sync]').forEach(b => b.onclick = async () => { b.disabled = true; toast('Hole Daten …'); try { const r = await api('social_sync', { plattform: b.dataset.sync }); toast(`✓ ${r.konto}: ${fmt(r.follower)} Follower, ${r.posts} Posts`); route(); } catch (e) { b.disabled = false; } });
  $$('[data-trennen]').forEach(b => b.onclick = async () => { if (!confirm('Verbindung trennen?')) return; await api('oauth_trennen', { plattform: b.dataset.trennen }); route(); });
  $$('[data-save]').forEach(b => b.onclick = async () => { const d = {}; $$('.kanal input[name]').forEach(i => d[i.name] = i.value); await api('settings_save', d); toast('Gespeichert'); });
  $$('[data-cpu]').forEach(b => b.onclick = () => copy(st.redirect, 'Redirect-URI kopiert'));
  const sc = $('#scTest'); if (sc) sc.onclick = async () => { const d = {}; $$('.kanal input[name^="sc_"]').forEach(i => d[i.name] = i.value); await api('settings_save', d); sc.disabled = true; toast('Verbinde mit SoundCloud …');
    try { const r = await api('social_sync', { plattform: 'soundcloud' }); toast(`✓ ${r.konto}: ${fmt(r.follower)} Follower, ${r.posts} Tracks, ${fmt(r.plays)} Plays`); route(); } catch (e) { sc.disabled = false; } };
  const tg = $('#igTokGo'); if (tg) tg.onclick = async () => { const r = await api('ig_token_setzen', { token: $('#igTok').value.trim() }); toast(`✓ ${r.konto} verbunden`); ME = await api('me'); route(); };
};

// =====================================================================
// Fans & Newsletter
// =====================================================================
async function newsletterForm(vorlage = {}, extra = {}) {
  const nl = { betreff: vorlage.betreff || '', text: vorlage.text || '', ...extra };
  const { rows: rels } = await api('releases_list');
  formModal({ title: nl.id ? 'Newsletter bearbeiten' : 'Neuer Newsletter', wide: true, values: nl,
    intro: '<p class="muted" style="margin-top:-6px;font-size:13px">Platzhalter: <code>{vorname}</code> · <code>{teilen_link}</code> (persönlicher Empfehlungslink des Fans). Abmelde-Link wird automatisch angehängt.</p>',
    fields: [{ k: 'betreff', label: 'Betreff', req: true }, { k: 'text', label: 'Text', type: 'textarea', rows: 14 },
      { k: 'zielgruppe', label: 'Nur an Fans mit Interesse', type: 'select', opts: { '': 'Alle bestätigten Fans', releases: 'Neue Releases', producer: 'Producer-Content', gigs: 'Auftritte', exklusiv: 'Previews & Exklusives' }, half: true },
      { k: 'release_id', label: 'Gehört zu Release', type: 'select', opts: { '': '–', ...Object.fromEntries(rels.map(r => [r.id, r.titel])) }, half: true }],
    onSave: async d => { const r = await api('newsletter_save', { ...d, id: nl.id }); toast('Entwurf gespeichert'); if (location.hash.startsWith('#/fans')) route(); else location.hash = '#/fans'; return r; },
    onDelete: nl.id ? async () => { await api('newsletter_delete', { id: nl.id }); route(); } : null });
}
VIEWS.fans = async view => {
  const admin = ME.user.rolle === 'admin';
  const [{ rows: fans }, nl, { settings: s }, dls] = await Promise.all([api('fans_list'), api('newsletters_list'), api('settings_get'), api('downloads_list')]);
  const best = fans.filter(f => +f.bestaetigt && !+f.abgemeldet), offen = fans.filter(f => !+f.bestaetigt && !+f.abgemeldet), ab = fans.filter(f => +f.abgemeldet);
  const interessen = {}; best.forEach(f => (f.interessen || '').split(',').filter(Boolean).forEach(i => interessen[i] = (interessen[i] || 0) + 1));
  const werber = fans.filter(f => +f.ref_anmeldungen || +f.ref_klicks).sort((a, b) => b.ref_anmeldungen - a.ref_anmeldungen || b.ref_klicks - a.ref_klicks).slice(0, 8);
  const quellen = {}; fans.forEach(f => { const q = (f.quelle || 'manuell').split(':')[0]; quellen[q] = (quellen[q] || 0) + 1; });
  const INT = { releases: 'Releases', producer: 'Producer', gigs: 'Auftritte', exklusiv: 'Exklusives' };
  view.innerHTML = `
  <div class="head"><div><h1>Fans & Newsletter</h1><p>Deine eigene Liste – unabhängig von jedem Algorithmus. Mit Double-Opt-in, Interessen und Empfehlungslinks.</p></div>
    <div class="actions"><a class="btn" href="api.php?a=fans_csv">CSV</a><button class="btn" id="fanQr">${icon('qr')} Anmelde-QR</button><button class="btn primary" id="nlNeu">${icon('plus')} Newsletter</button></div></div>
  ${!nl.mail_from ? `<div class="note" style="margin-bottom:16px">Damit Bestätigungs-Mails und Newsletter rausgehen: unten bei <b>Einstellungen</b> eine Absender-Adresse eintragen, die es bei Hostinger als Postfach gibt (z. B. news@ozeemusic.com).</div>` : ''}
  <div class="grid g-auto" style="margin-bottom:16px">
    <div class="kpi"><div class="pl">Bestätigte Fans</div><div class="val">${fmt(best.length)}</div><div class="delta">bekommen Newsletter</div></div>
    <div class="kpi"><div class="pl">Warten auf Bestätigung</div><div class="val">${fmt(offen.length)}</div><div class="delta">${offen.length && admin ? '<a href="#" id="dosend">Bestätigungs-Mail senden</a>' : '–'}</div></div>
    <div class="kpi"><div class="pl">Über Empfehlungen</div><div class="val">${fmt(fans.filter(f => f.ref_von).length)}</div><div class="delta">durch Fans geworben</div></div>
    <div class="kpi"><div class="pl">Abgemeldet</div><div class="val">${fmt(ab.length)}</div><div class="delta">&nbsp;</div></div>
  </div>
  <div class="grid g3" style="align-items:start">
    <div class="panel span2"><div class="ph"><h2>Newsletter</h2><span class="muted" style="font-size:12.5px">${nl.empfaenger} Empfänger</span></div>
      <div class="chips" style="margin-bottom:12px">${[['release', '🔊 Out now'], ['presave', '⏳ Pre-Save'], ['flp', '🎁 FLP'], ['gig', '🎧 Auftritt'], ['update', '📰 Update']].map(([k, l]) => `<button class="chip-btn" data-vl="${k}">${l}</button>`).join('')}</div>
      ${nl.rows.length ? `<ul class="list">${nl.rows.map(n => `<li><div class="grow"><div class="t">${esc(n.betreff)}</div><div class="s">${+n.gesendet ? `gesendet ${esc((n.gesendet_am || '').slice(0, 16))} an ${n.empfaenger}` : 'Entwurf'}${n.zielgruppe ? ' · nur ' + esc(INT[n.zielgruppe] || n.zielgruppe) : ''}</div></div>
        ${+n.gesendet ? '' : `<button class="btn sm" data-nle="${n.id}">${icon('edit')}</button><button class="btn sm" data-nlt="${n.id}">Test an mich</button><button class="btn sm primary" data-nls="${n.id}">Senden</button>`}</li>`).join('')}</ul>` : '<div class="empty">Noch kein Newsletter. Oben eine Vorlage wählen.</div>'}
      <hr><div class="ph"><h2>Fans (${fans.length})</h2><div class="actions"><input id="fanSuche" placeholder="Suchen …" style="width:180px"><button class="btn sm" id="fanAdd">${icon('plus')} Fan</button></div></div>
      <div class="tbl-wrap" style="max-height:440px;overflow:auto"><table class="tbl"><thead><tr><th>E-Mail</th><th>Interessen</th><th>Quelle</th><th class="num">Geworben</th><th>Status</th><th></th></tr></thead><tbody id="fanBody"></tbody></table></div>
    </div>
    <div class="grid" style="gap:16px">
      <div class="panel"><h2>🏆 Top-Empfehler</h2>${werber.length ? `<ul class="list">${werber.map(f => `<li><div class="grow"><div class="t">${esc(f.name || f.email)}</div><div class="s">${f.ref_klicks} Aufrufe</div></div><b>${f.ref_anmeldungen}</b></li>`).join('')}</ul>` : '<p class="muted" style="font-size:13px">Jeder bestätigte Fan bekommt einen persönlichen Link. Wer Freunde einlädt, landet hier.</p>'}</div>
      <div class="panel"><h2>Interessen</h2>${Object.keys(interessen).length ? Object.entries(interessen).map(([k, n]) => `<div class="balken"><span>${esc(INT[k] || k)}</span><i style="width:${n / best.length * 100}%"></i><b>${n}</b></div>`).join('') : '<p class="muted" style="font-size:13px">Noch keine Daten.</p>'}
        <h3 style="margin-top:14px">Woher</h3>${Object.entries(quellen).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="balken"><span>${esc(k)}</span><i style="width:${n / fans.length * 100}%"></i><b>${n}</b></div>`).join('') || '<p class="muted">–</p>'}</div>
      ${admin ? `<div class="panel form"><h2>Einstellungen</h2>
        <label>Absender-Adresse<input name="mail_from" value="${esc(s.mail_from || '')}" placeholder="news@ozeemusic.com"><small>Muss bei Hostinger als Postfach existieren.</small></label>
        <label>Text der Anmelde-Box<textarea name="fan_box_text" rows="2" placeholder="Neue Releases, Projektdateien und Auftritte – direkt in dein Postfach.">${esc(s.fan_box_text || '')}</textarea></label>
        <label>Belohnung für Empfehlungen<select name="fan_reward"><option value="">– keine –</option>${dls.rows.map(d => `<option value="${d.id}" ${String(d.id) === String(s.fan_reward) ? 'selected' : ''}>${esc(d.titel)}${+d.exklusiv ? ' (exklusiv)' : ''}</option>`).join('')}</select></label>
        <label>…ab so vielen Anmeldungen<input name="fan_reward_schwelle" type="number" min="1" value="${esc(s.fan_reward_schwelle || 3)}"></label>
        <button class="btn" id="fanSet">Speichern</button></div>` : ''}
    </div></div>`;
  const zeichneFans = q => {
    const liste = fans.filter(f => !q || (f.email + ' ' + (f.name || '')).toLowerCase().includes(q.toLowerCase()));
    $('#fanBody').innerHTML = liste.map(f => `<tr><td>${esc(f.email)}${f.name ? `<div class="muted" style="font-size:12px">${esc(f.name)}</div>` : ''}</td><td style="font-size:12px">${(f.interessen || '').split(',').filter(Boolean).map(i => INT[i] || i).join(', ')}</td><td style="font-size:12px" class="muted">${esc(f.quelle || '')}</td><td class="num">${f.ref_anmeldungen || 0}</td>
      <td>${+f.abgemeldet ? '<span class="badge">abgemeldet</span>' : +f.bestaetigt ? '<span class="badge good">bestätigt</span>' : '<span class="badge warn">offen</span>'}</td><td><button class="iconbtn" data-fdel="${f.id}">${icon('trash')}</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Noch keine Fans. Die Anmeldung steckt auf /l/bio, auf Download-Seiten und unter /fans.</td></tr>';
    $$('[data-fdel]').forEach(b => b.onclick = async () => { if (!confirm('Fan endgültig löschen?')) return; await api('fan_delete', { id: b.dataset.fdel }); route(); });
  };
  zeichneFans('');
  $('#fanSuche').oninput = e => zeichneFans(e.target.value);
  $('#nlNeu').onclick = () => newsletterForm(GEN.newsletter('update'));
  $$('[data-vl]').forEach(b => b.onclick = () => newsletterForm(GEN.newsletter(b.dataset.vl, {})));
  $$('[data-nle]').forEach(b => b.onclick = () => newsletterForm(nl.rows.find(n => String(n.id) === b.dataset.nle), { id: +b.dataset.nle }));
  $$('[data-nlt]').forEach(b => b.onclick = async () => { const r = await api('newsletter_test', { id: b.dataset.nlt }); toast(r.ok ? 'Test an ' + r.an + ' geschickt' : 'Mail-Versand fehlgeschlagen', !r.ok); });
  $$('[data-nls]').forEach(b => b.onclick = async () => {
    const n = nl.rows.find(x => String(x.id) === b.dataset.nls);
    if (!confirm(`„${n.betreff}“ jetzt an ${nl.empfaenger} bestätigte Fans${n.zielgruppe ? ' (gefiltert)' : ''} senden?`)) return;
    b.disabled = true; let ab = 0, summe = 0;
    for (;;) { b.textContent = `Sende … ${summe}`; const r = await api('newsletter_send', { id: n.id, ab }); summe += r.gesendet; ab = r.ab; if (!r.weiter) break; }
    toast(`✓ An ${summe} Fans verschickt`); route();
  });
  $('#fanAdd').onclick = () => formModal({ title: 'Fan hinzufügen', intro: '<p class="muted" style="margin-top:-6px;font-size:13px">Z. B. vom Merch-Stand. Bekommt eine Bestätigungs-Mail und erst danach Newsletter.</p>',
    fields: [{ k: 'email', label: 'E-Mail', type: 'email', req: true }, { k: 'name', label: 'Vorname', half: true }, { k: 'quelle', label: 'Quelle', half: true, def: 'Gig / Merch' }, { k: 'interessen', label: 'Interessen', type: 'select', opts: { releases: 'Releases', 'releases,producer': 'Releases + Producer', 'releases,gigs': 'Releases + Auftritte' } }],
    onSave: async d => { await api('fan_save', d); route(); } });
  const ds = $('#dosend'); if (ds) ds.onclick = async e => { e.preventDefault(); let off = 0, n = 0; for (;;) { const r = await api('fans_bestaetigung_senden', { offset: off }); n += r.gesendet; off += 40; if (!r.weiter) break; } toast(`${n} Bestätigungs-Mails verschickt`); };
  const fs = $('#fanSet'); if (fs) fs.onclick = async () => { const d = {}; $$('.panel.form [name]', view).forEach(i => d[i.name] = i.value); await api('settings_save', d); toast('Gespeichert'); route(); };
  $('#fanQr').onclick = () => qrModal(ME.base + '/fans', 'fan-anmeldung');
};

// =====================================================================
// Branding-Studio: Farben, Schriften, Bio, Cover-Ideen, Story-/Post-Grafiken, Cockpit-Look
// =====================================================================
const SCHRIFT_PAARE = [
  ['Space Grotesk + Inter', 'Modern, technisch, klar – passt zu Festival-EDM.', 'Space Grotesk', 'Inter'],
  ['Unbounded + Inter', 'Breit und laut – starke Cover-Titel.', 'Unbounded', 'Inter'],
  ['Montserrat Black + Inter', 'Klassischer EDM-Look, sehr gut lesbar auf Postern.', 'Montserrat', 'Inter'],
  ['Syne + Manrope', 'Kunstvoller, etwas eigenwillig – für melodischere Releases.', 'Syne', 'Manrope'],
  ['Bebas Neue + Inter', 'Hoch und schmal – stark für Event-Plakate.', 'Bebas Neue', 'Inter'],
];
function hexZuHsl(hex) { let r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0, l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s * 100, l * 100]; }
function hslZuHex(h, s, l) { h = ((h % 360) + 360) % 360; s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); }
function paletten(basis) {
  const [h, s, l] = hexZuHsl(basis);
  return {
    'Markenkern': [basis, '#000000', '#ffffff', hslZuHex(h, s, Math.max(12, l - 35)), hslZuHex(h + 30, Math.min(100, s), l)],
    'Komplementär': [basis, hslZuHex(h + 180, s, l), '#0b0b0f', '#f4f4f0', hslZuHex(h + 180, s * .6, 25)],
    'Analog': [hslZuHex(h - 30, s, l), basis, hslZuHex(h + 30, s, l), '#0a0a0a', '#fafafa'],
    'Triade': [basis, hslZuHex(h + 120, s, l), hslZuHex(h + 240, s, l), '#09090b', '#f5f5f5'],
    'Monochrom': [hslZuHex(h, s, 90), hslZuHex(h, s, 70), basis, hslZuHex(h, s, 30), hslZuHex(h, s, 12)],
  };
}
VIEWS.brand = async view => {
  const admin = ME.user.rolle === 'admin';
  const { settings: s } = await api('settings_get');
  const brand = (() => { try { return JSON.parse(s.brand || '{}') || {}; } catch (e) { return {}; } })();
  let farben = brand.farben && brand.farben.length ? brand.farben : ['#f3ef3d', '#000000', '#ffffff', '#3d3c0f', '#ffd43d'];
  const storyRel = new URLSearchParams((location.hash.split('?')[1] || '')).get('story');
  const [{ rows: rels }, { rows: events }, media] = await Promise.all([api('releases_list'), api('events_list'), api('media_list')]);
  const theme = document.documentElement.dataset.theme;
  view.innerHTML = `
  <div class="head"><div><h1>Branding-Studio</h1><p>Eine Identität für alles: Farben, Schriften, Texte, Cover-Ideen und fertige Grafiken für Storys & Posts.</p></div></div>
  <div class="grid g2" style="align-items:start">
    <div class="grid" style="gap:16px">
      <div class="panel"><div class="ph"><h2>🎨 Farbpalette</h2>${admin ? '<button class="btn sm primary" id="palSave">Speichern</button>' : ''}</div>
        <div class="palette" id="palAkt">${farben.map((f, i) => `<label class="sw" style="background:${f}"><input type="color" value="${f}" data-f="${i}"><span>${f}</span></label>`).join('')}</div>
        <div class="row2" style="margin-top:12px;align-items:end"><label class="fld">Ausgangsfarbe<input type="color" id="palBasis" value="${farben[0]}"></label><div class="muted" style="font-size:12.5px">Vorschläge aus deiner Hauptfarbe – antippen zum Übernehmen.</div></div>
        <div id="palVor"></div>
        <label class="check" style="margin-top:10px"><input type="checkbox" id="palPub" ${!s.farbe ? 'checked' : ''}> Erste Farbe als Akzent auf Smart Links, Bio & Presse-Kit</label>
      </div>
      <div class="panel"><h2>🔤 Schriften</h2><div class="fonts">${SCHRIFT_PAARE.map(([n, d, h, b]) => `<label class="fontpaar ${brand.fonts === n ? 'on' : ''}"><input type="radio" name="fp" value="${esc(n)}" ${brand.fonts === n ? 'checked' : ''}><b style="font-family:'${h}',var(--head);font-size:20px">${esc(n.split(' + ')[0])}</b><span style="font-family:'${b}',var(--font)">${esc(d)}</span><a href="https://fonts.google.com/specimen/${encodeURIComponent(h)}" target="_blank" rel="noopener" class="muted" style="font-size:12px">Bei Google Fonts ansehen ↗</a></label>`).join('')}</div>
        <p class="muted" style="font-size:12px">Für Canva/Photoshop herunterladen – im Cockpit selbst laufen die Schriften lokal.</p></div>
      <div class="panel"><h2>🖥 Look des Cockpits</h2><div class="themes">${[['ozee', 'OZEE', '#000', '#f3ef3d'], ['abendrot', 'Abendrot', '#120d16', '#ff8a4c'], ['neon', 'Neon Club', '#07051a', '#22e6ff'], ['tag', 'Tageslicht', '#f6f3ee', '#b84b0a']].map(([k, n, bg, ac]) => `<button class="themebtn ${theme === k ? 'on' : ''}" data-theme="${k}" style="--tb:${bg};--ta:${ac}"><i></i>${n}</button>`).join('')}</div>
        <p class="muted" style="font-size:12.5px">Gilt für dieses Gerät. ${admin ? '<a href="#" id="themeStd">Als Standard fürs ganze Team setzen</a>' : ''}</p></div>
    </div>
    <div class="grid" style="gap:16px">
      <div class="panel form"><div class="ph"><h2>🪪 Künstlerprofil</h2><button class="btn sm" id="dnaB">🧬 DNA</button></div>
        <label>Kurz-Bio (Profile, 1–2 Sätze)<textarea name="bio_kurz" rows="2" ${!admin ? 'disabled' : ''}>${esc(s.bio_kurz || '')}</textarea></label>
        <label>Lange Bio (Presse-Kit, ~150 Wörter)<textarea name="bio_lang" rows="7" ${!admin ? 'disabled' : ''}>${esc(s.bio_lang || '')}</textarea></label>
        <div class="actions"><button class="btn sm" id="bioGen">🪄 Aus DNA erzeugen</button>${kiKnoepfe('kiBio2')}${admin ? '<button class="btn sm primary" id="bioSave">Speichern</button>' : ''}</div></div>
      <div class="panel"><div class="ph"><h2>🖼 Cover- & Poster-Ideen</h2><div class="actions"><select id="covRel" style="width:auto"><option value="">Titel frei</option>${rels.slice(0, 20).map(r => `<option value="${esc(r.titel)}">${esc(r.titel)}</option>`).join('')}</select><button class="btn sm" id="covGo">🎲 Neue Ideen</button></div></div>
        <div id="covOut" class="cov-grid"></div>
        <div class="actions" style="margin-top:10px">${kiKnoepfe('kiCov', ME.ki ? 'Bildkonzepte mit KI' : 'Bildkonzepte: Prompt für Claude')}</div>
        <p class="muted" style="font-size:12px">Die englischen Prompts funktionieren in Midjourney, ChatGPT (Bilder), Firefly oder Ideogram.</p></div>
    </div>
  </div>
  <div class="panel" style="margin-top:16px" id="storyPanel"><div class="ph"><h2>📱 Grafiken für Storys, Posts & Events</h2><span class="muted" style="font-size:12.5px">in deinen Markenfarben – als PNG herunterladen</span></div>
    <div class="story-wrap"><div class="story-form form">
      <label>Vorlage<select id="sgT"><option value="outnow">🔊 Out now</option><option value="presave">⏳ Pre-Save / Countdown</option><option value="ankuendigung">📣 Neuer Release angekündigt</option><option value="event">🎧 Auftritt / Event</option><option value="flp">🎁 Gratis-FLP</option><option value="zitat">💬 Statement / Zitat</option></select></label>
      <label>Format<select id="sgF"><option value="story">Story / Reel 9:16</option><option value="post">Post 4:5</option><option value="quadrat">Quadrat 1:1</option></select></label>
      <label>Release<select id="sgR"><option value="">–</option>${rels.slice(0, 30).map(r => `<option value="${r.id}" ${String(r.id) === storyRel ? 'selected' : ''}>${esc(r.titel)}</option>`).join('')}</select></label>
      <label>Event<select id="sgE"><option value="">–</option>${events.filter(e => e.datum >= addDays(heute(), -7)).map(e => `<option value="${e.id}">${esc(e.titel)} · ${datum(e.datum)}</option>`).join('')}</select></label>
      <label>Titel<input id="sgTi"></label><label>Zeile 2<input id="sgZ2"></label><label>Kleine Zeile<input id="sgZ3"></label>
      <label>Bild<select id="sgB"><option value="cover">Cover des Releases</option>${media.rows.filter(m => !/\.pdf$/.test(m.datei)).map(m => `<option value="m${m.id}">Foto: ${esc(m.titel || m.original_name)}</option>`).join('')}<option value="keins">Kein Bild (nur Farbe)</option></select></label>
      <label>Eigenes Bild<input type="file" id="sgUp" accept="image/*"></label>
      <div class="actions"><button class="btn primary" id="sgDl">${icon('downloads')} PNG herunterladen</button></div>
    </div><div class="story-prev"><canvas id="sgC"></canvas></div></div>
  </div>`;
  // Palette
  const palZeichnen = () => {
    $('#palAkt').innerHTML = farben.map((f, i) => `<label class="sw" style="background:${f}"><input type="color" value="${f}" data-f="${i}"><span>${f}</span></label>`).join('');
    $$('#palAkt [data-f]').forEach(inp => inp.oninput = () => { farben[+inp.dataset.f] = inp.value; inp.parentElement.style.background = inp.value; inp.nextElementSibling.textContent = inp.value; story(); });
    const p = paletten($('#palBasis').value);
    $('#palVor').innerHTML = Object.entries(p).map(([n, fs]) => `<button class="palvor" data-pal="${esc(n)}"><span>${n}</span><span class="mini">${fs.map(f => `<i style="background:${f}"></i>`).join('')}</span></button>`).join('');
    $$('[data-pal]').forEach(b => b.onclick = () => { farben = [...p[b.dataset.pal]]; palZeichnen(); story(); });
  };
  $('#palBasis').oninput = palZeichnen; palZeichnen();
  const ps = $('#palSave'); if (ps) ps.onclick = async () => {
    const fp = $('input[name=fp]:checked');
    await api('settings_save', { brand: JSON.stringify({ ...brand, farben, fonts: fp ? fp.value : brand.fonts }), farbe: $('#palPub').checked ? '' : (s.farbe || '') });
    ME = await api('me'); toast('Marke gespeichert');
  };
  $$('input[name=fp]').forEach(r => r.onchange = () => { $$('.fontpaar').forEach(l => l.classList.toggle('on', l.contains(r) && r.checked)); if (ps) ps.click(); });
  // Theme
  $$('[data-theme]', view).forEach(b => b.onclick = () => { themeSetzen(b.dataset.theme); try { localStorage.setItem('ozThemeEigen', b.dataset.theme); } catch (e) { } $$('[data-theme]', view).forEach(x => x.classList.toggle('on', x === b)); });
  const ts = $('#themeStd'); if (ts) ts.onclick = async e => { e.preventDefault(); await api('settings_save', { theme: document.documentElement.dataset.theme }); toast('Standard-Look gespeichert'); };
  // Bio
  $('#dnaB').onclick = () => dnaBearbeiten();
  $('#bioGen').onclick = () => { const d = { ...ME.dna, kuenstler: ME.kuenstler }; $('[name=bio_kurz]').value = GEN.bio(d, false); $('[name=bio_lang]').value = GEN.bio(d, true); };
  kiVerdrahten(view, 'kiBio2', () => 'Schreib eine Kurz-Bio (max. 2 Sätze, dritte Person, Englisch) und eine Presse-Bio (ca. 150 Wörter, dritte Person, Englisch). Trenne beide mit einer Zeile „---“. Nur Fakten aus dem Profil, nichts erfinden.', t => { const [a, b] = t.split(/\n-{3,}\n/); $('[name=bio_kurz]').value = (a || '').trim(); if (b) $('[name=bio_lang]').value = b.trim(); });
  const bs = $('#bioSave'); if (bs) bs.onclick = async () => { await api('settings_save', { bio_kurz: $('[name=bio_kurz]').value, bio_lang: $('[name=bio_lang]').value }); toast('Bio gespeichert'); };
  // Cover-Ideen
  const cov = () => { const ideen = GEN.coverIdeen({ ...ME.dna, farben, kuenstler: ME.kuenstler }, $('#covRel').value);
    $('#covOut').innerHTML = ideen.map((c, i) => `<div class="cov"><div class="cov-farbe" style="background:linear-gradient(135deg,${farben[0]},${farben[3] || farben[1]})"></div><b>${esc(c.titel)}</b><p class="muted">${esc(c.beschreibung)}</p><button class="btn sm" data-cov="${i}">${icon('copy')} Bild-Prompt</button></div>`).join('');
    $$('[data-cov]').forEach(b => b.onclick = () => copy(ideen[+b.dataset.cov].prompt, 'Prompt kopiert')); };
  $('#covGo').onclick = cov; $('#covRel').onchange = cov; cov();
  kiVerdrahten(view, 'kiCov', () => `Entwickle 5 Bildkonzepte für ein Single-Cover${$('#covRel').value ? ' für „' + $('#covRel').value + '“' : ''} und 2 für ein Event-Poster. Markenfarben: ${farben.join(', ')}. Je Konzept: Titel, Bildidee (2 Sätze, Deutsch), Bildgenerator-Prompt (Englisch, 1:1, ohne Text im Bild).`, null);
  // Story-Generator
  const c = $('#sgC'), ctx2 = c.getContext('2d');
  let bild = null, eigenes = null;
  const MASSE = { story: [1080, 1920], post: [1080, 1350], quadrat: [1080, 1080] };
  const ladeBild = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  const texteVorbelegen = () => {
    const r = rels.find(x => String(x.id) === $('#sgR').value), e = events.find(x => String(x.id) === $('#sgE').value), t = $('#sgT').value;
    const d = r?.datum ? new Date(r.datum + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '';
    const v = { outnow: [r?.titel || 'NEW MUSIC', 'OUT NOW', r?.label || 'Link in bio'], presave: [r?.titel || 'NEW MUSIC', d ? d.toUpperCase() : 'SOON', 'Pre-save – link in bio'], ankuendigung: ['NEW MUSIC', r?.titel || '', d ? 'Out ' + d : 'Coming soon'],
      event: [e ? e.titel : 'LIVE', e ? new Date(e.datum + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }).toUpperCase() : 'DATUM', e ? [e.ort, e.stadt].filter(Boolean).join(' · ') : 'Ort'],
      flp: ['FREE FLP', r?.titel || 'Project file', 'Download – link in bio'], zitat: ['“Make it feel like the last song of the festival.”', '', ME.kuenstler] }[t];
    $('#sgTi').value = v[0]; $('#sgZ2').value = v[1]; $('#sgZ3').value = v[2];
  };
  const story = async () => {
    try { await Promise.all([document.fonts.load('700 40px "Space Grotesk"'), document.fonts.load('500 40px Inter')]); } catch (e) { }
    const [w, h] = MASSE[$('#sgF').value]; c.width = w; c.height = h;
    const [a, dunkel, hell, tief] = [farben[0], farben[1] || '#000', farben[2] || '#fff', farben[3] || farben[1] || '#111'];
    const r = rels.find(x => String(x.id) === $('#sgR').value), wahl = $('#sgB').value;
    const quelle = eigenes || (wahl === 'cover' ? r?.cover_url : wahl.startsWith('m') ? 'img.php?id=' + wahl.slice(1) : null);
    if (!bild || bild._src !== quelle) { bild = await ladeBild(quelle); if (bild) bild._src = quelle; }
    const g = ctx2;
    g.fillStyle = dunkel; g.fillRect(0, 0, w, h);
    const t = $('#sgT').value;
    if (bild) {
      // Hintergrund: unscharfes Bild, darauf scharfes Bild
      g.save(); g.filter = 'blur(40px) brightness(.45) saturate(1.3)'; const s0 = Math.max(w / bild.width, h / bild.height) * 1.15; g.drawImage(bild, (w - bild.width * s0) / 2, (h - bild.height * s0) / 2, bild.width * s0, bild.height * s0); g.restore();
      const gr = Math.min(w * .78, h * .5), x = (w - gr) / 2, y = h * (t === 'zitat' ? .12 : .17);
      g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 60; g.shadowOffsetY = 20;
      const s1 = Math.max(gr / bild.width, gr / bild.height); g.beginPath(); g.roundRect ? g.roundRect(x, y, gr, gr, 28) : g.rect(x, y, gr, gr); g.clip();
      g.drawImage(bild, x + (gr - bild.width * s1) / 2, y + (gr - bild.height * s1) / 2, bild.width * s1, bild.height * s1); g.restore();
    } else {
      const gd = g.createLinearGradient(0, 0, w, h); gd.addColorStop(0, tief); gd.addColorStop(1, dunkel); g.fillStyle = gd; g.fillRect(0, 0, w, h);
      g.strokeStyle = a; g.globalAlpha = .18; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w / 2, h * .4, 120 + i * 70, 0, Math.PI * 2); g.stroke(); } g.globalAlpha = 1;
    }
    // Akzentbalken + Texte
    const basisY = bild ? h * (t === 'zitat' ? .12 : .17) + Math.min(w * .78, h * .5) + h * .06 : h * .55;
    g.textAlign = 'center'; g.fillStyle = a;
    const titel = $('#sgTi').value, z2 = $('#sgZ2').value, z3 = $('#sgZ3').value;
    const passend = (txt, maxB, start) => { let s2 = start; do { g.font = `700 ${s2}px "Space Grotesk", Inter, sans-serif`; s2 -= 4; } while (g.measureText(txt).width > maxB && s2 > 30); return s2 + 4; };
    if (t === 'zitat') {
      g.fillStyle = hell; const wort = titel.split(' '); let zeile = '', y2 = bild ? basisY : h * .38; const fs = 72; g.font = `700 ${fs}px "Space Grotesk", Inter, sans-serif`;
      for (const wd of wort) { if (g.measureText(zeile + wd).width > w * .8) { g.fillText(zeile.trim(), w / 2, y2); y2 += fs * 1.2; zeile = ''; } zeile += wd + ' '; } g.fillText(zeile.trim(), w / 2, y2);
      g.fillStyle = a; g.font = `600 40px Inter, sans-serif`; g.fillText('— ' + z3, w / 2, y2 + 90);
    } else {
      const fs1 = passend(z2 || titel, w * .86, t === 'outnow' || t === 'presave' ? 150 : 110);
      if (t === 'outnow' || t === 'presave') {
        g.fillStyle = a; g.font = `700 ${fs1}px "Space Grotesk", Inter, sans-serif`; g.fillText(z2, w / 2, basisY + fs1 * .8);
        g.fillStyle = hell; g.font = `700 ${passend(titel, w * .8, 72)}px "Space Grotesk", Inter, sans-serif`; g.fillText(titel, w / 2, basisY + fs1 * .8 + 95);
      } else {
        g.fillStyle = hell; g.font = `700 ${passend(titel, w * .86, 120)}px "Space Grotesk", Inter, sans-serif`; g.fillText(titel, w / 2, basisY + 80);
        g.fillStyle = a; g.font = `700 ${passend(z2, w * .8, 76)}px "Space Grotesk", Inter, sans-serif`; g.fillText(z2, w / 2, basisY + 180);
      }
      g.fillStyle = hell; g.globalAlpha = .85; g.font = `500 40px Inter, sans-serif`; g.fillText(z3, w / 2, h - (h > 1500 ? 300 : 120)); g.globalAlpha = 1;
    }
    g.fillStyle = a; g.font = `700 46px "Space Grotesk", Inter, sans-serif`; g.fillText(ME.kuenstler.toUpperCase(), w / 2, h > 1500 ? 170 : 90);
    g.fillRect(w / 2 - 40, (h > 1500 ? 195 : 112), 80, 6);
  };
  ['sgT', 'sgR', 'sgE'].forEach(id => $('#' + id).onchange = () => { texteVorbelegen(); story(); });
  ['sgF', 'sgB'].forEach(id => $('#' + id).onchange = () => { eigenes = id === 'sgB' ? null : eigenes; story(); });
  ['sgTi', 'sgZ2', 'sgZ3'].forEach(id => $('#' + id).oninput = story);
  $('#sgUp').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { eigenes = rd.result; story(); }; rd.readAsDataURL(f); };
  $('#sgDl').onclick = () => {
    try { const a = document.createElement('a'); a.download = `${ME.kuenstler}-${$('#sgT').value}-${$('#sgF').value}.png`.toLowerCase().replace(/\s+/g, '-'); a.href = c.toDataURL('image/png'); a.click(); }
    catch (e) { toast('Das Bild von Spotify darf der Browser nicht exportieren. Cover herunterladen und unter „Eigenes Bild“ wählen – dann klappt es.', true); }
  };
  texteVorbelegen(); story();
  if (storyRel) setTimeout(() => $('#storyPanel').scrollIntoView({ behavior: 'smooth' }), 200);
};

// =====================================================================
// Presse-Kit & Website
// =====================================================================
VIEWS.epk = async view => {
  const admin = ME.user.rolle === 'admin';
  const [{ settings: s }, media] = await Promise.all([api('settings_get'), api('media_list')]);
  const F = (k, l, o = {}) => `<label>${l}<${o.ta ? 'textarea rows="' + (o.rows || 3) + '"' : 'input' + (o.type ? ` type="${o.type}"` : '')} name="${k}" placeholder="${esc(o.ph || '')}" ${!admin ? 'disabled' : ''}${o.ta ? `>${esc(s[k] || '')}</textarea>` : ` value="${esc(s[k] || '')}">`}${o.help ? `<small>${o.help}</small>` : ''}</label>`;
  const seiten = [['Link-in-Bio', '/l/bio', 'Für Instagram- und TikTok-Profil'], ['Presse-Kit (EPK)', '/epk', 'Für Veranstalter, Labels, Presse'], ['Fan-Anmeldung', '/fans', 'Für QR-Codes am Merch-Stand'], ['Release-Seiten', '/l/<name>', 'Unter Smart Links – eine pro Song']];
  view.innerHTML = `
  <div class="head"><div><h1>Presse-Kit & Website</h1><p>Deine Online-Präsenz aus einem Guss: Bio-Seite, EPK, Release-Landingpages und Fan-Anmeldung – alles automatisch aktuell.</p></div>
    <div class="actions"><a class="btn" href="epk.php" target="_blank" rel="noopener">${icon('ext')} EPK ansehen</a><button class="btn" id="epkQr">${icon('qr')} QR</button></div></div>
  <div class="grid g-auto" style="margin-bottom:16px">${seiten.map(([n, p, d]) => `<div class="kpi"><div class="pl">${n}</div><div class="url" style="margin:6px 0">${esc(ME.base + p)}</div><div class="delta">${d}</div></div>`).join('')}</div>
  <div class="grid g2" style="align-items:start">
    <form class="panel form" id="epkForm"><div class="ph"><h2>Inhalte</h2><label class="check"><input type="checkbox" name="epk_aktiv" value="1" ${s.epk_aktiv ? 'checked' : ''} ${!admin ? 'disabled' : ''}> EPK öffentlich</label></div>
      <div class="row2">${F('booking_name', 'Booking-Kontakt (Name)', { ph: 'Fabian / Management' })}${F('booking_email', 'Booking-E-Mail', { type: 'email', ph: 'booking@ozeemusic.com' })}</div>
      ${F('epk_highlights', 'Highlights (eine Zeile pro Punkt)', { ta: true, rows: 4, ph: 'Releases auf Revealed Recordings, Interplay, Stardust\nSupport von …\nGespielt auf …' })}
      ${F('epk_video', 'Video (YouTube-Link)', { ph: 'https://youtu.be/…' })}
      <div class="row2">${F('link_instagram', 'Instagram', { ph: 'https://instagram.com/…' })}${F('link_tiktok', 'TikTok', { ph: 'https://tiktok.com/@…' })}</div>
      <div class="row2">${F('link_youtube', 'YouTube', { ph: 'https://youtube.com/@…' })}${F('link_soundcloud', 'SoundCloud')}</div>
      <div class="row2">${F('link_beatport', 'Beatport')}${F('link_website', 'Website', { ph: 'https://ozeemusic.com' })}</div>
      <p class="muted" style="font-size:12.5px">Bio und Genre kommen aus dem <a href="#/brand">Branding-Studio</a>, Zahlen aus „Zahlen“, Musik aus „Releases“, Auftritte aus „Auftritte“.</p>
      ${admin ? '<button class="btn primary">Speichern</button>' : ''}</form>
    <div class="panel"><div class="ph"><h2>Pressefotos & Logos</h2>${admin ? `<label class="btn sm primary">${icon('plus')} Hochladen<input type="file" id="mUp" accept="image/*,.pdf" multiple hidden></label>` : ''}</div>
      <div class="seg" id="mTyp" style="margin-bottom:12px"><button data-t="presse" class="on">Pressefoto</button><button data-t="logo">Logo</button><button data-t="cover">Artwork</button></div>
      <div class="mgrid">${media.rows.map(m => `<div class="mi">${/\.pdf$/.test(m.datei) ? '<div class="noimg">PDF</div>' : `<img src="img.php?id=${m.id}" alt="" loading="lazy">`}<div><b>${esc(m.titel || '')}</b><small>${esc(m.typ)} · ${Math.round((m.groesse || 0) / 1024)} KB</small></div>${admin ? `<button class="iconbtn" data-mdel="${m.id}">${icon('trash')}</button>` : ''}</div>`).join('') || '<div class="empty" style="grid-column:1/-1">Noch keine Bilder. Mindestens 3 Pressefotos (quer + hoch, hohe Auflösung) machen dein EPK komplett.</div>'}</div>
      <p class="muted" style="font-size:12px">Max. ${Math.round(media.max_upload / 1048576)} MB pro Datei.</p></div>
  </div>`;
  let typ = 'presse';
  $$('#mTyp button').forEach(b => b.onclick = () => { typ = b.dataset.t; $$('#mTyp button').forEach(x => x.classList.toggle('on', x === b)); });
  const up = $('#mUp'); if (up) up.onchange = async () => { for (const f of up.files) { if (f.size > media.max_upload) { toast(f.name + ' ist zu groß', true); continue; } const fd = new FormData(); fd.append('datei', f); fd.append('typ', typ); await api('media_upload', fd); } toast('Hochgeladen'); route(); };
  $$('[data-mdel]').forEach(b => b.onclick = async () => { if (!confirm('Bild löschen?')) return; await api('media_delete', { id: b.dataset.mdel }); route(); });
  $('#epkForm').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target).entries()); d.epk_aktiv = e.target.epk_aktiv.checked ? '1' : ''; await api('settings_save', d); toast('Gespeichert'); };
  $('#epkQr').onclick = () => qrModal(ME.base + '/epk', 'epk');
};

// =====================================================================
// Kontakte & Collab-Finder
// =====================================================================
const KONTAKT_TYPEN = { label: 'Label', kurator: 'Playlist-Kurator', presse: 'Blog / Presse', dj: 'DJ', artist: 'Artist / Kollab', fotograf: 'Fotograf:in', videograf: 'Videograf:in', designer: 'Designer:in', produzent: 'Produzent:in / Mixing', veranstalter: 'Veranstalter / Club', sonstige: 'Sonstige' };
VIEWS.kontakte = async view => {
  const { rows } = await api('contacts_list');
  let filter = '';
  view.innerHTML = `
  <div class="head"><div><h1>Kontakte & Collabs</h1><p>Labels, Kuratoren, DJs, Fotograf:innen – mit Erinnerung, wann du dich wieder melden wolltest.</p></div>
    <div class="actions"><button class="btn" id="finder">🔍 Collab-Finder</button><button class="btn primary" id="kNeu">${icon('plus')} Kontakt</button></div></div>
  <div id="finderBox"></div>
  <div class="chips" id="kFlt" style="margin-bottom:12px"><button class="chip-btn on" data-t="">Alle (${rows.length})</button>${Object.entries(KONTAKT_TYPEN).filter(([k]) => rows.some(r => r.typ === k)).map(([k, l]) => `<button class="chip-btn" data-t="${k}">${l} (${rows.filter(r => r.typ === k).length})</button>`).join('')}</div>
  <div class="grid" id="kListe" style="gap:10px"></div>`;
  const zeichnen = () => {
    const liste = rows.filter(r => !filter || r.typ === filter);
    $('#kListe').innerHTML = liste.map(k => { const fu = k.followup ? tageBis(k.followup) : null;
      return `<div class="panel kontakt"><div class="kav">${esc((k.name || '?')[0].toUpperCase())}</div><div style="min-width:0"><b>${esc(k.name)}</b> <span class="badge">${esc(KONTAKT_TYPEN[k.typ] || k.typ)}</span>${k.firma ? ` <span class="muted">· ${esc(k.firma)}</span>` : ''}
        <div class="muted" style="font-size:12.5px;margin-top:3px">${[k.email ? `<a href="mailto:${esc(k.email)}">${esc(k.email)}</a>` : '', k.instagram ? `<a href="https://instagram.com/${esc(k.instagram)}" target="_blank" rel="noopener">@${esc(k.instagram)}</a>` : '', k.link ? `<a href="${esc(k.link)}" target="_blank" rel="noopener">Link</a>` : '', k.letzter_kontakt ? 'zuletzt ' + datum(k.letzter_kontakt) : ''].filter(Boolean).join(' · ')}</div>
        ${k.notizen ? `<div class="muted" style="font-size:12.5px;margin-top:4px">${esc(k.notizen).slice(0, 160)}</div>` : ''}</div>
        <div class="actions">${fu != null ? `<span class="date-chip ${fu <= 0 ? 'over' : ''}">${fu <= 0 ? 'melden!' : 'melden ' + kurz(k.followup)}</span>` : ''}<button class="btn sm" data-touch="${k.id}">✓ Heute kontaktiert</button><button class="iconbtn" data-ke="${k.id}">${icon('edit')}</button></div></div>`; }).join('') || '<div class="empty">Noch keine Kontakte.</div>';
    $$('[data-touch]').forEach(b => b.onclick = () => formModal({ title: 'Wann wieder melden?', values: { tage: 14 }, fields: [{ k: 'tage', label: 'Erinnerung in Tagen (0 = keine)', type: 'number' }],
      onSave: async d => { await api('contact_touch', { id: b.dataset.touch, tage: d.tage }); route(); } }));
    $$('[data-ke]').forEach(b => b.onclick = () => kontaktForm(rows.find(r => String(r.id) === b.dataset.ke)));
  };
  $$('#kFlt [data-t]').forEach(b => b.onclick = () => { filter = b.dataset.t; $$('#kFlt [data-t]').forEach(x => x.classList.toggle('on', x === b)); zeichnen(); });
  $('#kNeu').onclick = () => kontaktForm();
  $('#finder').onclick = () => collabFinder($('#finderBox'));
  zeichnen();
};
function kontaktForm(k = {}) {
  formModal({ title: k.id ? k.name : 'Neuer Kontakt', values: { typ: 'artist', ...k }, wide: true,
    fields: [{ k: 'name', label: 'Name', req: true, half: true }, { k: 'typ', label: 'Typ', type: 'select', opts: KONTAKT_TYPEN, half: true },
      { k: 'firma', label: 'Firma / Label / Stadt', half: true }, { k: 'email', label: 'E-Mail', type: 'email', half: true },
      { k: 'instagram', label: 'Instagram (@…)', half: true }, { k: 'link', label: 'Link (Portfolio, Website)', type: 'url', half: true },
      { k: 'letzter_kontakt', label: 'Zuletzt kontaktiert', type: 'date', half: true }, { k: 'followup', label: 'Wieder melden am', type: 'date', half: true },
      { k: 'notizen', label: 'Notizen', type: 'textarea', rows: 3 }],
    onSave: async d => { await api('contact_save', { ...d, id: k.id }); route(); },
    onDelete: k.id ? async () => { await api('contact_delete', { id: k.id }); route(); } : null });
}
function collabFinder(box) {
  const stadt = (ME.dna && ME.dna.stadt) || 'Karlsruhe';
  box.innerHTML = `<div class="panel" style="margin-bottom:16px"><div class="ph"><h2>🔍 Collab-Finder</h2><button class="iconbtn" id="cfZu">${icon('x')}</button></div>
    <div class="row3"><label class="fld">Wen suchst du?<select id="cfR">${['Fotograf', 'Videograf', 'Designer', 'Produzent', 'Artist', 'Sänger:in / Topliner', 'Mixing-Engineer'].map(r => `<option>${r}</option>`).join('')}</select></label>
      <label class="fld">Wo?<input id="cfS" value="${esc(stadt)}"></label><label class="fld">Stil<input id="cfSt" placeholder="z. B. Neon, Festival, Cinematic" value="${esc((ME.dna?.vibe || '').split(',')[0] || '')}"></label></div>
    <div id="cfOut" style="margin-top:14px"></div></div>`;
  $('#cfZu').onclick = () => box.innerHTML = '';
  const go = () => {
    const r = $('#cfR').value, st = $('#cfS').value.trim(), stil = $('#cfSt').value.trim();
    const tag = { Fotograf: 'photographer', Videograf: 'videographer', Designer: 'coverart', Produzent: 'musicproducer', Artist: 'edmartist', 'Sänger:in / Topliner': 'topliner', 'Mixing-Engineer': 'mixingengineer' }[r];
    const ort = st.toLowerCase().replace(/[^a-zäöüß]/g, '');
    const links = [
      ['Instagram-Hashtag', `https://www.instagram.com/explore/tags/${ort}${tag}/`, `#${ort}${tag}`],
      ['Instagram allgemein', `https://www.instagram.com/explore/tags/${tag === 'coverart' ? 'coverartist' : tag}/`, `#${tag}`],
      ['TikTok-Suche', `https://www.tiktok.com/search?q=${encodeURIComponent(r + ' ' + st + ' ' + stil)}`, 'Videos & Profile'],
      ['Google', `https://www.google.com/search?q=${encodeURIComponent(r + ' ' + st + ' ' + stil + ' musik')}`, 'Portfolios & Websites'],
      ...(r === 'Designer' ? [['Behance', `https://www.behance.net/search/projects?search=${encodeURIComponent('album cover ' + stil)}`, 'Cover-Portfolios']] : []),
      ...(['Produzent', 'Mixing-Engineer', 'Sänger:in / Topliner'].includes(r) ? [['SoundBetter', `https://soundbetter.com/search?q=${encodeURIComponent(r === 'Sänger:in / Topliner' ? 'topliner edm' : 'edm ' + (r === 'Mixing-Engineer' ? 'mixing' : 'producer'))}`, 'Profis mit Bewertungen']] : []),
      ...(r === 'Artist' ? [['Spotify: „Fans also like“', ME.kanaele?.spotify ? 'https://open.spotify.com' : 'https://open.spotify.com', 'Ähnliche Artists auf deinem Profil']] : []),
    ];
    const msg = GEN.kollabNachricht(r.split(' ')[0]);
    $('#cfOut').innerHTML = `<div class="grid g2"><div><h3>Hier suchen</h3><div class="ziele-links">${links.map(([n, u, d]) => `<a href="${esc(u)}" target="_blank" rel="noopener" class="cl"><span>${icon('ext')}</span><div><b>${esc(n)}</b><small>${esc(d)}</small></div></a>`).join('')}</div>
      <p class="muted" style="font-size:12.5px">Gefunden? Als Kontakt speichern – mit Erinnerung, wann du nachfasst.</p><button class="btn sm" id="cfSave">${icon('plus')} Als Kontakt speichern</button></div>
      <div><h3>Erste Nachricht</h3><textarea id="cfMsg" rows="11">${esc(msg)}</textarea><div class="actions" style="margin-top:8px"><button class="btn sm" id="cfCp">${icon('copy')} Kopieren</button>${kiKnoepfe('kiCf', 'Persönlicher mit KI')}</div></div></div>`;
    $('#cfCp').onclick = () => copy($('#cfMsg').value);
    $('#cfSave').onclick = () => kontaktForm({ typ: { Fotograf: 'fotograf', Videograf: 'videograf', Designer: 'designer', Produzent: 'produzent', Artist: 'artist', 'Mixing-Engineer': 'produzent' }[r] || 'sonstige', firma: st });
    kiVerdrahten(box, 'kiCf', () => `Schreib eine kurze, sympathische erste Nachricht (Englisch, Instagram-DM, max. 80 Wörter) an eine:n ${r} aus ${st} für eine Zusammenarbeit${stil ? ' im Stil ' + stil : ''}. Konkret sagen, was ich mir vorstelle, und eine einfache Frage zum Schluss. Kein Geschleime.`, t => $('#cfMsg').value = t);
  };
  ['cfR', 'cfS', 'cfSt'].forEach(id => $('#' + id).onchange = go); go();
}

// =====================================================================
// Auftritte
// =====================================================================
VIEWS.events = async view => {
  const { rows } = await api('events_list');
  const kommend = rows.filter(e => e.datum >= heute()).reverse(), vorbei = rows.filter(e => e.datum < heute());
  const zeile = e => `<li><span class="date-chip ${e.datum === heute() ? 'today' : ''}">${kurz(e.datum)}</span><div class="grow"><div class="t">${esc(e.titel)}${+e.oeffentlich ? '' : ' <span class="badge">privat</span>'}</div><div class="s">${esc([e.ort, e.stadt, e.zeit].filter(Boolean).join(' · '))}</div></div>
    ${e.datum >= heute() ? `<a class="btn sm" href="#/brand?story=" data-evstory="${e.id}">Grafik</a><button class="btn sm" data-evnl="${e.id}">Newsletter</button><button class="btn sm" data-evpost="${e.id}">Post</button>` : `<button class="btn sm" data-evpost="${e.id}" data-nach="1">Recap-Post</button>`}<button class="iconbtn" data-eve="${e.id}">${icon('edit')}</button></li>`;
  view.innerHTML = `
  <div class="head"><div><h1>Auftritte</h1><p>Gigs & DJ-Sets – erscheinen automatisch auf der Bio-Seite und im Presse-Kit.</p></div><button class="btn primary" id="evNeu">${icon('plus')} Auftritt</button></div>
  <div class="grid g2" style="align-items:start"><div class="panel"><h2>Kommend</h2>${kommend.length ? `<ul class="list">${kommend.map(zeile).join('')}</ul>` : '<div class="empty">Nichts geplant.</div>'}</div>
  <div class="panel"><h2>Vergangen</h2>${vorbei.length ? `<ul class="list">${vorbei.slice(0, 20).map(zeile).join('')}</ul>` : '<div class="empty">–</div>'}</div></div>`;
  const form = (e = {}) => formModal({ title: e.id ? e.titel : 'Neuer Auftritt', values: { oeffentlich: 1, ...e },
    fields: [{ k: 'titel', label: 'Name (Event / Club / Festival)', req: true }, { k: 'datum', label: 'Datum', type: 'date', half: true, third: true }, { k: 'zeit', label: 'Uhrzeit', ph: '23:00', half: true, third: true }, { k: 'stadt', label: 'Stadt', half: true, third: true },
      { k: 'ort', label: 'Location' }, { k: 'ticket_url', label: 'Ticket-Link', type: 'url' }, { k: 'notiz', label: 'Notiz (intern)', type: 'textarea', rows: 2 }, { k: 'oeffentlich', label: 'Öffentlich zeigen (Bio-Seite & EPK)', type: 'check' }],
    onSave: async d => { await api('event_save', { ...d, id: e.id }); route(); }, onDelete: e.id ? async () => { await api('event_delete', { id: e.id }); route(); } : null });
  $('#evNeu').onclick = () => form();
  $$('[data-eve]').forEach(b => b.onclick = () => form(rows.find(e => String(e.id) === b.dataset.eve)));
  $$('[data-evstory]').forEach(a => a.onclick = ev => { ev.preventDefault(); location.hash = '#/brand'; setTimeout(() => { const s = $('#sgE'); if (s) { s.value = a.dataset.evstory; $('#sgT').value = 'event'; $('#sgT').dispatchEvent(new Event('change')); $('#storyPanel').scrollIntoView(); } }, 900); });
  $$('[data-evnl]').forEach(b => b.onclick = () => { const e = rows.find(x => String(x.id) === b.dataset.evnl); newsletterForm(GEN.newsletter('gig', { datum: datum(e.datum, true), ort: e.ort, stadt: e.stadt, link: e.ticket_url })); });
  $$('[data-evpost]').forEach(b => b.onclick = () => { const e = rows.find(x => String(x.id) === b.dataset.evpost); const nach = !!b.dataset.nach;
    postForm({ vorlage: 'crowd_moment', titel: (nach ? 'Recap: ' : 'Ankündigung: ') + e.titel, saeule: 'live', plattform: 'instagram', datum: nach ? heute() : addDays(e.datum, -3), status: 'idee',
      hook: nach ? `Last night at ${e.titel} 🤯` : `${e.stadt || 'See you'} – ${new Date(e.datum + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`, caption: nach ? `Thank you ${e.stadt || ''} ❤️ What a night at ${e.titel}.` : `Playing ${e.titel}${e.stadt ? ' in ' + e.stadt : ''} on ${datum(e.datum)} 🎧${e.ticket_url ? '\nTickets – link in bio' : ''}` }); });
};

// =====================================================================
// Einnahmen
// =====================================================================
const QUELLEN = { streaming: 'Streaming / Distributor', label: 'Label-Abrechnung', gage: 'Gagen / DJ-Sets', merch: 'Merch', tickets: 'Tickets', auftrag: 'Aufträge (Mixing, Ghost, Remix)', sync: 'Sync / Lizenzen', fans: 'Fan-Mitgliedschaften / Support', sonstiges: 'Sonstiges' };
const Q_FARBE = { streaming: '#1ed760', label: '#f3ef3d', gage: '#29e3ff', merch: '#ff8a3d', tickets: '#ff3d9a', auftrag: '#a78bfa', sync: '#3ee08f', fans: '#ffb547', sonstiges: '#8e8e86' };
VIEWS.einnahmen = async view => {
  const [{ rows }, { rows: rels }] = await Promise.all([api('revenue_list'), api('releases_list')]);
  const jahr = new Date().getFullYear().toString();
  const proQ = {}; rows.filter(r => r.datum.startsWith(jahr)).forEach(r => proQ[r.quelle] = (proQ[r.quelle] || 0) + +r.betrag);
  const summeJahr = Object.values(proQ).reduce((a, b) => a + b, 0);
  const monate = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i); return d.toISOString().slice(0, 7); });
  const proRel = {}; rows.filter(r => r.release_titel).forEach(r => proRel[r.release_titel] = (proRel[r.release_titel] || 0) + +r.betrag);
  view.innerHTML = `
  <div class="head"><div><h1>Einnahmen</h1><p>Alle Quellen an einem Ort. Abrechnungen von Distributor, Label & Co. einfach monatlich eintragen.</p></div><button class="btn primary" id="rvNeu">${icon('plus')} Einnahme</button></div>
  <div class="grid g-auto" style="margin-bottom:16px"><div class="kpi"><div class="pl">${jahr} gesamt</div><div class="val">${euro(summeJahr)}</div></div>
    ${Object.entries(proQ).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([q, n]) => `<div class="kpi" style="--c:${Q_FARBE[q]}"><div class="pl"><span class="dotp"></span>${esc(QUELLEN[q] || q)}</div><div class="val">${euro(n)}</div><div class="delta">${Math.round(n / summeJahr * 100)} %</div></div>`).join('')}</div>
  <div class="grid g3" style="align-items:start">
    <div class="panel span2"><h2>Letzte 12 Monate</h2><div style="height:260px"><canvas id="rvC"></canvas></div></div>
    <div class="panel"><h2>Pro Release</h2>${Object.keys(proRel).length ? Object.entries(proRel).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, n]) => `<div class="balken"><span>${esc(t)}</span><i style="width:${n / Math.max(...Object.values(proRel)) * 100}%"></i><b>${euro(n)}</b></div>`).join('') : '<p class="muted" style="font-size:13px">Beim Eintragen einen Release wählen, dann siehst du, welcher Song was einbringt.</p>'}</div>
  </div>
  <div class="panel" style="margin-top:16px"><h2>Einträge</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Datum</th><th>Quelle</th><th>Release</th><th>Notiz</th><th class="num">Betrag</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${datum(r.datum)}</td><td><span class="dotp" style="--c:${Q_FARBE[r.quelle]}"></span> ${esc(QUELLEN[r.quelle] || r.quelle)}</td><td>${esc(r.release_titel || '')}</td><td class="muted">${esc(r.notiz || '')}</td><td class="num">${euro(r.betrag)}</td><td><button class="iconbtn" data-rve="${r.id}">${icon('edit')}</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Noch keine Einträge.</td></tr>'}</tbody></table></div></div>`;
  const ds = Object.keys(QUELLEN).filter(q => rows.some(r => r.quelle === q)).map(q => ({ label: QUELLEN[q], data: monate.map(m => rows.filter(r => r.quelle === q && r.datum.startsWith(m)).reduce((a, r) => a + +r.betrag, 0)), backgroundColor: Q_FARBE[q], borderColor: Q_FARBE[q], stack: 's' }));
  if (ds.length && window.Chart) { const ch = new Chart($('#rvC'), { type: 'bar', data: { labels: monate.map(m => new Date(m + '-01T12:00:00').toLocaleDateString('de-DE', { month: 'short' })), datasets: ds }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { boxWidth: 10, usePointStyle: true } }, tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${euro(c.parsed.y)}` } } }, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, grid: { color: 'rgba(128,128,128,.12)' }, ticks: { callback: v => euro(v) } } } } }); charts.push(ch); }
  else $('#rvC').parentElement.innerHTML = '<div class="empty" style="height:100%;display:grid;place-items:center">Noch keine Daten.</div>';
  const form = (r = {}) => formModal({ title: r.id ? 'Einnahme bearbeiten' : 'Neue Einnahme', values: { datum: heute(), quelle: 'streaming', ...r },
    fields: [{ k: 'betrag', label: 'Betrag (€)', req: true, half: true, ph: '123,45' }, { k: 'datum', label: 'Datum', type: 'date', half: true }, { k: 'quelle', label: 'Quelle', type: 'select', opts: QUELLEN },
      { k: 'release_id', label: 'Release (optional)', type: 'select', opts: { '': '–', ...Object.fromEntries(rels.map(x => [x.id, x.titel])) } }, { k: 'notiz', label: 'Notiz', ph: 'z. B. DistroKid Abrechnung August' }],
    onSave: async d => { await api('revenue_save', { ...d, id: r.id }); route(); }, onDelete: r.id ? async () => { await api('revenue_delete', { id: r.id }); route(); } : null });
  $('#rvNeu').onclick = () => form();
  $$('[data-rve]').forEach(b => b.onclick = () => { const r = rows.find(x => String(x.id) === b.dataset.rve); form({ ...r, betrag: String(r.betrag).replace('.', ',') }); });
};

// =====================================================================
// Profil-Score
// =====================================================================
VIEWS.score = async view => {
  const s = await api('profil_score');
  const bereiche = {}; s.punkte.forEach(p => { (bereiche[p.bereich] ||= { p: 0, m: 0 }); bereiche[p.bereich].p += p.punkte; bereiche[p.bereich].m += p.max; });
  view.innerHTML = `
  <div class="head"><div><h1>Artist-Profil-Score</h1><p>Wie professionell wirkt dein Auftritt auf Labels, Veranstalter, Kuratoren und neue Fans? Die größten Hebel stehen oben.</p></div></div>
  <div class="grid g3" style="margin-bottom:16px"><div class="panel" style="display:flex;gap:20px;align-items:center">${scoreRing(s.score, 130)}<div><h2 style="margin:0">${s.score >= 80 ? 'Sehr stark' : s.score >= 60 ? 'Solide Basis' : s.score >= 40 ? 'Da geht was' : 'Am Anfang'}</h2><p class="muted" style="font-size:13px">${s.score >= 80 ? 'Wirkt professionell – jetzt geht es um Konstanz.' : 'Arbeite die Punkte oben in der Liste ab – jeder bringt sichtbar mehr.'}</p></div></div>
    <div class="panel span2"><div class="bereiche">${Object.entries(bereiche).map(([b, x]) => `<div class="balken"><span>${esc(b)}</span><i style="width:${x.p / x.m * 100}%"></i><b>${x.p}/${x.m}</b></div>`).join('')}</div></div></div>
  <div class="grid" style="gap:10px">${s.punkte.map(p => `<a class="panel scorezeile ${p.punkte >= p.max ? 'ok' : ''}" href="${p.link}"><div class="sz-p">${p.punkte >= p.max ? '✅' : `<b>+${p.max - p.punkte}</b><small>möglich</small>`}</div><div><b>${esc(p.titel)}</b> <span class="badge">${esc(p.bereich)}</span><p class="muted" style="font-size:13px;margin:4px 0 0">${esc(p.tipp)}</p></div><div class="progress" style="width:90px;margin:0"><i style="width:${p.punkte / p.max * 100}%"></i></div></a>`).join('')}</div>`;
};


