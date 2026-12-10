# Änderungen

## 1.4 – 10.12.2026
- **Posteingang:** Postfächer per IMAP verbinden (Gmail mit App-Passwort, Hostinger-Postfächer wie info@ozeemusic.com). Mails werden automatisch sortiert (Booking, Labels & Demos, Kuratoren, Collabs, Presse, Fans, Plattformen, Newsletter, Promo-Spam), bekannte Kontakte erkannt, Antworten auf Playlist-Pitches dem Pitch zugeordnet (inkl. „klingt nach Zusage/Absage“). Aus einer Mail: Auftritt anlegen (Datum wird im Text gefunden), Kontakt speichern, Pitch-Status setzen, Antwort entwerfen (KI oder Prompt für Claude). Nur lesend – im Postfach ändert sich nichts.
- **Website-Baustein für ozeemusic.com:** öffentlicher Feed + Script. Neuester Release (mit Countdown/Pre-Save), Release-Raster und Auftritte erscheinen automatisch auf der Website; Klicks laufen über die Smart Links (Quelle „Website“). Pro Release einstellbar: ab Release-Tag / vorher ankündigen / nicht zeigen. „Anleitung für Claude“ zum einmaligen Einbauen.
- **Google Kalender in beide Richtungen:** Kalender per geheimer iCal-Adresse importieren (Termine auf der Übersicht, Wiederholungen werden aufgelöst). Ein Gig-Kalender wird automatisch zu „Auftritte“ – und damit Website, Bio-Seite und EPK. Kalender-Abo enthält jetzt auch Auftritte; Knopf „In Google Kalender abonnieren“.
- **Benachrichtigungen:** Push aufs Handy (ntfy), Discord oder Webhook (Make/Zapier) bei wichtigen Mails, Release-Tag, neuen Gigs, neuen Fans, fälligen Follow-ups und Verbindungsfehlern.
- **Release-Autopilot:** am Release-Tag Status setzen, Smart Link von Pre-Save auf Spotify umstellen (auch nachträglich, sobald Spotify den Link liefert), Newsletter-Entwurf „Out now“ anlegen, Team benachrichtigen; 7 Tage vorher Erinnerung.
- **Neue Seite „Verbindungen“:** alle Anbindungen mit Status, Cron-Anleitung (jetzt stündlich empfohlen) und Protokoll „Was lief automatisch?“.
- Cron: jede Stunde Postfächer, Kalender, Autopilot; Plattform-Abgleich alle 6 Stunden.

## 1.3 – 10.12.2026
- Wochenbericht: Posts, Views, Zahlen mit Veränderung, Smart-Link-Klicks, Quellen, neue Fans, Pitches, DJ-Supports und „Fokus diese Woche“; als Text kopieren oder per Mail – auf Wunsch automatisch jeden Montag
- Posting-Serie: Wochen in Folge mit erreichtem Wochenziel (einstellbar), mit Verlauf der letzten 12 Wochen – auf der Übersicht und als Handy-Baustein
- Smart Links mit Quelle: beim Kopieren TikTok-Bio, Instagram-Story, Newsletter … wählen; die Statistik zeigt, welcher Kanal Aufrufe und Klicks bringt (ohne Kennung wird der Referrer ausgewertet)
- Globale Suche über Releases, Posts, Ideen, Kontakte, Playlists, Links, Auftritte und Fans – Strg+K, „/“ oder Suchfeld in der Seitenleiste
- Sicherungen enthalten jetzt auch die Datenbank; in admin.php „Daten zurück“, Datenbank herunterladen und aus Datei wiederherstellen
- Projekt liegt auf GitHub; automatische Prüfung (PHP/JS-Syntax, Probe-Installation) und Update-Paket als Release bei Tags

## 1.2 – 15.10.2026
- Mobile Ansichten: eigene Startseiten aus 19 Bausteinen (Heute dran, Vorschläge, Aufgaben, Countdown, Kennzahlen, Schnellzugriff, Hook des Tages, Notizzettel …), frei zusammenstellbar, sortierbar, einstellbar; Vorlagen „Heute“, „Release“, „Studio“, „Zahlen“, „Gig“, „Woche“; Wischen zwischen Ansichten
- Leiste unten frei belegbar, Plus-Knopf für Schnell-Aktionen (Post, Idee, Fan eintragen, DJ-Support, Einnahme …), Fenster als Bottom-Sheets
- Einstellungen pro Konto gespeichert – gleiche Ansichten auf allen Geräten
- Releases: eigene Releases und „Erscheint in“ (Features, Remixe für andere, Compilations) getrennt – automatisch aus Spotify, im Formular wählbar; Presse-Kit zeigt „Erscheint auch auf“
- SoundCloud: Follower, Plays, Likes, Reposts und Kommentare je Track (API mit Artist Pro); SoundCloud-Player auf Release-Seiten auch ohne API

## 1.1 – 15.10.2026
- KI-Marketing-Assistent: Captions, Hashtags, Content-Ideen, Reel-/TikTok-Skripte, Release-Marketing, 30-Tage-Plan, Bio, Newsletter – kostenlos mit Vorlagen, „Prompt für Claude“ oder optional per Claude-API
- Formate & Vorlagen: 27 Formate in 5 Content-Säulen mit Hooks, Ablauf zum Abhaken, Caption und Tipps; Post-Formular füllt alles vor
- „Woche füllen“ und Ideen-Würfel; Content-Auswertung nach Format und Plattform, „Nochmal posten?“
- Release-Kampagne mit einem Klick (14 oder 30 Tage), Kampagnen-Check mit Zielen und Vorschlägen, Editorial-Pitch-Baukasten, DJ-Supports
- Playlist-Register: Spotify-Playlists finden, bewerten, Kontakte erkennen, Pitch-Texte, Nachfass-Erinnerungen
- Instagram & TikTok: Follower, Posts und Zahlen automatisch, beste Posting-Zeiten
- Fans & Newsletter: Double-Opt-in, Interessen, Empfehlungslinks mit Belohnung, exklusive Downloads, Newsletter-Versand
- Branding-Studio: Farbpaletten, Schriften, Bio-Generator, Cover-Ideen mit Bild-Prompts, Story-/Post-Grafiken als PNG, 4 Cockpit-Looks (OZEE, Abendrot, Neon Club, Tageslicht)
- Presse-Kit (EPK) als eigene Seite mit Pressefotos, Zahlen, Musik, Video, Auftritten und Booking
- Kontakte mit Follow-ups und Collab-Finder, Auftritte, Einnahmen-Übersicht, Artist-Profil-Score
- Übersicht mit persönlichen Vorschlägen, Säulen-Mix und Follow-ups

## 1.0 – 15.10.2026
- Erste Version von Ozee HQ
- Übersicht mit Kennzahlen, Wachstumskurve, Hörer→Follower-Quote, fälligen Aufgaben und Wochenplan
- Zahlen: wöchentliche Eingabe für Spotify, Instagram, TikTok, SoundCloud; YouTube automatisch per API
- Releases: Spotify-Diskografie automatisch, Promo-Checkliste mit Fälligkeiten, Teaser-Paket per Klick
- Content-Plan als Board (Drag & Drop) und Monatskalender
- Ideen-Pool mit Score aus Wirkung und Aufwand, „In den Plan“-Knopf
- Smart Links inkl. Link-in-Bio-Seite, Countdown, anonyme Klickzählung, QR-Codes
- Downloads für FLPs mit freiwilliger E-Mail-Liste und CSV-Export
- Kalender-Abo (ICS), Team-Konten, Wartungsseite mit Updates, Sicherungen und Rücksprung
