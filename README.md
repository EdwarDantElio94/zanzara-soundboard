# Zanzara Soundboard

Web-app statica: un bottone per ogni clip audio de La Zanzara, con ricerca per titolo/persona, filtro per persona e un solo audio alla volta.

## Struttura

- `index.html`, `style.css`, `app.js`: l'app (nessuna dipendenza, nessuna build)
- `catalog.json`: elenco delle clip (`tipo`, `titolo`, `file`)
- `audio/`: i file audio

## Aggiungere le clip

1. Metti gli mp3 in `audio/`.
2. Sostituisci `catalog.json` con quello generato da `scarica_zanzara.py` (dopo la scrematura, tieni solo le righe delle clip che vuoi). Il campo `file` deve corrispondere al percorso reale, es. `audio/nome.mp3`.

## Pubblicare con GitHub Pages

Settings -> Pages -> Source: *Deploy from a branch* -> branch `main`, cartella `/ (root)`.

## Provare in locale

I browser bloccano `fetch` da `file://`, quindi serve un piccolo server:

```
python -m http.server 8000
```

poi apri http://localhost:8000.

## Diritti

Le clip sono tratte dalla trasmissione La Zanzara di Radio24, che ne detiene i diritti. Raccolta a scopo di divertimento.
