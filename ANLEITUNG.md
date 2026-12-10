# Ozee HQ – Einrichtung, Updates & Versionen

Stand: Version 1.2 (15.10.2026)

Marketing-Zentrale für Ozee: Zahlen, Releases mit Promo-Fahrplan, Content-Plan, Ideen-Pool,
Smart Links mit Link-in-Bio, Gratis-Downloads mit Fan-Liste und Kalender-Abo. PHP 8.1+ und MySQL –
läuft auf dem Hostinger-Webspace wie die Wunschbox.

## Ersteinrichtung (einmalig, ca. 10 Minuten)
1. **Subdomain anlegen:** hPanel → Domains → Subdomains, z. B. `hq.ozeemusic.com`.
   (Kurze Smart Links wie `hq.ozeemusic.com/l/skyline` klingen gut – alternativ `go.` oder `links.`)
2. **SSL aktivieren:** hPanel → Sicherheit → SSL für die Subdomain.
3. **Dateien hochladen:** Inhalt des Ordners `webspace/` aus dem ZIP in den Ordner der Subdomain
   (Dateimanager → Hochladen → ZIP entpacken). Nur den *Inhalt* von `webspace/`, nicht den Ordner selbst.
4. **Datenbank:** Die vorhandene `u685154932_Musik_App` geht. Die Tabellen heißen `oz_*` und vertragen
   sich mit der Wunschbox (`wb_*`). Eine eigene Datenbank ist etwas sauberer – dann in hPanel eine neue anlegen.
5. **Adresse öffnen** → `install.php` startet von selbst. Datenbank-Passwort, dein Konto und ein
   **Wartungs-Passwort** (nur für Updates) eintragen → fertig.
6. Im Cockpit unter **Einstellungen**: Team-Namen, Spotify, YouTube, Impressum/Datenschutz-Link.

## Spotify & YouTube verbinden
- **Spotify:** developer.spotify.com/dashboard → *Create app* → „Web API“ ankreuzen → Redirect-URI
  = Adresse des Cockpits → Client-ID + Secret in die Einstellungen, dazu den Link zum Künstlerprofil.
  - Seit Februar 2026 muss der App-Besitzer **Spotify Premium** haben.
  - Spotify gibt kleinen Apps seitdem **keine Follower-/Popularitätszahlen und keine Top-Tracks** mehr.
    Die Plattform holt deshalb Profil + komplette Diskografie (Cover, Datum, Links, Features/Remixe).
    Monatliche Hörer, Follower und Streams kommen aus Spotify for Artists → **Zahlen** (einmal pro Woche).
- **YouTube:** Google Cloud Console → Projekt → „YouTube Data API v3“ aktivieren → API-Schlüssel.
  Abos, Aufrufe und Videoanzahl kommen dann automatisch.
- Ohne Cron gleicht die Übersicht ab, wenn sie 12 Stunden nicht geöffnet war. Mit dem stündlichen Cron-Job
  (Befehl unter **Verbindungen**) laufen Plattformen alle 6 Stunden, Mails/Kalender/Autopilot jede Stunde.

## Verbindungen & Automatik (ab 1.4)
Alles unter **Verbindungen** im Menü.

**Cron-Job (wichtig, einmalig):** hPanel → Erweitert → Cron-Jobs → „Benutzerdefiniert“ → stündlich → den Befehl von der Seite „Verbindungen“ einfügen. Dann laufen Mails, Kalender und Autopilot auch, wenn niemand das HQ offen hat.

**Postfächer → Posteingang**
- *Gmail (ozeemusic.contact@gmail.com):* Google braucht ein **App-Passwort**: myaccount.google.com → Sicherheit → Bestätigung in zwei Schritten an → myaccount.google.com/apppasswords → „Ozee HQ“ → die 16 Zeichen beim Postfach eintragen.
- *Hostinger (info@ozeemusic.com):* normales Postfach-Passwort, Server imap.hostinger.com:993 wird automatisch gesetzt.
- Das HQ liest nur – im Postfach bleibt alles ungelesen/unverändert. Passwörter liegen verschlüsselt in der Datenbank.
- Sortierung lernt mit: Kategorie einer Mail ändern → „immer für diesen Absender“.
- Kuratoren-Antworten auf Pitches werden erkannt (Mail-Adresse muss beim Playlist-Kontakt stehen) → „In der Playlist“ / „Abgesagt“ mit einem Klick.

**Website ozeemusic.com (Website-Baustein)**
- Einmalig: Seite „Website-Baustein“ → „Anleitung für Claude kopieren“ → im Website-Chat einfügen → wie gewohnt ein letztes Mal hochladen.
- Danach: Release im HQ anlegen (oder Spotify findet ihn) → steht automatisch auf der Website. Pro Release: ab Release-Tag / vorher ankündigen (Countdown + Pre-Save) / nicht zeigen.
- Auftritte kommen aus „Auftritte“ bzw. direkt aus dem Google-Gig-Kalender.

**Google Kalender**
- Google → HQ: Kalender-Einstellungen → „Geheime Adresse im iCal-Format“ kopieren → Verbindungen → Kalender. Als „Gig-Kalender“ wird jeder Termin ein Auftritt (Website, Bio, EPK).
- HQ → Google: Knopf „In Google Kalender abonnieren“ (Releases, Aufgaben, Posts, Auftritte).

**Benachrichtigungen:** App „ntfy“ aufs Handy, unter Verbindungen „Neu erzeugen“ → Thema in der App abonnieren → Test senden. Alternativ Discord-Webhook oder Make/Zapier.

**Autopilot am Release-Tag:** Status „Veröffentlicht“, Smart Link Pre-Save → Spotify, Newsletter-Entwurf (wird nicht automatisch verschickt), Push ans Team. 7 Tage vorher: Erinnerung.

## Was wo ist
**Suchen** – `Strg`+`K` (Mac: `⌘K`) oder `/` öffnet überall die Suche über Releases, Posts, Ideen, Kontakte, Playlists, Links, Auftritte und Fans. Pfeiltasten + Enter.

**Übersicht** – wichtige Mails, Termine der Woche, Posting-Serie (🔥 Wochen in Folge mit erreichtem Wochenziel), Vorschläge für heute (was ansteht, was fehlt), Profil-Score, Säulen-Mix, Kennzahlen, Wachstum, nächster Release, Follow-ups.

**Wochenbericht** – Rückblick pro Woche: Posts mit Views, Zahlen mit Veränderung, Smart-Link-Klicks und woher sie kamen, neue Fans, Pitches, DJ-Supports und „Fokus diese Woche“. Als Text kopieren (z. B. für die Gruppe mit Zack) oder per Mail. Unten rechts Wochenziel und Mail-Adresse einstellen – dann kommt der Bericht jeden Montag automatisch (braucht den Cron-Job).

**Smart Links mit Quelle** – „Kopieren“ fragt, wofür der Link ist (TikTok-Bio, Story, Newsletter …) und hängt eine Kennung wie `?q=tt` an. In der Statistik eines Links steht dann „Woher kommen die Leute?“. Ohne Kennung wird erkannt, von welcher Seite jemand kam.

**KI-Assistent** – Captions, Hashtags, Content-Ideen, Reel-/TikTok-Skripte, Release-Marketing, 30-Tage-Plan, Bio, Newsletter.
- Läuft sofort und kostenlos über eingebaute Vorlagen.
- „Prompt für Claude“ baut den kompletten Prompt inkl. Künstler-DNA → in Claude einfügen (dein Abo) → Antwort zurück einfügen.
- Optional: Claude-API-Schlüssel unter Einstellungen → KI, dann generiert alles direkt (Kosten pro Text: Bruchteile eines Cents).
- **Künstler-DNA** zuerst ausfüllen (Stichworte reichen) – daraus entstehen alle Texte.

**Content**
- **Formate & Vorlagen:** 27 Formate in 5 Säulen (Producer-Wissen, Release, Community, DJ & Live, Persönlich) mit Hooks, Ablauf, Caption, Tipp.
- **Content-Plan:** Board, Kalender, Auswertung (welches Format zieht, beste Zeiten, „Nochmal posten?“). „Woche füllen“ plant 3–7 Posts mit fertigem Hook und Caption.
- **Post-Formular:** Vorlage wählen → Titel, Hook, Caption werden vorgeschlagen, Ablauf zum Abhaken rechts, Hook-Varianten zum Antippen.
- **Ideen:** Ideen-Würfel (Format × Thema × Twist), Score aus Wirkung und Aufwand.

**Musik**
- **Releases:** Kampagne mit einem Klick (14 oder 30 Tage: Posts, Storys, Aufgaben), Kampagnen-Check mit Zielen und Vorschlägen, Spotify-Editorial-Pitch-Baukasten (500 Zeichen), DJ-Supports → „Post daraus“.
- **Playlist-Register:** Spotify-Playlists suchen, Punkte für Genre, Größe, Kontaktweg; Pitch-Liste (Vorgemerkt → Angefragt → In der Playlist/Abgelehnt), Pitch-Text mit Mail-/DM-Knopf, Nachfass-Erinnerung nach 7 Tagen. Spotify-eigene Listen gehen nur über Spotify for Artists.

**Wachstum**
- **Instagram & TikTok:** Verbindung einrichten (Anleitung direkt auf der Seite), Zahlen und Posts kommen automatisch, beste Posting-Tage/-Zeiten.
- **Fans & Newsletter:** Anmeldung auf /l/bio, Release-Seiten, Download-Seiten und /fans. Double-Opt-in per Mail, Interessen, persönlicher Empfehlungslink pro Fan, Belohnung ab X Anmeldungen (exklusiver Download). Newsletter mit Vorlagen, Test an dich, Versand in Häppchen.
  - Dafür unter Fans → Einstellungen eine **Absender-Adresse** eintragen, die bei Hostinger als Postfach existiert (z. B. news@ozeemusic.com).
- **Smart Links**, **Downloads** (jetzt auch „exklusiv für Fans“), **Zahlen** wie bisher.

**Marke & Business**
- **Branding-Studio:** Farbpalette (mit Vorschlägen), Schriften, Kurz-/Lang-Bio, Cover- & Poster-Ideen mit Bild-Prompts, Story-/Post-/Event-Grafiken als PNG, Look des Cockpits (OZEE, Abendrot, Neon Club, Tageslicht).
- **Presse-Kit & Website:** EPK unter /epk (Bio, Zahlen, Highlights, Video, Musik, Pressefotos, Auftritte, Booking). Pressefotos hier hochladen.
- **Kontakte & Collabs:** Labels, Kuratoren, DJs, Fotograf:innen … mit „Heute kontaktiert“ und Erinnerung. Collab-Finder mit Suchlinks und erster Nachricht.
- **Auftritte** (erscheinen auf Bio-Seite und EPK), **Einnahmen** (Quellen, Monate, pro Release), **Profil-Score** mit konkreten Verbesserungen.

**Handy (ab 1.2)**
- „Start“ öffnet am Handy **deine Ansichten** statt der klassischen Übersicht. Vorlagen: Heute, Release, Studio, Zahlen, Gig, Woche – oben antippen oder seitlich wischen.
- **Anpassen:** Bausteine hinzufügen, sortieren (↑↓), einstellen (z. B. welche Kennzahlen, welche Schnell-Knöpfe, eigene Überschrift), entfernen; Ansichten umbenennen, Symbol wählen, duplizieren, löschen.
- 19 Bausteine: Vorschläge, Heute dran, Nächste 7 Tage, Release-Aufgaben, Nächster Release, Kennzahlen, Wachstumskurve, Smart Links, Fans, Profil-Score, Auftritte, Top-Ideen, Idee festhalten, Hook des Tages, Einnahmen, Content-Mix, Nachfassen, Schnellzugriff, Notizzettel.
- **Leiste unten:** 4 Plätze frei belegbar (Anpassen → „Leiste unten“), „Mehr“ ist immer dabei.
- **Gelber Plus-Knopf:** Schnell-Aktionen (Post, Idee, Skript würfeln, Fan eintragen, DJ-Support, Einnahme, Bio-Link …) – Knöpfe selbst auswählbar.
- Gespeichert pro Konto: gleiche Ansichten auf Handy und Laptop. Am Laptop unter „Meine Ansichten“.

**SoundCloud (ab 1.2)**
- Mit **Artist Pro**: soundcloud.com/you/apps → App registrieren → Client ID + Secret und Profil-Link unter „Insta, TikTok & SoundCloud“ eintragen → „Speichern & testen“. Danach kommen Follower, Plays je Track, Likes, Reposts und Kommentare automatisch; der SoundCloud-Link wird am Release mit gleichem Titel hinterlegt.
- Ohne Pro: SoundCloud-Link im Release eintragen → Player auf der Release-Seite; Follower unter „Zahlen“.

**Releases: Eigene vs. „Erscheint in“ (ab 1.2)**
- Spotify-Abgleich ordnet Features, Remixe für andere und Compilations automatisch unter „Erscheint in“ ein; im Release-Formular umstellbar.
- Nächster Release, Profil-Score und Presse-Kit-Musik zählen nur eigene Releases; das EPK zeigt „Erscheint auch auf“ separat.

**Weiter von 1.0:** Kalender-Abo, Team-Konten, Handy-Ansicht („Zum Home-Bildschirm“).

## Rechtliches (kurz)
- Öffentliche Seiten (Bio, Release-Seiten, Downloads, EPK, /fans) brauchen ein Impressum → Link in den Einstellungen eintragen (z. B. das von ozeemusic.com).
- In die Datenschutzerklärung gehört ein Absatz zum freiwilligen E-Mail-Feld bei Downloads
  (Zweck: Infos zu neuer Musik, Einwilligung, Widerruf jederzeit). Schriften liegen lokal, Google wird nicht geladen.
- Die Fan-Liste nutzt Double-Opt-in: Erst nach Klick auf den Bestätigungslink bekommt jemand Newsletter. Jede Mail enthält einen Abmelde-Link.
- Fans aus Version 1.0 (Download-Seite) sind noch unbestätigt → unter Fans „Bestätigungs-Mail senden“.
- Bei sehr großen Listen (mehrere Tausend) besser einen Newsletter-Dienst nutzen (CSV-Export ist drin).

## Versionsnummern
- Format Hauptversion.Unterversion (1.0, 1.1 …). Eine Quelle der Wahrheit: `VERSION` im Paket.
  Dieselbe Nummer steht in `webspace/lib/core.php` (OZ_VERSION).
- `python release.py 1.1` setzt die Nummer überall, legt einen CHANGELOG-Abschnitt an und baut `dist/ozee-hq-1.1.zip`.
  CSS/JS bekommen automatisch `?v=1.1`, damit Browser und Hoster-Cache keine alten Dateien liefern.
- `python release.py` prüft nur; `python release.py --paket` baut neu.
- Änderungen stehen in `CHANGELOG.md` (neueste oben).

## Neue Version einspielen
1. `admin.php` öffnen → mit dem **Wartungs-Passwort** anmelden (nicht dein Konto-Passwort).
2. **Update einspielen:** ZIP unverändert hochladen → Vorschau (Versionen, Anzahl Dateien, Changelog) → **Jetzt installieren**.
   - Vorher automatische Sicherung der laufenden Version (die letzten 8 bleiben).
   - `config.local.php`, hochgeladene Downloads und die Datenbank werden nie angefasst.
   - Pakete mit unsicheren Pfaden oder fremdem Inhalt werden abgelehnt.
3. Cockpit neu laden → die Datenbank passt sich selbst an.
4. **Rücksprung:** admin.php → Frühere Versionen → **Programm zurück**. admin.php selbst bleibt dabei immer neu.
5. **Daten sichern (ab 1.3):** Jede Sicherung enthält auch die Datenbank. **Daten zurück** stellt den Datenstand dieser Sicherung wieder her (vorher wird der aktuelle Stand gesichert). Unter **Datenbank** kannst du sie zusätzlich als Datei herunterladen und daraus wiederherstellen – ab und zu runterladen schadet nie.

Faustregel: nicht direkt vor einem Release-Tag updaten.

## Technik
- Wartungsordner mit zufälligem Namen (`wartung_dir` in config.local.php) plus .htaccess-Sperre.
  Unterordner: backup, pakete, daten (Downloads).
- Wartungs-Passwort vergessen: in config.local.php die Zeile `admin_hash` löschen → admin.php fragt nach einem neuen.
- Konto-Passwort vergessen: ein Admin setzt es unter Einstellungen → Team neu.
- PHP-Erweiterungen „zip“ und „curl“ müssen aktiv sein (bei Hostinger Standard).
- Schöne Adressen (`/l/…`, `/dl/…`) kommen aus der `.htaccess`. Falls sie 404 liefern: `l.php?s=name` geht immer.
