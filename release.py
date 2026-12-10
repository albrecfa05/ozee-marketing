#!/usr/bin/env python3
"""Versionen für Ozee HQ.

  python release.py 1.1       Nummer überall setzen, CHANGELOG-Abschnitt anlegen, ZIP bauen
  python release.py           nur prüfen, ob alle Stellen dieselbe Nummer haben
  python release.py --paket   ZIP mit der aktuellen Nummer neu bauen

Eine Quelle der Wahrheit: die Datei VERSION. Dieselbe Nummer steht außerdem in
webspace/lib/core.php (OZ_VERSION). CSS/JS hängen sie automatisch als ?v= an,
damit Browser und Hoster-Cache nach einem Update keine alten Dateien liefern.
"""
import datetime, pathlib, re, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent
CORE = ROOT / "webspace" / "lib" / "core.php"
MUSTER = re.compile(r"define\('OZ_VERSION',\s*'([^']+)'\)")


def stellen():
    return {"VERSION": (ROOT / "VERSION").read_text(encoding="utf-8").strip(),
            "webspace/lib/core.php": MUSTER.search(CORE.read_text(encoding="utf-8")).group(1)}


def pruefen():
    s = stellen()
    for k, v in s.items():
        print(f"  {k:24} {v}")
    if len(set(s.values())) != 1:
        print("✗ Nummern stimmen nicht überein – `python release.py X.Y` setzt sie überall.")
        return False
    print("✓ alles auf", s["VERSION"])
    return True


def setzen(v):
    if not re.fullmatch(r"\d+\.\d+(\.\d+)?", v):
        sys.exit("Format: Hauptversion.Unterversion, z. B. 1.1")
    (ROOT / "VERSION").write_text(v + "\n", encoding="utf-8")
    CORE.write_text(MUSTER.sub(f"define('OZ_VERSION', '{v}')", CORE.read_text(encoding="utf-8")), encoding="utf-8")
    cl = ROOT / "CHANGELOG.md"
    text = cl.read_text(encoding="utf-8") if cl.exists() else "# Änderungen\n"
    if f"## {v} " not in text and f"## [{v}]" not in text:
        kopf, _, rest = text.partition("\n## ")
        neu = f"## {v} – {datetime.date.today():%d.%m.%Y}\n- …\n"
        text = kopf.rstrip() + "\n\n" + neu + ("\n## " + rest if rest else "")
        cl.write_text(text, encoding="utf-8")
        print(f"→ CHANGELOG.md: Abschnitt {v} angelegt – bitte ausfüllen.")


def paket():
    v = stellen()["VERSION"]
    ziel = ROOT / "dist" / f"ozee-hq-{v}.zip"
    ziel.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(ziel, "w", zipfile.ZIP_DEFLATED) as z:
        for name in ["VERSION", "CHANGELOG.md", "ANLEITUNG.md", "release.py"]:
            if (ROOT / name).exists():
                z.write(ROOT / name, name)
        for f in sorted((ROOT / "webspace").rglob("*")):
            rel = f.relative_to(ROOT).as_posix()
            if f.is_dir() or "/_wartung" in rel or rel.endswith("config.local.php") or rel.endswith(".sqlite"):
                continue
            z.write(f, rel)
    print(f"✓ {ziel.relative_to(ROOT)} ({ziel.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args:
        sys.exit(0 if pruefen() else 1)
    if args[0] == "--paket":
        if pruefen():
            paket()
        sys.exit()
    setzen(args[0])
    pruefen()
    paket()
