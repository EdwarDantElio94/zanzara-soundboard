# Zanzara Soundboard

Web-app statica: un bottone per ogni clip audio de La Zanzara, con ricerca per titolo/persona, filtro per persona, un solo audio alla volta e condivisione (WhatsApp, Telegram, ecc.).

## Struttura

- `index.html`, `style.css`, `app.js`: l'app (nessuna dipendenza, nessuna build)
- `catalog.json`: elenco delle clip (`tipo`, `titolo`, `file`)
- `genera_catalog.py`: rigenera `catalog.json` dai file presenti in `audio/`
- `manifest.webmanifest`, `sw.js`, `icons/`: installazione come app (PWA); `sw.js` mette in cache solo l'app, non gli audio
- `audio/`: i file audio (mp3), usati per l'ascolto
- `ogg/`: gli stessi audio in formato .ogg (Opus), usati quando condividi una clip

## Aggiungere le clip

1. Metti gli mp3 in `audio/`.
2. Copia in questa cartella il `catalog.json` generato da `scarica_zanzara.py` (contiene titolo e persona di ogni clip).
3. Scrematura: cancella da `audio/` gli mp3 che non vuoi e lancia `python genera_catalog.py`. Toglie dal catalogo le clip senza file e aggiunge quelle nuove (titolo = nome del file, persona = "vari").

## Condivisione

Il bottone in alto a destra di ogni clip:
- da telefono apre il foglio di condivisione del sistema con il file audio (WhatsApp, Telegram, ...);
- da computer apre un riquadro con WhatsApp, Telegram, copia link e scarica audio.

Il link condiviso (`?c=audio/nome.mp3`) apre la soundboard evidenziando quella clip.

## Installazione come app

Da Chrome su telefono: menu (tre puntini) -> *Installa app*. L'app si apre a schermo intero con la sua icona. Serve connessione per ascoltare le clip.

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

## Categorie

Nel filtro, "vari", "varie" e le persone con meno di 4 clip finiscono nella categoria **Vari**. Sulla clip resta scritta la persona originale. La soglia è `MIN_CLIPS` in `app.js`.
