#!/usr/bin/env python3
"""
Rigenera catalog.json a partire dai file presenti in audio/.

Uso (dalla cartella della repo):
    python genera_catalog.py

- Le clip già presenti nel catalogo mantengono tipo e titolo.
- I file nuovi (non nel catalogo) ricevono come titolo il nome del file e tipo "vari".
- Il campo "durata" (secondi) viene conservato; per le clip nuove lo calcola ffprobe, se installato.
- Se esiste ogg/<stesso nome>.ogg, la voce riceve il campo "ogg" (usato per la condivisione).
- Le voci i cui file non esistono più in audio/ vengono tolte:
  per la scrematura basta cancellare gli mp3 che non vuoi e rilanciare lo script.
"""
import json
import subprocess
from pathlib import Path

AUDIO_DIR = Path("audio")
CATALOG = Path("catalog.json")
EXT = {".mp3", ".m4a", ".ogg", ".wav", ".aac", ".opus", ".flac"}

old = {}
if CATALOG.exists():
    for e in json.loads(CATALOG.read_text(encoding="utf-8")):
        old[e["file"]] = e

files = sorted((p for p in AUDIO_DIR.iterdir() if p.suffix.lower() in EXT), key=lambda p: p.name.lower())
out = []
for p in files:
    rel = p.as_posix()
    if rel in old:
        out.append(old[rel])
    else:
        out.append({"tipo": "vari", "titolo": p.stem, "file": rel, "id": ""})

def durata(path):
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                           capture_output=True, text=True, timeout=30)
        return round(float(r.stdout.strip()), 1)
    except Exception:
        return None


OGG_DIR = Path("ogg")
for e in out:
    ogg = OGG_DIR / (Path(e["file"]).stem + ".ogg")
    if ogg.exists():
        e["ogg"] = ogg.as_posix()
    else:
        e.pop("ogg", None)
    if "durata" not in e:
        d = durata(e["file"])
        if d is not None:
            e["durata"] = d

CATALOG.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
kept = sum(1 for e in out if e["file"] in old)
print(f"{len(out)} clip nel catalogo ({kept} già note, {len(out) - kept} nuove, {len(old) - kept} rimosse).")
