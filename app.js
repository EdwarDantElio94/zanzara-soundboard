(() => {
  const APP_VERSION = "1.7.0"; // da tenere uguale a version.json e al ?v= in index.html
  const MAX_CHIPS = 24;        // categorie mostrate come chip; le eventuali altre stanno nel menu "Altri"
  const VARI = "Vari";
  const VIEW_RECENT = "@recenti"; // viste speciali, al posto di una categoria
  const VIEW_TOP = "@piu-usate";
  const VIEW_MAX = 30;            // quante clip mostrano "Recenti" e "Più usate"
  const isView = (v) => v === VIEW_RECENT || v === VIEW_TOP;

  const grid = document.getElementById("grid");
  const search = document.getElementById("search");
  const chipsBox = document.getElementById("chips");
  const stopBtn = document.getElementById("stop");
  const countEl = document.getElementById("count");
  const emptyEl = document.getElementById("empty");
  const errorEl = document.getElementById("error");
  const toTop = document.getElementById("to-top");

  let clips = [];
  const clipByFile = new Map();
  const btnMap = new Map(); // file -> bottone della clip attualmente a schermo
  let aliases = new Map();  // etichetta normalizzata -> persona (da persone.json)
  let activeTipo = "";      // "" = tutte, oppure categoria, oppure una vista speciale
  let showFav = false;      // filtro "Preferiti"
  let favChip = null;

  const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const fmtDur = (sec) => {
    const s = Math.max(1, Math.round(sec));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };

  // ---------- Impostazioni (salvate sul telefono) ----------
  const SET_KEY = "zanzara-impostazioni";
  const settings = { volume: 1, overlap: false, loop: false, minClips: 4, shareFormat: "ogg" };
  try {
    const s = JSON.parse(localStorage.getItem(SET_KEY) || "{}");
    if (typeof s.volume === "number" && s.volume >= 0 && s.volume <= 1) settings.volume = s.volume;
    if (typeof s.overlap === "boolean") settings.overlap = s.overlap;
    if (typeof s.loop === "boolean") settings.loop = s.loop;
    if (Number.isInteger(s.minClips) && s.minClips >= 2 && s.minClips <= 8) settings.minClips = s.minClips;
    if (s.shareFormat === "ogg" || s.shareFormat === "mp3") settings.shareFormat = s.shareFormat;
  } catch (e) { /* ignora */ }
  const saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { /* ignora */ } };

  // ---------- Preferiti ----------
  const FAV_KEY = "zanzara-preferiti";
  let favs = new Set();
  try { favs = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); } catch (e) { /* ignora */ }
  const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); } catch (e) { /* ignora */ } };
  const favCount = () => clips.filter((c) => favs.has(c.file)).length;
  const updateFavChip = () => { if (favChip) favChip.textContent = `★ Preferiti (${favCount()})`; };

  function toggleFav(clip, star) {
    if (favs.has(clip.file)) favs.delete(clip.file); else favs.add(clip.file);
    saveFavs();
    const on = favs.has(clip.file);
    star.classList.toggle("on", on);
    star.setAttribute("aria-pressed", String(on));
    star.textContent = on ? "★" : "☆";
    updateFavChip();
    if (showFav) render(); // toglie dalla vista la clip appena rimossa
  }

  // ---------- Cronologia (Recenti e Più usate), solo su questo telefono ----------
  const USE_KEY = "zanzara-uso";
  let usage = {}; // file -> { n: volte suonata, t: ultima volta }
  try {
    const u = JSON.parse(localStorage.getItem(USE_KEY) || "{}");
    if (u && typeof u === "object" && !Array.isArray(u)) usage = u;
  } catch (e) { /* ignora */ }
  const saveUsage = () => { try { localStorage.setItem(USE_KEY, JSON.stringify(usage)); } catch (e) { /* ignora */ } };
  function recordPlay(file) {
    const u = usage[file] || { n: 0, t: 0 };
    usage[file] = { n: u.n + 1, t: Date.now() };
    saveUsage();
  }

  // ---------- Riproduzione ----------
  const active = new Map(); // file -> Audio in riproduzione
  let raf = 0;

  // barra di avanzamento sulla clip che suona
  function tick() {
    for (const [file, a] of active) {
      const b = btnMap.get(file);
      if (!b) continue;
      const clip = clipByFile.get(file);
      const d = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : (clip && clip.durata) || 0;
      b.style.setProperty("--p", d ? Math.min(1, a.currentTime / d).toFixed(3) : "0");
    }
    raf = active.size ? requestAnimationFrame(tick) : 0;
  }
  const startTick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  function stopOne(file) {
    const a = active.get(file);
    if (a) {
      active.delete(file);
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
    const b = btnMap.get(file);
    if (b) {
      b.classList.remove("playing");
      b.style.removeProperty("--p");
    }
  }

  function stopAll() { [...active.keys()].forEach(stopOne); }

  function play(btn, clip) {
    // stessa clip premuta di nuovo: ferma
    if (active.has(clip.file)) { stopOne(clip.file); return; }
    if (!settings.overlap) stopAll();
    const a = new Audio(encodeURI(clip.file));
    a.volume = settings.volume;
    a.loop = settings.loop;
    active.set(clip.file, a);
    btn.classList.add("playing");
    btn.classList.remove("missing");
    btn.style.setProperty("--p", "0");
    a.addEventListener("ended", () => stopOne(clip.file));
    a.play().then(() => {
      if (active.get(clip.file) === a) recordPlay(clip.file);
    }).catch(() => {
      if (active.get(clip.file) !== a) return; // fermata dall'utente nel frattempo
      stopOne(clip.file);
      btn.classList.add("missing");
      btn.title = "File audio non trovato: " + clip.file;
    });
    startTick();
  }

  // ---------- Elenco clip ----------
  function render() {
    const q = norm(search.value.trim());
    let list = clips.filter((c) =>
      (!activeTipo || isView(activeTipo) || c.cat === activeTipo) &&
      (!showFav || favs.has(c.file)) &&
      (!q || norm(c.titolo).includes(q) || norm(c.label).includes(q) ||
             norm(c.cat).includes(q) || norm(c.tipo).includes(q))
    );
    if (activeTipo === VIEW_RECENT) {
      list = list.filter((c) => usage[c.file]).sort((a, b) => usage[b.file].t - usage[a.file].t).slice(0, VIEW_MAX);
    } else if (activeTipo === VIEW_TOP) {
      list = list.filter((c) => usage[c.file])
        .sort((a, b) => usage[b.file].n - usage[a.file].n || usage[b.file].t - usage[a.file].t).slice(0, VIEW_MAX);
    }

    grid.textContent = "";
    btnMap.clear();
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
      const meta = document.createElement("span");
      meta.className = "meta";
      const w = document.createElement("span");
      w.className = "who";
      w.textContent = clip.label;
      meta.appendChild(w);
      if (clip.durata) {
        const d = document.createElement("span");
        d.className = "dur";
        d.textContent = fmtDur(clip.durata);
        meta.appendChild(d);
      }
      b.append(t, meta);
      b.addEventListener("click", () => play(b, clip));
      if (active.has(clip.file)) b.classList.add("playing");
      btnMap.set(clip.file, b);

      const sh = document.createElement("button");
      sh.type = "button";
      sh.className = "share";
      sh.title = "Condividi";
      sh.setAttribute("aria-label", "Condividi " + clip.titolo);
      sh.textContent = "⤴";
      sh.addEventListener("click", () => share(clip));

      const star = document.createElement("button");
      star.type = "button";
      star.className = "star";
      const isFav = favs.has(clip.file);
      star.classList.toggle("on", isFav);
      star.setAttribute("aria-pressed", String(isFav));
      star.setAttribute("aria-label", "Preferito: " + clip.titolo);
      star.title = "Preferito";
      star.textContent = isFav ? "★" : "☆";
      star.addEventListener("click", () => toggleFav(clip, star));

      wrap.append(b, star, sh);
      frag.appendChild(wrap);
    }
    grid.appendChild(frag);
    if (active.size) startTick();

    let msg = "Nessuna clip trovata.";
    if (showFav && !favs.size) msg = "Nessun preferito: tocca la stella su una clip per aggiungerla.";
    else if (isView(activeTipo) && !Object.keys(usage).length) msg = "Ancora nessuna clip suonata: appariranno qui.";
    emptyEl.textContent = msg;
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

    // Mobile: foglio di condivisione di sistema con il solo FILE audio (WhatsApp, Telegram, ...),
    // senza testo, così sotto l'audio non compare nessuna didascalia.
    if (navigator.canShare && navigator.share) {
      try {
        const ogg = clip.ogg && { path: clip.ogg, type: "audio/ogg" };
        const mp3 = { path: clip.file, type: "audio/mpeg" };
        const candidates = (settings.shareFormat === "mp3" ? [mp3, ogg] : [ogg, mp3]).filter(Boolean);
        for (const cand of candidates) {
          const res = await fetch(encodeURI(cand.path));
          if (!res.ok) continue;
          const blob = await res.blob();
          const file = new File([blob], cand.path.split("/").pop(), { type: cand.type });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file] });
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
    dlgTg.href = "https://t.me/share/url?url=" + encodeURIComponent(url); // solo link, senza testo
    const dl = (settings.shareFormat === "mp3" ? clip.file : clip.ogg) || clip.ogg || clip.file;
    dlgFile.href = encodeURI(dl);
    dlgFile.setAttribute("download", dl.split("/").pop());
    dlgCopy.textContent = "Copia link";
    dlgCopy.onclick = async () => {
      try { await navigator.clipboard.writeText(url); dlgCopy.textContent = "Copiato ✓"; }
      catch { window.prompt("Copia il link:", url); }
    };
    openDialog(dlg);
  }

  function openDialog(d) { if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
  function closeDialog(d) { if (d.close) d.close(); else d.removeAttribute("open"); }
  dlgClose.addEventListener("click", () => closeDialog(dlg));
  dlg.addEventListener("click", (e) => { if (e.target === dlg) closeDialog(dlg); });

  // Link condiviso (?c=audio/nome.mp3): evidenzia la clip (l'audio parte solo al tocco, regola dei browser)
  function highlightShared() {
    const wanted = new URLSearchParams(location.search).get("c");
    if (!wanted) return;
    const wrap = [...grid.children].find((w) => w.dataset.file === wanted);
    if (!wrap) return;
    wrap.classList.add("shared");
    wrap.scrollIntoView({ block: "center" });
  }

  // ---------- Categorie ----------
  // Etichetta mostrata sulla clip: senza "vari/varie" davanti al nome e senza "?" finale.
  const isGeneric = (t) => /^varie?$/i.test(t.trim());
  const cleanLabel = (t) => cap(t.trim().replace(/^varie?\s+/i, "").replace(/\s*\?+\s*$/, "").trim());

  // Persona per il filtro: se l'etichetta ha più persone ("Spatalino Parenzo") vale la prima,
  // come indicato in persone.json. Le persone con poche clip finiscono in "Vari".
  function assignCategories() {
    const spelling = new Map(); // chiave -> Map(grafia -> n)
    const counts = new Map();   // chiave -> n clip
    for (const c of clips) {
      const generic = isGeneric(c.tipo);
      c.label = generic ? VARI : cleanLabel(c.tipo);
      const persona = generic ? "" : (aliases.get(norm(c.label)) || c.label);
      c.key = norm(persona).trim();
      if (!c.key) continue;
      counts.set(c.key, (counts.get(c.key) || 0) + 1);
      const sp = spelling.get(c.key) || new Map();
      sp.set(persona, (sp.get(persona) || 0) + 1);
      spelling.set(c.key, sp);
    }
    const nameOf = (key) => cap([...spelling.get(key).entries()].sort((a, b) => b[1] - a[1])[0][0]);
    for (const c of clips) {
      c.cat = (!c.key || counts.get(c.key) < settings.minClips) ? VARI : nameOf(c.key);
    }
  }

  function buildChips(keep) {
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
    favChip.setAttribute("aria-pressed", String(showFav));
    favChip.addEventListener("click", () => {
      showFav = !showFav;
      favChip.setAttribute("aria-pressed", String(showFav));
      render();
    });
    chipsBox.appendChild(favChip);
    updateFavChip();

    mk("Recenti", VIEW_RECENT);
    mk("Più usate", VIEW_TOP);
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
    setTipo(keep && (counts.has(keep) || isView(keep)) ? keep : "");
  }

  // ---------- Aggiornamenti ----------
  const updateBar = document.getElementById("update-bar");
  const updateNow = document.getElementById("update-now");
  let lastCheck = 0;
  let newVersion = null;

  async function fetchRemoteVersion() {
    try {
      const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return null;
      const v = (await r.json()).version;
      return typeof v === "string" ? v : null;
    } catch (e) { return null; }
  }

  async function checkUpdate() {
    lastCheck = Date.now();
    const v = await fetchRemoteVersion();
    if (v === null) return { state: "error" };
    if (v !== APP_VERSION) {
      newVersion = v;
      updateBar.hidden = false;
      return { state: "new", version: v };
    }
    newVersion = null;
    updateBar.hidden = true;
    return { state: "ok" };
  }

  async function applyUpdate() {
    try {
      if (navigator.serviceWorker) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (e) { /* ricarica comunque */ }
    location.reload();
  }

  updateNow.addEventListener("click", applyUpdate);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - lastCheck > 30000) checkUpdate();
  });

  // ---------- Finestra impostazioni ----------
  const setDlg = document.getElementById("settings-dialog");
  const setVolume = document.getElementById("set-volume");
  const setVolumeOut = document.getElementById("set-volume-out");
  const setVolumeNote = document.getElementById("set-volume-note");
  const setOverlap = document.getElementById("set-overlap");
  const setLoop = document.getElementById("set-loop");
  const setVari = document.getElementById("set-vari");
  const setFormat = document.getElementById("set-format");
  const setClearFav = document.getElementById("set-clear-fav");
  const setClearUse = document.getElementById("set-clear-use");
  const setUpdate = document.getElementById("set-update");
  const setUpdateStatus = document.getElementById("set-update-status");

  document.getElementById("app-version").textContent = APP_VERSION;
  if (/iP(hone|ad|od)/.test(navigator.userAgent)) setVolumeNote.hidden = false;
  for (let n = 2; n <= 8; n++) setVari.add(new Option(`${n} clip`, String(n)));

  function syncSettingsUI() {
    setVolume.value = String(Math.round(settings.volume * 100));
    setVolumeOut.textContent = Math.round(settings.volume * 100) + "%";
    setOverlap.checked = settings.overlap;
    setLoop.checked = settings.loop;
    setVari.value = String(settings.minClips);
    setFormat.value = settings.shareFormat;
    setUpdate.textContent = newVersion ? "Aggiorna ora" : "Controlla aggiornamenti";
    setUpdateStatus.textContent = newVersion ? `Nuova versione ${newVersion} disponibile.` : "";
  }

  document.getElementById("settings-btn").addEventListener("click", () => { syncSettingsUI(); openDialog(setDlg); });
  document.getElementById("set-close").addEventListener("click", () => closeDialog(setDlg));
  setDlg.addEventListener("click", (e) => { if (e.target === setDlg) closeDialog(setDlg); });

  setVolume.addEventListener("input", () => {
    settings.volume = Number(setVolume.value) / 100;
    setVolumeOut.textContent = setVolume.value + "%";
    active.forEach((a) => { a.volume = settings.volume; });
    saveSettings();
  });
  setOverlap.addEventListener("change", () => { settings.overlap = setOverlap.checked; saveSettings(); });
  setLoop.addEventListener("change", () => {
    settings.loop = setLoop.checked;
    active.forEach((a) => { a.loop = settings.loop; });
    saveSettings();
  });
  setFormat.addEventListener("change", () => { settings.shareFormat = setFormat.value; saveSettings(); });
  setVari.addEventListener("change", () => {
    settings.minClips = Number(setVari.value);
    saveSettings();
    assignCategories();
    buildChips(activeTipo);
  });
  setClearFav.addEventListener("click", () => {
    if (!favs.size || !window.confirm("Togliere tutti i preferiti?")) return;
    favs.clear();
    saveFavs();
    updateFavChip();
    render();
  });
  setClearUse.addEventListener("click", () => {
    if (!Object.keys(usage).length || !window.confirm("Cancellare la cronologia di Recenti e Più usate?")) return;
    usage = {};
    saveUsage();
    render();
  });
  setUpdate.addEventListener("click", async () => {
    if (newVersion) { applyUpdate(); return; }
    setUpdateStatus.textContent = "Controllo…";
    const r = await checkUpdate();
    if (r.state === "new") { syncSettingsUI(); }
    else if (r.state === "ok") { setUpdateStatus.textContent = "Sei aggiornato."; }
    else { setUpdateStatus.textContent = "Impossibile controllare: sei offline?"; }
  });

  // ---------- Torna su ----------
  let scrollQueued = false;
  window.addEventListener("scroll", () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; toTop.hidden = window.scrollY < 700; });
  }, { passive: true });
  toTop.addEventListener("click", () => {
    const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
  });

  // ---------- Avvio ----------
  search.addEventListener("input", render);
  stopBtn.addEventListener("click", stopAll);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") stopAll(); });

  const getJson = (url, fallback) =>
    fetch(url, { cache: "no-cache" })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(() => fallback);

  Promise.all([getJson("catalog.json", null), getJson("persone.json", {})])
    .then(([data, persone]) => {
      if (!Array.isArray(data)) throw new Error("catalogo");
      aliases = new Map(Object.entries(persone || {}).filter(([k]) => !k.startsWith("_"))
        .map(([k, v]) => [norm(k.trim()), String(v)]));
      clips = data
        .filter((e) => e && e.file && e.titolo)
        .map((e) => ({
          titolo: e.titolo, tipo: e.tipo || "vari", file: e.file, ogg: e.ogg || "",
          durata: typeof e.durata === "number" && e.durata > 0 ? e.durata : 0,
        }));
      clips.forEach((c) => clipByFile.set(c.file, c));
      assignCategories();
      buildChips();
      highlightShared();
    })
    .catch(() => { errorEl.hidden = false; });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
  window.addEventListener("load", () => setTimeout(checkUpdate, 1500));
})();
