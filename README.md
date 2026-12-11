# Zanzara Soundboard

Web-app statica: un bottone per ogni clip audio de La Zanzara, con ricerca per titolo/persona, filtro per persona, un solo audio alla volta e condivisione (WhatsApp, Telegram, ecc.).

## Struttura

- `index.html`, `style.css`, `app.js`: l'app (nessuna dipendenza, nessuna build)
- `catalog.json`: elenco delle clip (`tipo`, `titolo`, `file`)
- `genera_catalog.py`: rigenera `catalog.json` dai file presenti in `audio/`
- `manifest.webmanifest`, `sw.js`, `icons/`: installazione come app (PWA); `sw.js` mette in cache solo l'app, non gli audio
- `persone.json`: etichette con più persone -> persona principale (modificabile a mano)
- `version.json`: versione dell'app, per l'avviso "nuova versione disponibile"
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

Nel filtro, "vari", "varie" e le persone con poche clip (meno di 4, modificabile dalle Impostazioni) finiscono nella categoria **Vari**. Sulla clip resta scritta la persona, senza "varie" davanti. Se l'etichetta ha più persone (es. "Spatalino Parenzo") la clip compare sotto la prima, come indicato in `persone.json`.

## Funzioni

Ricerca, filtri per persona, preferiti (★), **Recenti** e **Più usate** (cronologia salvata solo sul telefono, azzerabile dalle Impostazioni), durata su ogni clip, barra di avanzamento sulla clip in riproduzione, ripeti in loop (Impostazioni), pulsante "torna su".

## Rilasciare una nuova versione

Per far comparire l'avviso "Nuova versione disponibile" sul telefono, cambia lo stesso numero in tre posti:
`version.json`, `APP_VERSION` in `app.js` e `?v=` nelle due righe di `index.html`.
