(() => {
  const MAX_CHIPS = 10; // persone più frequenti mostrate come chip; le altre stanno nel menu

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
      (!activeTipo || c.tipo === activeTipo) &&
      (!q || norm(c.titolo).includes(q) || norm(c.tipo).includes(q))
    );

    playingBtn = null;
    grid.textContent = "";
    const frag = document.createDocumentFragment();
    for (const clip of list) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "clip";
      const t = document.createElement("span");
      t.className = "title";
      t.textContent = clip.titolo;
      const w = document.createElement("span");
      w.className = "who";
      w.textContent = clip.tipo;
      b.append(t, w);
      b.addEventListener("click", () => play(b, clip));
      if (audio.src && decodeURI(audio.src).endsWith(clip.file) && !audio.paused) {
        b.classList.add("playing");
        playingBtn = b;
      }
      frag.appendChild(b);
    }
    grid.appendChild(frag);
    emptyEl.hidden = list.length > 0;
    countEl.textContent = clips.length;
  }

  function buildChips() {
    const counts = new Map();
    for (const c of clips) counts.set(c.tipo, (counts.get(c.tipo) || 0) + 1);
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
        .map((e) => ({ titolo: e.titolo, tipo: e.tipo || "vari", file: e.file }));
      buildChips();
    })
    .catch(() => { errorEl.hidden = false; });
})();
