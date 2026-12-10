# Ozee HQ – Marketing-Plattform

Marketing-Zentrale für das Artist-Projekt **Ozee** (Progressive House / Festival EDM).
Läuft auf normalem PHP-Webhosting (z. B. Hostinger) mit MySQL – ohne Build-Schritt, ohne Framework.

**Was drin ist:** Übersicht mit Vorschlägen · mobile Ansichten zum Selbstzusammenstellen · KI-Marketing-Assistent
(Vorlagen, „Prompt für Claude“ oder Claude-API) · 27 Content-Formate & Content-Plan · Release-Kampagnen mit einem Klick ·
Playlist-Register · Spotify, YouTube, Instagram, TikTok & SoundCloud · Smart Links & Link-in-Bio · Fan-Liste mit
Double-Opt-in & Newsletter · Branding-Studio · Presse-Kit (EPK) · Kontakte, Auftritte, Einnahmen, Profil-Score.

## Aufbau

```
VERSION            eine Quelle der Wahrheit für die Versionsnummer
CHANGELOG.md       Änderungen, neueste oben
ANLEITUNG.md       Einrichtung, Updates, Bedienung
release.py         Version setzen + Update-Paket (dist/ozee-hq-X.Y.zip) bauen
webspace/          das, was auf den Server kommt
  index.php        Cockpit (Oberfläche: assets/*.js)
  api.php          JSON-Schnittstelle
  admin.php        Wartung: Updates, Sicherungen, Rücksprung
  install.php      Ersteinrichtung
  l.php dl.php fan.php epk.php   öffentliche Seiten
  lib/             Logik (Datenbank & Migrationen, Sync, Playlists, Social, KI, Mail)
```

## Verbindungen (ab 1.4)

| Datei | Zweck |
|---|---|
| `webspace/lib/verbindungen.php` | IMAP-Client (ohne PHP-imap-Erweiterung), MIME-Parser, Mail-Sortierung, iCal-Import, Benachrichtigungen, Autopilot, Website-Feed |
| `webspace/feed.php` | öffentlicher JSON-Feed (CORS offen) für ozeemusic.com |
| `webspace/assets/embed.js` | Website-Baustein: `<div data-ozee="neuester|releases|auftritte">` |
| `webspace/assets/app4.js` | Oberfläche: Posteingang, Verbindungen, Website-Baustein |

## Neue Version

```bash
python release.py 1.4        # Nummer überall setzen, CHANGELOG-Abschnitt anlegen, ZIP bauen
python release.py            # nur prüfen
```

Dann `dist/ozee-hq-1.4.zip` in `admin.php` hochladen → Vorschau → Installieren.
Datenbank-Änderungen laufen über die nummerierten Migrationen in `webspace/lib/core.php` automatisch.

**Automatisch über GitHub:** Bei jedem Push prüft die Action *Prüfen & Paket bauen* (`.github/workflows/pruefen.yml`) die PHP- und JS-Syntax und die Versionsnummern und macht eine Probe-Installation mit SQLite. Das fertige ZIP liegt danach unter *Actions → Lauf → Artifacts*.
Für ein offizielles Release einen Tag pushen – dann hängt das ZIP direkt am GitHub-Release:

```bash
git tag v1.4 && git push origin v1.4
```

## Lokal testen

```bash
cd webspace && php -S 127.0.0.1:8080
# install.php mit SQLite: http://127.0.0.1:8080/install.php (Feld „driver“ = sqlite per POST)
```

`config.local.php` und der Wartungsordner `_wartung_*` stehen in `.gitignore` – Zugangsdaten landen nie im Repository.
