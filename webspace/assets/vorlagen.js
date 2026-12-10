/* Ozee HQ – Vorlagen-Bibliothek & eingebaute Generatoren (laufen ohne KI und ohne Kosten).
   Platzhalter: {titel} Release, {kuenstler}, {label}, {datum}, {tage} Tage bis Release, {thema} Thema, {genre} */
'use strict';

const SAEULEN = {
  producer: { name: 'Producer-Wissen', emoji: '🎛', farbe: '#29e3ff', ziel: 35, info: 'Zeigt Können, bringt Producer-Follower und Saves.' },
  release: { name: 'Release & Musik', emoji: '🚀', farbe: '#f3ef3d', ziel: 25, info: 'Teaser, Countdown, Out now – macht aus Views Streams.' },
  community: { name: 'Community', emoji: '💬', farbe: '#ff3d9a', ziel: 20, info: 'Fragen, Votes, Antworten – Kommentare sind das stärkste Signal.' },
  live: { name: 'DJ & Live', emoji: '🎧', farbe: '#3ee08f', ziel: 10, info: 'Crowd-Momente und Sets – Social Proof.' },
  persoenlich: { name: 'Persönlich', emoji: '🙋', farbe: '#ffb547', ziel: 10, info: 'Der Mensch hinter dem Sound – baut Bindung auf.' },
};

const VORLAGEN = [
  // ---------- Producer-Wissen ----------
  { id: 'vorher_nachher', name: 'Sound-Reveal Vorher/Nachher', saeule: 'producer', plattformen: ['tiktok', 'instagram', 'shorts'], aufwand: 2, wirkung: 5, dauer: '15–25 s',
    warum: 'Der Kontrast zwischen „roh“ und „fertig“ erzeugt einen Aha-Moment – hohe Watchtime und Rewatches.',
    hooks: ['This {thema} was so boring… until I did THIS', 'POV: you finally fix your {thema}', 'Before vs. after – which one would you release?', 'One trick turned this {thema} into a festival weapon'],
    shots: ['Hook-Text groß einblenden, 1–2 s Stille oder der langweilige Sound', 'Roh-Version 4–6 s (Bildschirm mit FL Studio sichtbar)', 'Kurzer Schnitt: die wichtigste Änderung zeigen (Plugin/Einstellung)', 'Fertige Version mit Drop, Text: „AFTER“', 'Ende: Frage einblenden „Which one?“'],
    caption: 'Before or after? 👀 Small change, huge difference on the {thema}.\n\nWould you use this in your next track?', cta: 'Comment „BEFORE“ or „AFTER“', tipps: 'Lautstärke beider Versionen angleichen, sonst gewinnt immer die lautere.' },
  { id: 'silent_build', name: 'Silent Build', saeule: 'producer', plattformen: ['tiktok', 'instagram', 'shorts'], aufwand: 2, wirkung: 4, dauer: '20–40 s',
    warum: 'Zuschauen, wie ein Drop Spur für Spur entsteht, ist hypnotisch – ohne Erklären, ohne Gesicht.',
    hooks: ['Building a {genre} drop from scratch 🔇→🔊', 'Watch this drop come together', 'No talking. Just a drop being born.', 'Rate this build 1–10'],
    shots: ['Leere Playlist / leeres Projekt (Bildschirmaufnahme)', 'Spur für Spur einblenden: Kick → Bass → Chords → Lead → FX', 'Jede Stufe 2–3 s anhören lassen', 'Ganzer Drop am Ende 5–8 s'],
    caption: 'From silence to drop. Which layer hit hardest?\n\n#{thema}', cta: 'Rate it 1–10 in the comments', tipps: 'Screen-Recording im Hochformat-Zoom (Playlist-Fenster füllt das Bild).' },
  { id: 'mistake_fail', name: 'Mistake/Fail', saeule: 'producer', plattformen: ['tiktok', 'instagram'], aufwand: 1, wirkung: 5, dauer: '10–20 s',
    warum: 'Fehler sind nahbar und lustig – Leute kommentieren, um zu helfen oder zu lachen.',
    hooks: ['My {thema} sounded like a vacuum cleaner 💀', 'The biggest mistake I made on my {thema}', '3 hours on this {thema}. It was wrong the whole time.', 'Don\'t do this with your {thema}'],
    shots: ['Der kaputte Sound in voller Pracht + Gesicht/Reaktion', 'Text: was falsch war (1 Satz)', 'Die Lösung in 1 Einstellung', 'Fertiger Sound'],
    caption: 'We\'ve all been there 😅 What\'s the worst mistake you made on a {thema}?', cta: 'Tell me your worst fail', tipps: 'Ehrlich bleiben – echte Fehler funktionieren besser als gestellte.' },
  { id: 'falsche_annahme', name: 'Falsche Annahme aufklären', saeule: 'producer', plattformen: ['tiktok', 'instagram', 'shorts'], aufwand: 2, wirkung: 4, dauer: '15–30 s',
    warum: 'Widerspruch triggert Kommentare („stimmt gar nicht!“) – der Algorithmus liebt Diskussion.',
    hooks: ['You DON\'T need expensive plugins for a {thema}', 'Stop doing this with your {thema}', 'Everyone says this about {thema}. They\'re wrong.', 'Unpopular opinion: {thema}'],
    shots: ['Aussage als Text einblenden (die verbreitete Annahme)', 'Gegenbeweis zeigen: Ergebnis mit Gratis-Mitteln / anderem Weg', 'Kurz erklären warum (1–2 Sätze Text)', 'Ergebnis anhören'],
    caption: 'Unpopular opinion? Let me know if you agree 👇', cta: 'Agree or disagree?', tipps: 'Konkret bleiben – eine Behauptung pro Video.' },
  { id: 'tipp_30s', name: '30-Sekunden-Tipp', saeule: 'producer', plattformen: ['tiktok', 'instagram', 'shorts'], aufwand: 2, wirkung: 4, dauer: '20–30 s',
    warum: 'Wird gespeichert und geteilt – Saves sind ein starkes Signal, gerade auf Instagram.',
    hooks: ['The {thema} trick nobody talks about', 'Make your {thema} 2x wider in 20 seconds', 'Save this for your next {genre} track', 'Quick {thema} tip that changed everything'],
    shots: ['Ergebnis zuerst (2 s), dann „here\'s how“', '3 Schritte zeigen, je 5 s, mit Text-Nummern', 'Vorher/Nachher-Vergleich', 'Text: „Save for later“'],
    caption: 'Save this for your next session 💾\n\n1) … 2) … 3) …', cta: 'Save it 💾', tipps: 'Zahlen im Bild (1, 2, 3) erhöhen die Watchtime.' },
  { id: 'flp_breakdown', name: 'FLP-Breakdown', saeule: 'producer', plattformen: ['shorts', 'tiktok', 'instagram'], aufwand: 3, wirkung: 4, dauer: '30–60 s',
    warum: 'Verbindet die bewährten Gratis-FLPs von YouTube mit Short-Form – treibt Downloads und E-Mails.',
    hooks: ['How I made the drop of "{titel}"', 'Free project file of "{titel}" 👇', 'Breaking down my track in 45 seconds', 'Steal my {thema} (project file free)'],
    shots: ['Drop anspielen (3 s)', 'Playlist-Ansicht, 3–4 wichtigste Elemente zeigen', 'Ein „Secret Sauce“-Detail hervorheben', 'Text: „Free FLP – link in bio“'],
    caption: 'Full project file is free – link in bio 🎁\nWhat should I break down next?', cta: 'Grab the FLP – link in bio', tipps: 'Download-Seite mit E-Mail-Feld verlinken – so werden Producer zu Fans.' },
  { id: 'ein_sound_drei', name: '1 Sound, 3 Wege', saeule: 'producer', plattformen: ['tiktok', 'instagram'], aufwand: 3, wirkung: 4, dauer: '20–35 s',
    warum: 'Vergleich + Abstimmung = Kommentare. Zeigt Vielseitigkeit.',
    hooks: ['Same {thema}, 3 different vibes – pick one', 'Which {thema} goes hardest? 1, 2 or 3?', '3 ways to make a {thema}'],
    shots: ['Grundsound (2 s)', 'Variante 1 mit Nummer', 'Variante 2 mit Nummer', 'Variante 3 mit Nummer', 'Text: „1, 2 or 3?“'],
    caption: '1, 2 or 3? 👀', cta: 'Vote in the comments', tipps: 'Gleiche Länge und Lautstärke für jede Variante.' },
  { id: 'challenge', name: 'Producer-Challenge', saeule: 'producer', plattformen: ['tiktok', 'shorts'], aufwand: 3, wirkung: 4, dauer: '30–60 s',
    warum: 'Einschränkungen machen neugierig („geht das überhaupt?“) und laden zum Mitmachen ein.',
    hooks: ['Making a {genre} drop using only {thema}', 'Can I make a festival drop in 10 minutes?', 'Turning a random sound into a drop'],
    shots: ['Regel der Challenge als Text', 'Zeitraffer der Arbeit', 'Zwischenstand mit „Hmm…“-Reaktion', 'Ergebnis'],
    caption: 'Challenge accepted 😤 Should I do part 2?', cta: 'Give me the next challenge', tipps: 'Teil 2 aus einem Kommentar machen (Antwort-Video).' },

  // ---------- Release & Musik ----------
  { id: 'drop_teaser', name: 'Drop-Teaser', saeule: 'release', plattformen: ['tiktok', 'instagram', 'shorts'], aufwand: 1, wirkung: 4, dauer: '8–15 s', release: true,
    warum: 'Kurz, laut, wiederholbar – Loops sorgen für Rewatches.',
    hooks: ['This drop drops in {tage} days', 'Wait for it… 🔊', 'I can\'t stop playing this', 'POV: {titel} hits the festival'],
    shots: ['Build-up 3–4 s (Visual: Crowd, Lichter oder DAW)', 'Drop 5–8 s', 'Schnitt genau auf den Beat', 'Text: „{titel} – {datum}“'],
    caption: '{titel} 🔊 out {datum}. Pre-save link in bio.', cta: 'Pre-save – link in bio', tipps: 'Ende so schneiden, dass der Loop nahtlos wieder anfängt.' },
  { id: 'soll_ich_droppen', name: '„Soll ich das droppen?“', saeule: 'release', plattformen: ['tiktok', 'instagram'], aufwand: 1, wirkung: 5, dauer: '10–20 s', release: true,
    warum: 'Direkte Frage an die Community – Kommentare + Gefühl der Mitbestimmung.',
    hooks: ['Should I release this? 👀', 'Unreleased. Should I drop it?', 'My label wants this out. Do you?', 'Be honest: release or delete?'],
    shots: ['Ehrliche Selfie-Perspektive im Studio', 'Track läuft, du nickst mit', 'Text-Frage groß im Bild', 'Abbrechen kurz vor dem Höhepunkt'],
    caption: 'Release or delete? Be honest 👇', cta: 'Comment „DROP IT“', tipps: 'Kommentare später als Antwort-Video nutzen („You said drop it – out {datum}“).' },
  { id: 'cover_reveal', name: 'Cover-Reveal & Ankündigung', saeule: 'release', plattformen: ['instagram', 'tiktok'], aufwand: 1, wirkung: 3, dauer: 'Karussell / 8 s', release: true,
    warum: 'Offizieller Startschuss – gibt allen Teasern einen Bezugspunkt.',
    hooks: ['New music. {datum}.', '{titel} – coming {datum}', 'It\'s official.'],
    shots: ['Cover langsam aufdecken / reinzoomen', 'Titel + Datum + Label einblenden', '2–3 s Musik-Snippet darunter'],
    caption: '"{titel}" out {datum} on {label} 🔊\nPre-save now – link in bio.', cta: 'Pre-save – link in bio', tipps: 'Auf Instagram als Karussell: Cover, Snippet, Credits.' },
  { id: 'behind_track', name: 'Behind the Track', saeule: 'release', plattformen: ['instagram', 'tiktok', 'shorts'], aufwand: 2, wirkung: 3, dauer: '20–40 s', release: true,
    warum: 'Die Geschichte hinter dem Song macht ihn persönlich – Leute hören anders zu.',
    hooks: ['The story behind "{titel}"', 'I almost didn\'t finish this track', 'This started as a 4-bar loop at 2am'],
    shots: ['Erster Entwurf / alte Version (Screenshot oder Audio)', 'Text: wie es weiterging (1–2 Sätze)', 'Moment, als es „klick“ gemacht hat', 'Finale Version'],
    caption: '"{titel}" started as … and became this. Out {datum}.', cta: 'Pre-save – link in bio', tipps: 'Datei-Datum der ersten Version zeigen – macht es glaubwürdig.' },
  { id: 'ab_vote', name: 'A/B-Drop-Vote', saeule: 'release', plattformen: ['tiktok', 'instagram'], aufwand: 2, wirkung: 5, dauer: '15–25 s', release: true,
    warum: 'Abstimmung = Kommentare + Rewatches, weil Leute beide Versionen nochmal hören.',
    hooks: ['Drop A or Drop B? I can\'t decide', 'Help me choose the final drop for "{titel}"', 'Only one makes the release. Which one?'],
    shots: ['Text: „DROP A“ + 5 s', 'Text: „DROP B“ + 5 s', 'Frage am Ende'],
    caption: 'A or B? The winner goes on the record 👇', cta: 'Comment A or B', tipps: 'Später zeigen, welche gewonnen hat – zweiter Post gratis.' },
  { id: 'countdown_story', name: 'Countdown-Story', saeule: 'release', plattformen: ['instagram'], aufwand: 1, wirkung: 2, dauer: 'Story', release: true, story: true,
    warum: 'Countdown-Sticker erinnern Follower automatisch am Release-Tag.',
    hooks: ['{tage} days', 'Almost there…', 'Tomorrow.'],
    shots: ['Cover oder Visual als Hintergrund', 'Countdown-Sticker auf das Release-Datum', 'Link-Sticker zum Pre-Save'],
    caption: '', cta: 'Countdown-Sticker antippen', tipps: 'Story-Generator unter „Branding“ macht das Bild in 10 Sekunden.' },
  { id: 'release_post', name: 'Release-Tag', saeule: 'release', plattformen: ['alle'], aufwand: 1, wirkung: 4, dauer: '10–20 s', release: true,
    warum: 'Der wichtigste Tag – überall gleichzeitig, mit klarem Link.',
    hooks: ['"{titel}" is OUT NOW 🔊', 'It\'s finally here.', 'Go play it loud.'],
    shots: ['Stärkste Stelle des Tracks', 'Cover + „OUT NOW“', 'Link-Hinweis'],
    caption: '"{titel}" is out now on {label} 🚀\nStream it – link in bio. Thank you for the support ❤️', cta: 'Stream – link in bio', tipps: 'Story mit Link-Sticker + in jeder Story den Song als Musik-Sticker.' },
  { id: 'duett_aufruf', name: 'Duett-/Remix-Aufruf', saeule: 'release', plattformen: ['tiktok'], aufwand: 1, wirkung: 4, dauer: '10–15 s', release: true,
    warum: 'User-Content mit deinem Sound verbreitet den Track weiter.',
    hooks: ['Duet this with your best dance move', 'Use this sound and tag me – I\'ll repost the best', 'Show me how you\'d react to this drop'],
    shots: ['Kurze Aufforderung als Text', 'Drop-Stelle 8 s', 'Platz für Duett lassen (linke Bildhälfte)'],
    caption: 'Use this sound & tag me – best ones get reposted 🔁', cta: 'Duet it', tipps: 'Wirklich reposten – sonst macht beim nächsten Mal keiner mit.' },
  { id: 'mood_clip', name: 'Stimmungs-Clip mit Text', saeule: 'release', plattformen: ['tiktok', 'instagram'], aufwand: 1, wirkung: 3, dauer: '7–12 s', release: true,
    warum: 'Relatable Text + emotionale Stelle = Shares („das bin ich“).',
    hooks: ['When the drop hits at 2am on the way home', 'POV: last song of the festival', 'This one is for the sunset sets'],
    shots: ['Atmosphärisches Video (Festival, Autofahrt, Sonnenuntergang)', 'Text oben, Musik: emotionale Stelle', 'Kein Logo, kein Call-to-Action'],
    caption: 'Tag someone you\'d play this with 🌅', cta: 'Tag a friend', tipps: 'Eigene Clips oder lizenzfreie Stock-Videos nutzen.' },

  // ---------- Community ----------
  { id: 'kommentar_antwort', name: 'Antwort auf Kommentar', saeule: 'community', plattformen: ['tiktok', 'instagram'], aufwand: 2, wirkung: 4, dauer: '15–30 s',
    warum: 'Antwort-Videos zeigen den Kommentar groß – der Algorithmus spielt sie Leuten aus, die das Original kannten.',
    hooks: ['You asked how I made this {thema}', 'Replying to the most asked question', 'Someone said this was impossible…'],
    shots: ['Kommentar-Sticker einblenden', 'Direkt antworten / zeigen', 'Ergebnis'],
    caption: 'Keep the questions coming 👇', cta: 'Ask me anything', tipps: 'Lieber die Frage, die 10 Leute stellen, als die cleverste.' },
  { id: 'qa', name: 'Q&A / Frag mich', saeule: 'community', plattformen: ['instagram'], aufwand: 1, wirkung: 3, dauer: 'Story', story: true,
    warum: 'Fragen-Sticker liefern Material für 5+ weitere Posts.',
    hooks: ['Ask me anything about production', 'What should my next track sound like?', 'Producers: what are you stuck on?'],
    shots: ['Fragen-Sticker in die Story', 'Am nächsten Tag Antworten als Story-Serie'],
    caption: '', cta: 'Frag mich was', tipps: 'Die besten Fragen werden zu „Antwort auf Kommentar“-Videos.' },
  { id: 'fan_remix', name: 'Remix-Wettbewerb / Stems', saeule: 'community', plattformen: ['instagram', 'tiktok', 'shorts'], aufwand: 3, wirkung: 4, dauer: '15 s + Download',
    warum: 'Producer machen aus deinem Song ihren Content – und verlinken dich.',
    hooks: ['Remix my track – I\'ll feature the best one', 'Free stems of "{titel}" 🎁', 'Producers, I need your help'],
    shots: ['Track anspielen', 'Stems im Projekt zeigen', 'Text: „Stems free – link in bio“, Deadline'],
    caption: 'Stems are free (link in bio). Tag me with your remix by … – best one gets featured 🔥', cta: 'Download stems – link in bio', tipps: 'Download mit E-Mail-Feld = jeder Teilnehmer landet auf der Fan-Liste.' },
  { id: 'kollab_teaser', name: 'Kollab-Teaser', saeule: 'community', plattformen: ['tiktok', 'instagram'], aufwand: 2, wirkung: 4, dauer: '10–20 s',
    warum: 'Doppelte Reichweite: Collab-Post erscheint bei beiden Profilen.',
    hooks: ['When two producers finally link up', 'Made this with @… – thoughts?', 'Collab drop incoming'],
    shots: ['Split-Screen oder Video-Call-Aufnahme', 'Gemeinsamer Drop', 'Beide Namen einblenden'],
    caption: 'Something with @… is coming 👀', cta: 'Follow both of us', tipps: 'Instagram „Collab“-Funktion nutzen, damit der Post auf beiden Profilen erscheint.' },

  // ---------- DJ & Live ----------
  { id: 'crowd_moment', name: 'Crowd-Moment', saeule: 'live', plattformen: ['tiktok', 'instagram', 'shorts'], aufwand: 1, wirkung: 5, dauer: '8–15 s',
    warum: 'Echte Reaktion = Social Proof. Zeigt: Diese Musik funktioniert live.',
    hooks: ['The moment the drop hit 🤯', 'Played my own track and this happened', 'POV: you\'re the DJ'],
    shots: ['Aus DJ-Perspektive auf die Crowd', 'Build-up kurz', 'Drop + Reaktion', 'Text: Trackname'],
    caption: 'This is why I make music ❤️ Track: {titel}', cta: 'Which track should I play next?', tipps: 'Handy an den Mixer-Rand klemmen und einfach laufen lassen.' },
  { id: 'transition', name: 'Transition-Trick', saeule: 'live', plattformen: ['tiktok', 'instagram', 'shorts'], aufwand: 2, wirkung: 4, dauer: '10–20 s',
    warum: 'DJ-Community liebt saubere Übergänge – wird geteilt und gespeichert.',
    hooks: ['Smoothest transition I\'ve ever done?', 'This mashup shouldn\'t work. But it does.', 'Mixing {titel} into a classic'],
    shots: ['Controller (DDJ-400) von oben', 'Track A läuft', 'Übergang mit Text, was du tust', 'Track B Drop'],
    caption: 'Would you play this transition? 🎧', cta: 'Rate the transition', tipps: 'Tonspur direkt vom Mixer aufnehmen, nicht übers Handy-Mikro.' },
  { id: 'track_in_the_wild', name: 'Track „in the wild“ (DJ-Support)', saeule: 'live', plattformen: ['instagram', 'tiktok'], aufwand: 1, wirkung: 4, dauer: '10 s',
    warum: 'Wenn ein großer DJ deinen Track spielt, ist das der beste Beweis.',
    hooks: ['Hearing my track in a big DJ set 🤯', '{titel} supported by …', 'Never thought I\'d see this'],
    shots: ['Ausschnitt / Screenshot des Sets (Quelle nennen)', 'Deine Reaktion', 'Text: wer, wo'],
    caption: 'Huge thanks to … for playing {titel} 🙏', cta: 'Stream it – link in bio', tipps: 'Unter Releases → DJ-Supports sammeln, dann hast du immer Material.' },

  // ---------- Persönlich ----------
  { id: 'day_in_life', name: 'Studio-Tag / Day in the Life', saeule: 'persoenlich', plattformen: ['tiktok', 'instagram'], aufwand: 2, wirkung: 3, dauer: '20–40 s',
    warum: 'Zeigt den Menschen hinter dem Sound – baut Bindung auf.',
    hooks: ['A day of making {genre} as a student', 'Uni in the morning, festival drops at night', 'How I make music with only … hours a week'],
    shots: ['Kurze Clips: Kaffee, Weg, Studio, Laptop', 'Text-Untertitel zu jedem Clip', 'Ende: der Drop, an dem du arbeitest'],
    caption: 'Balancing everything one drop at a time ⚡', cta: 'Follow for the journey', tipps: 'Echter Alltag schlägt Hochglanz.' },
  { id: 'setup_tour', name: 'Setup-Tour', saeule: 'persoenlich', plattformen: ['tiktok', 'instagram', 'shorts'], aufwand: 1, wirkung: 3, dauer: '15–25 s',
    warum: 'Fragt jeder Producer irgendwann – wird gespeichert.',
    hooks: ['Everything I use to make {genre}', 'My full setup (it\'s smaller than you think)', 'Budget setup that got me signed to {label}'],
    shots: ['Schwenk über den Schreibtisch', 'Jedes Gerät/Plugin kurz mit Text', 'Ende: Ergebnis-Sound'],
    caption: 'You don\'t need much. What\'s in your setup? 👇', cta: 'Show me your setup', tipps: 'Plugins im Bild nennen – Leute fragen sonst in den Kommentaren (auch gut!).' },
  { id: 'anfang', name: 'Wie alles anfing', saeule: 'persoenlich', plattformen: ['instagram', 'tiktok'], aufwand: 1, wirkung: 3, dauer: '15–30 s',
    warum: 'Origin-Story macht dich greifbar – und motiviert andere Producer.',
    hooks: ['My first track vs. my latest release', 'I started producing in 2018. Here\'s the difference.', 'From bedroom to {label}'],
    shots: ['Erster Track (ja, der peinliche)', 'Aktueller Release', 'Text: Jahre dazwischen'],
    caption: 'Never stop. My first track vs. now 👇', cta: 'Show me your first track', tipps: 'Der Kontrast ist der Witz – nicht zu viel erklären.' },
];
const VORLAGE = Object.fromEntries(VORLAGEN.map(v => [v.id, v]));

// Themen für Platzhalter {thema} und den Ideen-Würfel
const THEMEN = ['kick', 'bassline', 'supersaw lead', 'pluck', 'vocal chop', 'drop', 'breakdown', 'riser', 'sidechain', 'reverb', 'chord progression', 'arp', 'master', 'snare roll', 'pad', 'stereo width', 'hi-hats', 'mid bass', 'piano intro', 'festival lead', 'impact FX', 'vocal melody'];
const TWISTS = ['in 60 Sekunden', 'nur mit Stock-Plugins von FL Studio', 'aus einem Alltagsgeräusch', 'ohne Kick', 'nach einem Kommentar-Wunsch', 'mit nur einem Synth', 'als Techno-Version', 'als Speedrun', 'mit einem 1-Euro-Sample', 'blind (Bildschirm aus)', 'mit dem Preset, das alle hassen', 'im Stil eines Referenz-Artists'];

const HASHTAGS = {
  kern: ['#progressivehouse', '#edm', '#festivalmusic', '#housemusic', '#dancemusic', '#electronicmusic'],
  producer: ['#flstudio', '#musicproducer', '#producertok', '#producerlife', '#sounddesign', '#edmproducer', '#beatmaker', '#mixingandmastering'],
  release: ['#newmusic', '#outnow', '#newrelease', '#presave', '#spotify', '#unreleased'],
  live: ['#djlife', '#djset', '#festival', '#rave', '#djmix', '#pioneerdj'],
  community: ['#musicproducers', '#producercommunity', '#edmfamily', '#musiclovers'],
  persoenlich: ['#studiolife', '#dayinthelife', '#musicjourney', '#bedroomproducer'],
};

// ---------- Platzhalter ----------
function fuellen(text, ctx = {}) {
  const k = ctx.kuenstler || (window.ME && ME.kuenstler) || 'Ozee';
  return String(text || '').replace(/\{(\w+)\}/g, (m, key) => {
    const v = { kuenstler: k, titel: ctx.titel, label: ctx.label || 'my label', datum: ctx.datum ? new Date(ctx.datum + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'soon',
      tage: ctx.tage ?? 'X', thema: ctx.thema || 'drop', genre: ctx.genre || 'progressive house' }[key];
    return v == null || v === '' ? (key === 'titel' ? 'my new track' : m) : v;
  });
}
const zufall = arr => arr[Math.floor(Math.random() * arr.length)];
const mischen = arr => arr.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

// ---------- Generatoren ----------
const GEN = {
  hashtags(saeule = 'producer', plattform = 'tiktok') {
    const n = plattform === 'instagram' ? 12 : 5;
    const pool = [...mischen(HASHTAGS.kern).slice(0, plattform === 'instagram' ? 4 : 2), ...mischen(HASHTAGS[saeule] || HASHTAGS.producer).slice(0, plattform === 'instagram' ? 6 : 2), ...mischen(HASHTAGS.community).slice(0, 2)];
    return [...new Set(pool)].slice(0, n).join(' ');
  },
  caption(vorlage, ctx = {}, plattform = 'tiktok') {
    const v = typeof vorlage === 'string' ? VORLAGE[vorlage] : vorlage;
    const hook = fuellen(zufall(v.hooks), ctx);
    const body = fuellen(v.caption || '', ctx);
    const cta = v.cta && !/link in bio/i.test(body) ? '👉 ' + fuellen(v.cta, ctx) : '';
    const teile = plattform === 'instagram' ? [hook, body, cta, '.\n.\n' + GEN.hashtags(v.saeule, 'instagram')] : [body || hook, GEN.hashtags(v.saeule, 'tiktok')];
    return teile.filter(Boolean).join('\n\n').trim();
  },
  skript(vorlage, ctx = {}) {
    const v = typeof vorlage === 'string' ? VORLAGE[vorlage] : vorlage;
    const hook = fuellen(ctx.hook || v.hooks[0], ctx);
    const sek = parseInt(v.dauer) || 15;
    const teil = Math.max(2, Math.round(sek / Math.max(1, v.shots.length)));
    let t = 0;
    const szenen = v.shots.map((s, i) => { const von = i === 0 ? 0 : t; t = i === 0 ? 2 : t + teil; return `${von}–${t} s  ${fuellen(s, ctx)}`; });
    return `🎬 ${v.name}${ctx.titel ? ' – ' + ctx.titel : ''}\n\nHOOK (Text im Bild, 0–2 s):\n„${hook}“\n\nABLAUF:\n${szenen.join('\n')}\n\nCALL TO ACTION:\n${fuellen(v.cta || '', ctx)}\n\nCAPTION:\n${GEN.caption(v, ctx, 'tiktok')}\n\nTIPP: ${v.tipps || ''}`;
  },
  idee(ctx = {}) {
    const v = zufall(VORLAGEN.filter(x => !x.release || ctx.titel));
    const thema = zufall(THEMEN), twist = zufall(TWISTS);
    return { vorlage: v, thema, twist, titel: `${v.name}: ${thema} ${twist}`, text: `${fuellen(zufall(v.hooks), { ...ctx, thema })}\n→ ${thema} ${twist}. ${v.warum}` };
  },
  bio(dna, lang = false) {
    const k = dna.kuenstler || 'Ozee';
    const genre = dna.genre || 'progressive house';
    const vibe = dna.vibe ? `${dna.vibe}` : 'euphoric, melodic festival energy';
    if (!lang) return `${k} – ${genre} producer${dna.stadt ? ' from ' + dna.stadt : ''}. ${dna.usp || `Big melodies, festival drops`}${dna.labels ? ' · Released on ' + dna.labels : ''}.`;
    return `${k} is a ${genre} producer${dna.stadt ? ' based in ' + dna.stadt : ''}, known for ${vibe}.${dna.seit ? ` Producing since ${dna.seit},` : ''} ${k} has released music${dna.labels ? ' on ' + dna.labels : ''}${dna.referenzen ? ', drawing inspiration from artists like ' + dna.referenzen : ''}.\n\n${dna.usp ? dna.usp + '. ' : ''}Beyond the releases, ${k} shares the process openly – free FL Studio project files, sound design breakdowns and behind-the-scenes content have built a loyal community of producers and fans${dna.zielgruppe ? ' (' + dna.zielgruppe + ')' : ''}.\n\nWith a focus on ${dna.themen || 'emotional build-ups and powerful drops'}, ${k} is working towards the main stages – one track at a time.`;
  },
  coverIdeen(dna, titel = '') {
    const motive = ['eine einzelne Silhouette vor einer gigantischen Lichtwand', 'Bergkamm im Morgengrauen mit Laser-Strahlen', 'Ozean-Horizont mit leuchtendem Kreis', 'leere Festival-Bühne im Nebel', 'abstrakte Lichtschweife wie Langzeitbelichtung', 'Stadt-Skyline gespiegelt im Wasser', 'Wolkendecke von oben bei Sonnenaufgang', 'geometrische Form (Ring/Prisma) schwebend im Raum', 'Hände in die Luft vor Gegenlicht', 'Wüste bei Nacht mit Polarlicht'];
    const stile = ['cineastisch, filmisches Korn', 'minimalistisch, viel Negativraum', 'surreal, traumartig', 'Hochkontrast, fast monochrom', 'Neon-Glow, Synthwave-Anklänge', 'weiche Pastell-Verläufe'];
    const farben = (dna.farben && dna.farben.length) ? dna.farben.join(', ') : 'Schwarz, Gelb #f3ef3d, Weiß';
    return mischen(motive).slice(0, 4).map((m, i) => {
      const stil = stile[(i + titel.length) % stile.length];
      return { titel: m.charAt(0).toUpperCase() + m.slice(1), beschreibung: `${m}, ${stil}. Farben: ${farben}. Platz oben/unten für „${dna.kuenstler || 'Ozee'}“ und „${titel || 'Titel'}“.`,
        prompt: `Album cover art, square 1:1, ${m}, ${stil}, color palette ${farben}, ${dna.vibe || 'euphoric melodic progressive house'} mood, no text, high detail, professional music artwork --ar 1:1` };
    });
  },
  kollabNachricht(rolle, name = '') {
    const k = (window.ME && ME.kuenstler) || 'Ozee';
    return `Hi${name ? ' ' + name : ''}! 👋\n\nI'm ${k}, a progressive house producer (releases on Revealed, Interplay & Stardust). I came across your ${rolle === 'Artist' ? 'music' : 'work'} and really like your style – especially …\n\nI'm working on ${rolle === 'Fotograf' ? 'new press photos' : rolle === 'Designer' ? 'artwork for my next release' : rolle === 'Videograf' ? 'visuals for an upcoming release' : 'a new track'} and thought it could be a great fit to work together. Would you be open to a quick chat?\n\nCheers,\n${k}`;
  },
  newsletter(typ, ctx = {}) {
    const k = (window.ME && ME.kuenstler) || 'Ozee';
    const t = {
      release: [`🔊 „${ctx.titel || 'Neuer Track'}“ ist da`, `Hi {vorname},\n\nes ist so weit: „${ctx.titel || 'mein neuer Track'}“ ist ab heute überall draußen${ctx.label ? ' (' + ctx.label + ')' : ''}.\n\n👉 Jetzt anhören: ${ctx.link || '[Link]'}\n\nWenn er dir gefällt, hilft mir nichts so sehr wie ein Speichern auf Spotify oder ein Share an eine Person, die ihn auch feiern würde.\n\nDanke, dass du dabei bist ❤️\n${k}\n\nPS: Teil gern deinen persönlichen Link – für jede Anmeldung darüber gibt's was zurück: {teilen_link}`],
      presave: [`In ${ctx.tage || 'ein paar'} Tagen: „${ctx.titel || 'neue Musik'}“`, `Hi {vorname},\n\nbevor es alle hören, sollst du es wissen: Am ${ctx.datum || '[Datum]'} kommt „${ctx.titel || 'mein neuer Track'}“.\n\n👉 Jetzt vormerken (Pre-Save): ${ctx.link || '[Link]'}\nDann landet er am Release-Tag automatisch in deiner Bibliothek.\n\nBis bald,\n${k}`],
      flp: ['🎁 Gratis-Projektdatei für dich', `Hi {vorname},\n\nfür alle Producer auf der Liste: Die komplette FL-Studio-Projektdatei von „${ctx.titel || 'meinem letzten Track'}“ gibt es ab jetzt gratis.\n\n👉 Download: ${ctx.link || '[Link]'}\n\nZeig mir gern, was du daraus machst – markier mich einfach!\n\n${k}`],
      gig: ['🎧 Live: wir sehen uns?', `Hi {vorname},\n\nich spiele am ${ctx.datum || '[Datum]'} ${ctx.ort ? 'im ' + ctx.ort : ''}${ctx.stadt ? ' in ' + ctx.stadt : ''}. Wäre mega, dich da zu sehen!\n\n👉 Tickets & Infos: ${ctx.link || '[Link]'}\n\n${k}`],
      update: ['Was gerade im Studio passiert', `Hi {vorname},\n\nkurzes Update aus dem Studio:\n\n• Gerade arbeite ich an …\n• Neu draußen: …\n• Als Nächstes: …\n\nWas willst du als Nächstes hören? Antworte einfach auf diese Mail – ich lese alles.\n\n${k}`],
    };
    const [betreff, text] = t[typ] || t.update;
    return { betreff, text };
  },
};

// ---------- Release-Kampagnen ----------
// typ: post | story | aufgabe · tag relativ zum Release
const KAMPAGNE_30 = [
  [-21, 'aufgabe', 'Spotify-Editorial-Pitch in Spotify for Artists einreichen'],
  [-18, 'post', 'silent_build', 'tiktok', 'Studio-Snippet: „working on something“'],
  [-16, 'aufgabe', 'Smart Link + Pre-Save anlegen, Link in Bio setzen'],
  [-14, 'post', 'cover_reveal', 'instagram', 'Ankündigung & Cover-Reveal'],
  [-14, 'story', 'countdown_story', 'instagram', 'Story: Pre-Save-Link + Countdown-Sticker'],
  [-12, 'post', 'drop_teaser', 'tiktok', 'Drop-Teaser #1'],
  [-10, 'post', 'vorher_nachher', 'tiktok', 'Vorher/Nachher vom Lead'],
  [-10, 'aufgabe', 'Newsletter „Pre-Save“ an die Fan-Liste'],
  [-8, 'post', 'soll_ich_droppen', 'tiktok', '„Soll ich das droppen?“'],
  [-7, 'post', 'behind_track', 'instagram', 'Behind the Track'],
  [-5, 'post', 'ab_vote', 'tiktok', 'A/B-Drop-Vote'],
  [-4, 'aufgabe', 'Playlist-Liste fertig machen (Playlist-Finder) und Pitch-Texte vorbereiten'],
  [-3, 'post', 'drop_teaser', 'shorts', 'Drop-Teaser #2 (YouTube Shorts)'],
  [-1, 'story', 'countdown_story', 'instagram', 'Story: „Morgen!“'],
  [0, 'post', 'release_post', 'alle', 'Release-Tag – überall posten'],
  [0, 'story', 'countdown_story', 'instagram', 'Story: Out now + Link-Sticker'],
  [0, 'aufgabe', 'Newsletter „Out now“ senden + Pitches an Kuratoren rausschicken'],
  [1, 'post', 'duett_aufruf', 'tiktok', 'Duett-/Sound-Aufruf'],
  [2, 'post', 'transition', 'tiktok', 'Track im DJ-Set / Transition'],
  [3, 'post', 'mood_clip', 'instagram', 'Stimmungs-Clip mit dem Track'],
  [5, 'post', 'flp_breakdown', 'shorts', 'Wie der Drop entstanden ist'],
  [6, 'aufgabe', 'Follow-ups an Kuratoren, DJ-Supports sammeln'],
  [7, 'post', 'kommentar_antwort', 'tiktok', 'Antwort auf die häufigste Frage'],
  [8, 'aufgabe', 'FLP/Stems als Download hochladen (exklusiv für Fans?)'],
  [9, 'post', 'fan_remix', 'instagram', 'Stems/Remix-Aufruf'],
  [12, 'aufgabe', 'Kampagne auswerten: Was lief am besten? Zahlen eintragen'],
];
const KAMPAGNE_14 = KAMPAGNE_30.filter(x => x[0] >= -8 && x[0] <= 7 || x[0] === -14 && x[1] === 'post');

// ---------- Woche füllen ----------
/** Schlägt einen Wochenplan vor: Säulen-Mix, Release-Phase, beste Tage, wenig Wiederholung. */
function wochenVorschlag({ start, anzahl = 4, plattformen = ['tiktok', 'instagram'], release = null, beste_tage = null, zuletzt = [] }) {
  const tage = beste_tage && beste_tage.length >= 3 ? beste_tage : [2, 4, 6, 7, 3, 5, 1]; // Di, Do, Sa, So …
  const slots = [...tage].slice(0, anzahl).sort((a, b) => a - b);
  const montag = (() => { const d = new Date(start + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })();
  const datumVon = wt => { const d = new Date(montag); d.setDate(d.getDate() + wt - 1); return d.toISOString().slice(0, 10); };
  // Säulen-Gewichte, in Release-Nähe mehr Release-Content
  const nah = release && release.datum && Math.abs((new Date(release.datum) - montag) / 864e5) <= 21;
  const gewicht = nah ? { producer: 30, release: 40, community: 15, live: 10, persoenlich: 5 } : Object.fromEntries(Object.entries(SAEULEN).map(([k, s]) => [k, s.ziel]));
  const benutzt = new Set(zuletzt);
  const reihe = [];
  for (let i = 0; i < slots.length; i++) {
    const saeule = (() => { const sum = Object.values(gewicht).reduce((a, b) => a + b, 0); let r = Math.random() * sum; for (const [k, g] of Object.entries(gewicht)) { if ((r -= g) <= 0) return k; } return 'producer'; })();
    gewicht[saeule] = Math.max(2, gewicht[saeule] * 0.45); // nicht zweimal dasselbe
    const kandidaten = VORLAGEN.filter(v => v.saeule === saeule && !v.story && (!v.release || nah) && !benutzt.has(v.id));
    const pool = (kandidaten.length ? kandidaten : VORLAGEN.filter(v => !v.story && (!v.release || nah) && !benutzt.has(v.id)))
      .map(v => [v.wirkung * 2 - v.aufwand + Math.random() * 3, v]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    const v = pool[0] || zufall(VORLAGEN.filter(v => !v.story));
    benutzt.add(v.id);
    // Plattformen abwechseln, soweit das Format sie kann
    const bevorzugt = plattformen[i % plattformen.length];
    const pl = v.plattformen.includes('alle') ? 'alle' : (v.plattformen.includes(bevorzugt) ? bevorzugt : (plattformen.find(p => v.plattformen.includes(p)) || v.plattformen[0]));
    const thema = zufall(THEMEN);
    const datum = datumVon(slots[i]);
    const ctx = { titel: release?.titel, label: release?.label, datum: release?.datum, thema, tage: release?.datum ? Math.round((new Date(release.datum) - new Date(datum)) / 864e5) : undefined };
    reihe.push({ datum, vorlage: v, plattform: pl, thema, hook: fuellen(zufall(v.hooks), ctx), ctx, release_id: v.release && release ? release.id : null });
  }
  return reihe;
}
