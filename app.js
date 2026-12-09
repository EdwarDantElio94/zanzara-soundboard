(() => {
  const MAX_CHIPS = 20; // categorie mostrate come chip; le eventuali altre stanno nel menu "Altri"
  const MIN_CLIPS = 4;  // le persone con meno clip di così finiscono nella categoria "Vari"
  const VARI = "Vari";

  const grid = document.getElementById("grid");
  const search = document.getElementById("search");
  const chipsBox = document.getElementById("chips");
  const stopBtn = document.getElementById("stop");
  const countEl = document.getElementById("count");
  const emptyEl = document.getElementById("empty");
  const errorEl = document.getElementById("error");

  const audio = new Audio();
  let clips = [];
  let activeTipo = "";   // "" = tutte
  let playingBtn = null;
  let showFav = false;   // filtro "Preferiti"
  let favChip = null;

  // Preferiti: salvati sul telefono (localStorage), con riserva se non disponibile
  const FAV_KEY = "zanzara-preferiti";
  let favs = new Set();
  try { favs = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); } catch (e) { /* ignora */ }
  const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); } catch (e) { /* ignora */ } };
  const favCount = () => clips.filter((c) => favs.has(c.file)).length;
  const updateFavChip = () => { if (favChip) favChip.textContent = `\u2605 Preferiti (${favCount()})`; };

  function toggleFav(clip, star) {
    if (favs.has(clip.file)) favs.delete(clip.file); else favs.add(clip.file);
    saveFavs();
    const on = favs.has(clip.file);
    star.classList.toggle("on", on);
    star.setAttribute("aria-pressed", String(on));
    star.textContent = on ? "\u2605" : "\u2606";
    updateFavChip();
    if (showFav) render(); // toglie dalla vista la clip appena rimossa
  }

  const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  function stopAll() {
    audio.pause();
    audio.currentTime = 0;
    if (playingBtn) playingBtn.classList.remove("playing");
    playingBtn = null;
  }

  function play(btn, clip) {
    // stesso bottone premuto di nuovo: ferma
    if (playingBtn === btn) { stopAll(); return; }
    stopAll();
    audio.src = encodeURI(clip.file);
    playingBtn = btn;
    btn.classList.add("playing");
    btn.classList.remove("missing");
    audio.play().catch(() => {
      btn.classList.remove("playing");
      btn.classList.add("missing");
      btn.title = "File audio non trovato: " + clip.file;
      playingBtn = null;
    });
  }

  audio.addEventListener("ended", () => {
    if (playingBtn) playingBtn.classList.remove("playing");
    playingBtn = null;
  });

  function render() {
    const q = norm(search.value.trim());
    const list = clips.filter((c) =>
      (!activeTipo || c.cat === activeTipo) &&
      (!showFav || favs.has(c.file)) &&
      (!q || norm(c.titolo).includes(q) || norm(c.tipo).includes(q))
    );

    playingBtn = null;
    grid.textContent = "";
    const frag = document.createDocumentFragment();
    for (const clip of list) {
      const wrap = document.createElement("div");
      wrap.className = "clip-wrap";
      wrap.dataset.file = clip.file;

      const b = document.createElement("button");
      b.type = "button";
      b.className = "clip";
      const t = document.createElement("span");
      t.className = "title";
      t.textContent = clip.titolo;
      const w = document.createElement("span");
      w.className = "who";
      w.textContent = clip.label;
      b.append(t, w);
      b.addEventListener("click", () => play(b, clip));
      if (audio.src && decodeURI(audio.src).endsWith(clip.file) && !audio.paused) {
        b.classList.add("playing");
        playingBtn = b;
      }

      const sh = document.createElement("button");
      sh.type = "button";
      sh.className = "share";
      sh.title = "Condividi";
      sh.setAttribute("aria-label", "Condividi " + clip.titolo);
      sh.textContent = "\u2934";
      sh.addEventListener("click", () => share(clip));

      const star = document.createElement("button");
      star.type = "button";
      star.className = "star";
      const isFav = favs.has(clip.file);
      star.classList.toggle("on", isFav);
      star.setAttribute("aria-pressed", String(isFav));
      star.setAttribute("aria-label", "Preferito: " + clip.titolo);
      star.title = "Preferito";
      star.textContent = isFav ? "\u2605" : "\u2606";
      star.addEventListener("click", () => toggleFav(clip, star));

      wrap.append(b, star, sh);
      frag.appendChild(wrap);
    }
    grid.appendChild(frag);
    emptyEl.textContent = showFav && !favs.size
      ? "Nessun preferito: tocca la stella su una clip per aggiungerla."
      : "Nessuna clip trovata.";
    emptyEl.hidden = list.length > 0;
    countEl.textContent = clips.length;
  }

  // ---------- Condivisione ----------
  const dlg = document.getElementById("share-dialog");
  const dlgTitle = document.getElementById("share-title");
  const dlgWa = document.getElementById("share-wa");
  const dlgTg = document.getElementById("share-tg");
  const dlgCopy = document.getElementById("share-copy");
  const dlgFile = document.getElementById("share-file");
  const dlgClose = document.getElementById("share-close");

  function clipUrl(clip) {
    const base = location.origin + location.pathname;
    return base + "?c=" + encodeURIComponent(clip.file);
  }

  async function share(clip) {
    const url = clipUrl(clip);
    const text = `${clip.titolo} (${clip.label}) - La Zanzara`;

    // Mobile: foglio di condivisione di sistema con il FILE audio (WhatsApp, Telegram, ...)
    if (navigator.canShare && navigator.share) {
      try {
        const candidates = [
          clip.ogg && { path: clip.ogg, type: "audio/ogg" },
          { path: clip.file, type: "audio/mpeg" },
        ].filter(Boolean);
        for (const cand of candidates) {
          const res = await fetch(encodeURI(cand.path));
          if (!res.ok) continue;
          const blob = await res.blob();
          const file = new File([blob], cand.path.split("/").pop(), { type: cand.type });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: clip.titolo, text });
            return;
          }
        }
      } catch (e) {
        if (e && e.name === "AbortError") return; // l'utente ha annullato
      }
      // niente file: prova almeno col link
      try { await navigator.share({ title: clip.titolo, text, url }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    openShareDialog(clip, text, url);
  }

  function openShareDialog(clip, text, url) {
    dlgTitle.textContent = clip.titolo;
    dlgWa.href = "https://wa.me/?text=" + encodeURIComponent(text + "\n" + url);
    dlgTg.href = "https://t.me/share/url?url=" + encodeURIComponent(url) + "&text=" + encodeURIComponent(text);
    const dl = clip.ogg || clip.file;
    dlgFile.href = encodeURI(dl);
    dlgFile.setAttribute("download", dl.split("/").pop());
    dlgCopy.textContent = "Copia link";
    dlgCopy.onclick = async () => {
      try { await navigator.clipboard.writeText(url); dlgCopy.textContent = "Copiato \u2713"; }
      catch { window.prompt("Copia il link:", url); }
    };
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  }

  dlgClose.addEventListener("click", () => dlg.close ? dlg.close() : dlg.removeAttribute("open"));
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  // Link condiviso (?c=audio/nome.mp3): evidenzia la clip (l'audio parte solo al tocco, regola dei browser)
  function highlightShared() {
    const wanted = new URLSearchParams(location.search).get("c");
    if (!wanted) return;
    const wrap = [...grid.children].find((w) => w.dataset.file === wanted);
    if (!wrap) return;
    wrap.classList.add("shared");
    wrap.scrollIntoView({ block: "center" });
  }

  // Categoria per il filtro: "vari"/"varie" e le persone con poche clip vanno in "Vari".
  // Sulla clip resta comunque scritta la persona originale.
  function assignCategories() {
    const isVari = (t) => /^varie?$/.test(norm(t.trim()));
    const counts = new Map();
    for (const c of clips) if (!isVari(c.tipo)) counts.set(c.tipo, (counts.get(c.tipo) || 0) + 1);
    for (const c of clips) {
      const generic = isVari(c.tipo) || counts.get(c.tipo) < MIN_CLIPS;
      c.cat = generic ? VARI : c.tipo;
      c.label = isVari(c.tipo) ? VARI : c.tipo;
    }
  }

  function buildChips() {
    const counts = new Map();
    for (const c of clips) counts.set(c.cat, (counts.get(c.cat) || 0) + 1);
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "it"));
    const top = sorted.slice(0, MAX_CHIPS).map(([t]) => t);
    const rest = sorted.slice(MAX_CHIPS).map(([t]) => t).sort((a, b) => a.localeCompare(b, "it"));

    chipsBox.textContent = "";
    const chips = [];

    const mk = (label, value) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = label;
      b.addEventListener("click", () => setTipo(value));
      b.dataset.value = value;
      chipsBox.appendChild(b);
      chips.push(b);
    };

    favChip = document.createElement("button");
    favChip.type = "button";
    favChip.className = "chip fav";
    favChip.setAttribute("aria-pressed", "false");
    favChip.addEventListener("click", () => {
      showFav = !showFav;
      favChip.setAttribute("aria-pressed", String(showFav));
      render();
    });
    chipsBox.appendChild(favChip);
    updateFavChip();

    mk("Tutti", "");
    top.forEach((t) => mk(`${t} (${counts.get(t)})`, t));

    let sel = null;
    if (rest.length) {
      sel = document.createElement("select");
      sel.className = "chip";
      sel.setAttribute("aria-label", "Altre persone");
      sel.add(new Option("Altri…", ""));
      rest.forEach((t) => sel.add(new Option(`${t} (${counts.get(t)})`, t)));
      sel.addEventListener("change", () => setTipo(sel.value));
      chipsBox.appendChild(sel);
    }

    function setTipo(value) {
      activeTipo = value;
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.value === value)));
      if (sel) sel.value = rest.includes(value) ? value : "";
      render();
    }
    setTipo("");
  }

  search.addEventListener("input", render);
  stopBtn.addEventListener("click", stopAll);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") stopAll(); });

  fetch("catalog.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => {
      clips = data
        .filter((e) => e && e.file && e.titolo)
        .map((e) => ({ titolo: e.titolo, tipo: e.tipo || "vari", file: e.file, ogg: e.ogg || "" }));
      assignCategories();
      buildChips();
      highlightShared();
    })
    .catch(() => { errorEl.hidden = false; });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
