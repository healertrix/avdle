// The shared engine behind Cricketle and Footble: a full-screen ground with the quiz floating on it.
// Each game brings its question bank, its players, its scene and its rules (how a right, wrong or slow
// answer becomes runs, wickets, goals and saves, and what an answer is worth at each moment).
//
// Scenes: Cricketle uses a blocky 3D ground (js/cricket3d.js, three.js loaded only when it opens);
// Footble uses the dot-matrix stage below.
//
// Questions are known by a hash of their text (js/qbank.js): repeats are dropped as the bank loads,
// and a player never gets the same question twice until they've seen the whole pool.
(function () {
  "use strict";
  const QB = window.QB;

  // ---------- dot matrix (Footble) ----------
  function DotStage(canvas, opts = {}) {
    const VW = opts.vw || 180, VH = opts.vh || 100;
    const buf = document.createElement("canvas");
    const b = buf.getContext("2d", { willReadFrequently: true });
    const out = canvas.getContext("2d");
    const st = { VW, VH, ctx: b, cols: VW, rows: VH, cell: 4, bg: opts.bg || "#05070d", off: opts.off || "rgba(255,255,255,0.035)", top: 0, bottom: 0 };
    let cur = null, target = null;
    function fit() {
      const topR = (st.top * st.dpr) / st.cell, botR = (st.bottom * st.dpr) / st.cell;
      const availH = Math.max(st.rows * 0.34, st.rows - topR - botR);
      const scale = Math.min(st.cols / VW, (availH / VH) * 1.1);
      target = { scale, ox: (st.cols - VW * scale) / 2, oy: topR + (availH - VH * scale) / 2 };
      if (!cur) cur = { ...target };
    }
    function resize() {
      const r = canvas.getBoundingClientRect();
      st.dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(r.width * st.dpr));
      canvas.height = Math.max(1, Math.round(r.height * st.dpr));
      st.cell = (r.width < 520 ? 3.4 : r.width < 900 ? 4.4 : 5.2) * st.dpr;
      st.cols = Math.max(40, Math.floor(canvas.width / st.cell));
      st.rows = Math.max(30, Math.floor(canvas.height / st.cell));
      buf.width = st.cols;
      buf.height = st.rows;
      cur = null;
      fit();
    }
    function insets(top, bottom) {
      st.top = top;
      st.bottom = bottom;
      fit();
    }
    function begin(dt = 0) {
      const k = 1 - Math.exp(-dt * 5);
      for (const key of ["scale", "ox", "oy"]) cur[key] += (target[key] - cur[key]) * k;
      st.scale = cur.scale;
      st.x0 = -cur.ox / cur.scale - 2;
      st.x1 = (st.cols - cur.ox) / cur.scale + 2;
      st.y0 = -cur.oy / cur.scale - 2;
      st.y1 = (st.rows - cur.oy) / cur.scale + 2;
      b.setTransform(1, 0, 0, 1, 0, 0);
      b.clearRect(0, 0, st.cols, st.rows);
      b.setTransform(cur.scale, 0, 0, cur.scale, cur.ox, cur.oy);
      b.globalAlpha = 1;
      return b;
    }
    function present() {
      const { cols, rows, cell } = st;
      const px = b.getImageData(0, 0, cols, rows).data;
      out.fillStyle = st.bg;
      out.fillRect(0, 0, canvas.width, canvas.height);
      const ox = (canvas.width - cols * cell) / 2, oy = (canvas.height - rows * cell) / 2;
      const rad = cell * 0.42;
      out.fillStyle = st.off;
      for (let y = 0; y < rows; y++) for (let x = y & 1; x < cols; x += 2) out.fillRect(ox + x * cell + cell / 2 - 0.6, oy + y * cell + cell / 2 - 0.6, 1.2, 1.2);
      let last = "";
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
          const i = (y * cols + x) * 4;
          const a = px[i + 3];
          if (a < 40) continue;
          const c = `rgba(${px[i]},${px[i + 1]},${px[i + 2]},${(a / 255).toFixed(2)})`;
          if (c !== last) {
            out.fillStyle = c;
            last = c;
          }
          out.beginPath();
          out.arc(ox + x * cell + cell / 2, oy + y * cell + cell / 2, rad, 0, 6.2832);
          out.fill();
        }
    }
    Object.assign(st, { resize, begin, present, insets });
    resize();
    return st;
  }
  // wrap a dot-matrix scene so the engine can drive any scene the same way
  function dotScene(canvas, make, stageOpts) {
    const dots = DotStage(canvas, stageOpts || {});
    const s = make(dots);
    return {
      draw(dt) {
        dots.begin(dt);
        s.draw(dt);
        dots.present();
      },
      resize: () => dots.resize(),
      insets: (t, b) => dots.insets(t, b),
      setup: (...a) => s.setup && s.setup(...a),
      play: (o) => s.play(o),
    };
  }

  // ---------- helpers ----------
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const store = (ns) => ({
    get(k, d) {
      try {
        const v = localStorage.getItem(ns + "." + k);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(ns + "." + k, JSON.stringify(v));
      } catch {}
    },
  });
  const sentences = (text, n) => {
    const parts = String(text || "").replace(/\s*\([^()]*\)/g, "").match(/[^.!?]+[.!?]+(\s|$)/g) || [String(text || "")];
    return parts.slice(0, n).join("").replace(/\s+/g, " ").trim();
  };
  const wikiLink = (title) => `https://en.wikipedia.org/wiki/${encodeURIComponent(String(title).replace(/ /g, "_"))}`;
  const wikiSearch = (q) => `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`;
  const commons = (file, w = 360) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${w}`;
  const loadScript = (src) =>
    new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = res;
      s.onerror = rej;
      document.head.append(s);
    });
  const loadImg = (src) =>
    new Promise((res) => {
      const im = new Image();
      im.onload = () => res(src);
      im.onerror = () => res(null);
      im.src = src;
      setTimeout(() => res(null), 8000);
    });

  // Wikipedia summary for a player: the photo (if we don't have one) and the opening of the article
  const WIKI = new Map();
  function wiki(title) {
    if (WIKI.has(title)) return WIKI.get(title);
    const p = fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && { src: (j.thumbnail || j.originalimage || {}).source || null, extract: String(j.extract || ""), url: (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || wikiLink(title) })
      .catch(() => null);
    WIKI.set(title, p);
    p.then((v) => v || WIKI.delete(title));
    return p;
  }

  // ---------- a dropdown in the game's own style ----------
  // options: [[value, label, note?]]; keyboard: arrows, Home/End, Enter, Escape, type to jump
  function dropdown(label, options, value, onChange) {
    const wrap = el("div", "sq-dd");
    const btn = el("button", "sq-dd-btn");
    btn.type = "button";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", label);
    const text = el("span", "sq-dd-text");
    btn.append(text, el("i", "sq-dd-chev"));
    const list = el("ul", "sq-dd-list");
    list.setAttribute("role", "listbox");
    list.hidden = true;
    let cur = options.some((o) => o[0] === value) ? value : options[0][0];
    let active = 0;
    const items = options.map(([v, l, note], i) => {
      const li = el("li", "sq-dd-opt");
      li.setAttribute("role", "option");
      li.append(el("span", null, l));
      if (note) li.append(el("small", null, note));
      li.addEventListener("mousedown", (e) => e.preventDefault());
      li.addEventListener("click", () => choose(i));
      li.addEventListener("mousemove", () => focusItem(i));
      list.append(li);
      return li;
    });
    const sync = () => {
      const i = options.findIndex((o) => o[0] === cur);
      text.textContent = options[i][1];
      items.forEach((li, j) => li.setAttribute("aria-selected", j === i ? "true" : "false"));
    };
    const focusItem = (i) => {
      active = (i + items.length) % items.length;
      items.forEach((li, j) => li.classList.toggle("active", j === active));
      items[active].scrollIntoView({ block: "nearest" });
    };
    const openList = () => {
      list.hidden = false;
      wrap.classList.add("open");
      btn.setAttribute("aria-expanded", "true");
      focusItem(Math.max(0, options.findIndex((o) => o[0] === cur)));
      document.addEventListener("mousedown", outside, true);
    };
    const closeList = () => {
      list.hidden = true;
      wrap.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
      document.removeEventListener("mousedown", outside, true);
    };
    const outside = (e) => !wrap.contains(e.target) && closeList();
    function choose(i) {
      cur = options[i][0];
      sync();
      closeList();
      btn.focus();
      onChange(cur);
    }
    btn.addEventListener("click", () => (list.hidden ? openList() : closeList()));
    btn.addEventListener("keydown", (e) => {
      const k = e.key;
      if (list.hidden && ["ArrowDown", "ArrowUp", "Enter", " "].includes(k)) {
        e.preventDefault();
        return openList();
      }
      if (list.hidden) return;
      if (k === "ArrowDown") focusItem(active + 1);
      else if (k === "ArrowUp") focusItem(active - 1);
      else if (k === "Home") focusItem(0);
      else if (k === "End") focusItem(items.length - 1);
      else if (k === "Enter" || k === " ") choose(active);
      else if (k === "Escape" || k === "Tab") {
        if (k === "Escape") e.stopPropagation();
        return closeList();
      } else if (k.length === 1) {
        const j = options.findIndex((o, n) => n > active && o[1].toLowerCase().startsWith(k.toLowerCase()));
        const j0 = options.findIndex((o) => o[1].toLowerCase().startsWith(k.toLowerCase()));
        if (j >= 0 || j0 >= 0) focusItem(j >= 0 ? j : j0);
      } else return;
      e.preventDefault();
    });
    wrap.append(btn, list);
    sync();
    wrap.value = () => cur;
    return wrap;
  }

  // ---------- the confirm box (instead of the browser's) ----------
  function confirmBox(host, title, text, yes, no) {
    return new Promise((res) => {
      const wrap = el("div", "sq-modal");
      const box = el("div", "sq-modal-box");
      box.setAttribute("role", "alertdialog");
      box.setAttribute("aria-modal", "true");
      box.append(el("h3", null, title), el("p", null, text));
      const row = el("div", "sq-row");
      const b1 = el("button", "sq-btn", no);
      const b2 = el("button", "sq-btn danger", yes);
      b1.type = b2.type = "button";
      row.append(b1, b2);
      box.append(row);
      wrap.append(box);
      host.append(wrap);
      const done = (v) => {
        document.removeEventListener("keydown", onKey, true);
        wrap.remove();
        res(v);
      };
      const onKey = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          done(false);
        }
      };
      document.addEventListener("keydown", onKey, true);
      b1.addEventListener("click", () => done(false));
      b2.addEventListener("click", () => done(true));
      wrap.addEventListener("click", (e) => e.target === wrap && done(false));
      requestAnimationFrame(() => b1.focus());
    });
  }

  // ---------- the game ----------
  function create(cfg) {
    const root = document.getElementById(cfg.id);
    if (!root || !cfg.data) return null;
    const S = store(cfg.id);
    const SEEN = QB.seen(cfg.id + ".seenQ", 6000);

    // the bank: every question hashed once; repeats are dropped as they're added
    const bank = QB.bank();
    const QS = [];
    for (const [cat, diff, q, opts, why] of cfg.data.questions) {
      const id = bank.add(q);
      if (id) QS.push({ id, cat, diff, q, opts, why });
    }
    // players for "Who is this?": [name, wiki title, difficulty, photo file or null, team, woman]
    // picture sets: player photos ("Who is this?"), and any others the game brings (club logos, grounds)
    const PEOPLE = [];
    const SETS = [{ cat: "photo", q: "Who is this?", items: cfg.people || [] }, ...(cfg.picSets || [])];
    const POOL = {};
    for (const set of SETS) {
      const seenNames = new Set();
      POOL[set.cat] = [];
      for (const p of set.items) {
        if (!p.img && !p.wiki) continue;
        if (seenNames.has(p.name)) continue;
        seenNames.add(p.name);
        p.set = set.cat;
        POOL[set.cat].push(p);
        if (set.cat === "photo") PEOPLE.push(p);
        const id = bank.add(set.cat + " " + (p.img || p.wiki));
        if (id) QS.push({ id, cat: set.cat, diff: p.diff, person: p, q: set.q, fit: set.fit, why: set.why });
      }
    }

    // ---------- stage ----------
    root.classList.add("sq", "sq-" + cfg.id);
    root.innerHTML = `
      <div class="sq-stage"><canvas aria-hidden="true"></canvas></div>
      <header class="sq-top">
        <span class="sq-brand"><i aria-hidden="true">${cfg.icon}</i><b>${cfg.title}</b></span>
        <span class="sq-meta" data-meta></span>
        <span class="sq-score" data-score></span>
        <div class="sq-bug" data-bug hidden></div>
        <button class="sq-x" type="button" data-exit title="Back to Avdle">✕ <span>Exit</span></button>
      </header>
      <div class="sq-pop" data-pop aria-live="polite"></div>
      <div class="sq-panel" data-panel></div>`;
    const $ = (s) => root.querySelector(s);
    const canvas = $("canvas");
    const panel = $("[data-panel]");
    const top = $(".sq-top");
    let scene = null, sceneReady = null;
    const popEl = $("[data-pop]");
    let popTimer = 0;
    function pop(text, kind) {
      popEl.textContent = text;
      popEl.className = "sq-pop on " + (kind || "");
      clearTimeout(popTimer);
      popTimer = setTimeout(() => (popEl.className = "sq-pop"), 1500);
    }
    function ensureScene() {
      if (sceneReady) return sceneReady;
      sceneReady = (async () => {
        try {
          if (cfg.scene3d) {
            if (!window.THREE) await loadScript(cfg.three);
            scene = cfg.scene3d(canvas, { pop });
          } else scene = dotScene(canvas, cfg.scene, cfg.stage);
        } catch (e) {
          console.warn(cfg.id, "scene unavailable", e);
          // no WebGL: the quiz still works, with the results in words
          scene = { draw() {}, resize() {}, insets() {}, setup() {}, play: (o) => new Promise((r) => setTimeout(r, 400)) };
          root.classList.add("no-scene");
        }
        scene.resize();
        measure();
        return scene;
      })();
      return sceneReady;
    }
    let raf = 0, lastT = 0;
    function loop(t) {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - (lastT || t)) / 1000);
      lastT = t;
      if (scene) scene.draw(dt);
    }
    // keep the action in the space above the card
    function measure() {
      if (!scene) return;
      const h = root.clientHeight || 1;
      const card = panel.firstElementChild;
      const ch = card ? Math.min(card.getBoundingClientRect().height + 14, h * 0.7) : 0;
      scene.insets(top.getBoundingClientRect().height, ch);
    }
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(panel);
    const onResize = () => {
      if (scene) scene.resize();
      measure();
    };

    // ---------- game state ----------
    let G = null;
    let token = 0;
    const TIME = cfg.time || 20;
    function header() {
      const bug = $("[data-bug]");
      if (G && cfg.rules.scorebug) {
        const b = cfg.rules.scorebug(G.st);
        $("[data-meta]").textContent = "";
        $("[data-score]").textContent = "";
        bug.hidden = false;
        bug.replaceChildren();
        const main = el("div", "bug-main");
        main.append(el("span", "bug-team", b.team), el("span", "bug-score", b.score));
        const ov = el("span", "bug-overs", b.overs);
        if (b.of) ov.append(el("small", null, b.of));
        main.append(ov);
        if (b.rr) main.append(el("span", "bug-rr", b.rr));
        bug.append(main);
        const sub = el("div", "bug-sub");
        if (b.batters) {
          const bats = el("div", "bug-bats");
          for (const [name, line, on] of b.batters) {
            const x = el("span", "bug-bat" + (on ? " on" : ""));
            x.append(el("b", null, name), el("span", null, line));
            bats.append(x);
          }
          sub.append(bats);
        }
        if (b.bowler) {
          const bw = el("span", "bug-bat bug-bowler");
          bw.append(el("b", null, b.bowler[0]), el("span", null, b.bowler[1]));
          sub.append(bw);
        }
        const over = el("div", "bug-over");
        if (b.label) over.append(el("span", "bug-over-label", b.label));
        for (const [c, k] of b.balls) over.append(el("span", "bug-ball " + (k || ""), c));
        for (let i = b.balls.length; i < (b.slots || 0); i++) over.append(el("span", "bug-ball empty", ""));
        sub.append(over);
        bug.append(sub);
        return;
      }
      bug.hidden = true;
      $("[data-meta]").textContent = G ? cfg.rules.meta(G.st) : "";
      $("[data-score]").textContent = G ? cfg.rules.score(G.st) : "";
    }
    function setPanel(node) {
      panel.replaceChildren(node);
      panel.scrollTop = 0;
      requestAnimationFrame(measure);
    }

    function drawQ(noPhoto) {
      const cat = G.cat;
      // players: in the photos section the player picks the level; when mixed, mostly the famous ones
      // with the odd random pick to keep it fresh
      const lvl = POOL[cat] ? G.settings.playerLevel || "all" : Math.random() < 0.15 ? "all" : "1";
      const levelOk = (q) => !q.person || lvl === "all" || String(q.diff) === lvl;
      const inCat = (q) => (cat === "all" || q.cat === cat) && !(noPhoto && q.person) && levelOk(q);
      let pool = QS.filter((q) => inCat(q) && !G.used.has(q.id));
      let fresh = pool.filter((q) => !SEEN.has(q.id));
      if (!fresh.length) {
        const ids = new Set(pool.map((q) => q.id));
        SEEN.forget((id) => ids.has(id));
        fresh = pool;
      }
      if (!fresh.length) {
        G.used.clear();
        fresh = QS.filter(inCat);
      }
      if (!fresh.length) fresh = QS.filter((q) => !q.person);
      // mixed: about one in four is a photo, the rest written questions
      if (cat === "all" && !noPhoto) {
        const photos = fresh.filter((q) => q.person), written = fresh.filter((q) => !q.person);
        if (photos.length && written.length) fresh = Math.random() < 0.25 ? photos : written;
      }
      // gets harder as the game goes on (players keep the level chosen above)
      const want = fresh[0] && fresh[0].person ? fresh[0].diff : cfg.rules.difficulty(G.st);
      const near = fresh.filter((q) => Math.abs(q.diff - want) < 1);
      const q = pick(near.length >= 3 ? near : fresh);
      G.used.add(q.id);
      return q;
    }
    function optionsFor(q) {
      if (!q.person) return shuffle(q.opts.map((o, i) => ({ text: o, right: i === 0 })));
      // the wrong names: players from the same team (and of the same sex) where possible
      const p = q.person;
      const ALL = POOL[p.set] || PEOPLE;
      const same = ALL.filter((x) => x !== p && x.name !== p.name && x.f === p.f && (!p.team || x.team === p.team));
      const pool = same.length >= 3 ? same : ALL.filter((x) => x !== p && x.name !== p.name && x.f === p.f);
      const others = shuffle(pool.slice()).slice(0, 3);
      return shuffle([{ text: p.name, right: true }, ...others.map((x) => ({ text: x.name, right: false }))]);
    }

    // ---------- the start screen ----------
    function stepper(f, value, onChange) {
      const wrap = el("div", "sq-field");
      wrap.append(el("label", "sq-label", f.label));
      const row = el("div", "sq-stepper");
      const minus = el("button", "sq-step", "−");
      const plus = el("button", "sq-step", "+");
      const out = el("output", "sq-val");
      const input = el("input", "sq-input");
      input.type = "number";
      input.inputMode = "numeric";
      input.min = f.min;
      input.max = f.max;
      input.step = 1;
      input.setAttribute("aria-label", f.label);
      minus.type = plus.type = "button";
      let v = value;
      const show = () => {
        input.value = v;
        out.textContent = f.note ? f.note(v) : "";
        minus.disabled = v <= f.min;
        plus.disabled = v >= f.max;
        onChange(v);
      };
      const set = (n) => {
        v = Math.max(f.min, Math.min(f.max, Math.round(n) || f.min));
        show();
      };
      minus.addEventListener("click", () => set(v - (f.step || 1)));
      plus.addEventListener("click", () => set(v + (f.step || 1)));
      input.addEventListener("change", () => set(+input.value));
      row.append(minus, input, plus);
      wrap.append(row);
      if (f.presets) {
        const chips = el("div", "sq-presets");
        for (const [n, label] of f.presets) {
          const c = el("button", "sq-preset", label);
          c.type = "button";
          c.addEventListener("click", () => set(n));
          chips.append(c);
        }
        wrap.append(chips);
      }
      wrap.append(out);
      show();
      return wrap;
    }
    function showStart() {
      G = null;
      token++;
      header();
      if (scene) scene.setup(null);
      const box = el("div", "sq-card sq-start");
      const head = el("div", "sq-start-head");
      head.append(el("span", "sq-start-icon", cfg.icon), el("div"));
      head.lastChild.append(el("h2", "sq-h", cfg.title), el("p", "sq-lede", cfg.lede));
      box.append(head);

      // what to ask about: one dropdown, everything mixed by default
      const counts = {};
      for (const q of QS) counts[q.cat] = (counts[q.cat] || 0) + 1;
      const secWrap = el("div", "sq-field");
      secWrap.append(el("label", "sq-label", "Questions"));
      const settings = { ...cfg.rules.defaults, playerLevel: "1", ...S.get("settings", {}) };
      let cat = S.get("cat", "all");
      const secOpts = [["all", "Everything mixed", `${QS.length} questions`], ...cfg.cats.filter(([k]) => counts[k]).map(([k, label]) => [k, label, `${counts[k]}`])];
      if (!secOpts.some((o) => o[0] === cat)) cat = "all";
      const levelWrap = el("div", "sq-field");
      const sel = dropdown("Which questions", secOpts, cat, (v) => {
        cat = v;
        levelWrap.hidden = !POOL[v];
        requestAnimationFrame(measure);
      });
      secWrap.append(sel);
      box.append(secWrap);
      // which players, for the photos section
      if (cfg.peopleLevels) {
        const n = (d) => PEOPLE.filter((p) => d === "all" || String(p.diff) === d).length;
        levelWrap.append(el("label", "sq-label", cfg.levelLabel || "Players"));
        levelWrap.append(dropdown("Which players", cfg.peopleLevels.map(([v, l]) => [v, l, `${n(v)} players`]), settings.playerLevel, (v) => (settings.playerLevel = v)));
        levelWrap.hidden = !POOL[cat];
        box.append(levelWrap);
      }

      // the match: numbers the player picks
      const grid = el("div", "sq-fields");
      for (const f of cfg.rules.fields) {
        if (f.type === "select") {
          const w = el("div", "sq-field" + (f.wide ? " wide" : ""));
          w.append(el("label", "sq-label", f.label));
          w.append(dropdown(f.label, f.options, settings[f.key], (v) => (settings[f.key] = v)));
          grid.append(w);
        } else grid.append(stepper(f, +settings[f.key], (v) => (settings[f.key] = v)));
      }
      box.append(grid);

      const how = el("details", "sq-how");
      how.append(el("summary", null, cfg.howTitle || "How scoring works"));
      const ul = el("ul");
      for (const line of cfg.how) ul.append(el("li", null, line));
      how.append(ul);
      box.append(how);
      const best = S.get("best", null);
      if (best) box.append(el("p", "sq-best", `Your best: ${best}`));
      const go = el("button", "sq-btn primary big", cfg.goLabel);
      go.type = "button";
      go.addEventListener("click", () => {
        S.set("cat", cat);
        S.set("settings", settings);
        start({ ...settings }, cat);
      });
      box.append(go);
      setPanel(box);
    }

    function start(settings, cat) {
      G = { settings, cat, used: new Set(), st: cfg.rules.newState(settings), log: [] };
      next();
    }

    async function next() {
      const my = ++token;
      if (cfg.rules.over(G.st)) return finish();
      header();
      let q = drawQ();
      let photo = null;
      setPanel(el("div", "sq-card sq-loading", cfg.loading));
      // photo questions need the picture; if it won't load, ask something else
      for (let tries = 0; q.person && !photo && tries < 3; tries++) {
        const p = q.person;
        photo = p.img ? await loadImg(commons(p.img)) : await wiki(p.wiki).then((w) => w && w.src && loadImg(w.src));
        if (my !== token) return;
        if (!photo) q = drawQ(tries === 2);
      }
      if (q.person && !photo) q = drawQ(true);
      // warm up the next photo
      const peek = QS.find((x) => x.person && x.person.img && !G.used.has(x.id) && !SEEN.has(x.id));
      if (peek) loadImg(commons(peek.person.img));
      if (scene) scene.setup(G.st, q);
      ask(q, photo, my);
    }

    function ask(q, photo, my) {
      const opts = optionsFor(q);
      const card = el("div", "sq-card sq-ask");
      const catName = (cfg.cats.find((c) => c[0] === q.cat) || [0, "Mixed"])[1];
      const tag = el("div", "sq-tag");
      tag.append(el("span", null, cfg.rules.label(G.st)), el("span", null, catName), el("span", "sq-diff", "●".repeat(q.diff) + "○".repeat(3 - q.diff)));
      card.append(tag);
      const body = el("div", "sq-qbody");
      if (photo) {
        const fig = el("figure", "sq-photo" + (q.fit ? " " + q.fit : ""));
        const img = el("img");
        img.src = photo;
        img.alt = q.q;
        fig.append(img);
        body.append(fig);
      }
      body.append(el("h3", "sq-q", q.q));
      card.append(body);
      // the clock, split into scoring zones, with what an answer is worth right now
      const clock = el("div", "sq-clock");
      const bar = el("div", "sq-timer");
      const fill = el("i");
      bar.append(fill);
      const zones = el("div", "sq-zones");
      for (const [from, to, label] of cfg.rules.zones(q.diff)) {
        const a = Math.min(TIME, from), b2 = Math.min(TIME, to);
        if (b2 <= a) continue;
        const z = el("span", "sq-zone", label);
        z.style.left = `${(1 - b2 / TIME) * 100}%`;
        z.style.width = `${((b2 - a) / TIME) * 100}%`;
        zones.append(z);
      }
      bar.append(zones);
      const worth = el("span", "sq-worth");
      clock.append(bar, worth);
      card.append(clock);
      const grid = el("div", "sq-opts");
      const btns = opts.map((o, i) => {
        const b = el("button", "sq-opt");
        b.type = "button";
        b.append(el("b", null, "ABCD"[i]), el("span", null, o.text));
        b.addEventListener("click", () => answer(i));
        grid.append(b);
        return b;
      });
      card.append(grid);
      const after = el("div", "sq-after");
      card.append(after);
      setPanel(card);

      const t0 = performance.now();
      let done = false, lastWorth = "";
      const tick = () => {
        if (done || my !== token) return;
        const secs = (performance.now() - t0) / 1000;
        const left = Math.max(0, TIME - secs);
        fill.style.transform = `scaleX(${left / TIME})`;
        bar.classList.toggle("low", left < 5);
        const w = cfg.rules.worth(secs, q.diff);
        if (w.label !== lastWorth) {
          lastWorth = w.label;
          worth.textContent = w.label;
          worth.className = "sq-worth " + (w.cls || "");
        }
        if (left <= 0) return answer(-1);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      const onKey = (e) => {
        if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
        if (root.querySelector(".sq-modal")) return;
        const k = "abcd".indexOf(String(e.key).toLowerCase());
        const n = "1234".indexOf(e.key);
        const i = k >= 0 ? k : n;
        if (i >= 0 && !done) answer(i);
      };
      document.addEventListener("keydown", onKey);

      async function answer(i) {
        if (done || my !== token) return;
        done = true;
        document.removeEventListener("keydown", onKey);
        const secs = (performance.now() - t0) / 1000;
        const timeout = i < 0;
        const right = !timeout && opts[i].right;
        btns.forEach((b, j) => {
          b.disabled = true;
          if (opts[j].right) b.classList.add("right");
          else if (j === i) b.classList.add("wrong");
          else b.classList.add("dim");
        });
        SEEN.add(q.id);
        const res = { right, timeout, speed: Math.max(0, 1 - secs / TIME), secs, diff: q.diff };
        const out = cfg.rules.resolve(G.st, res);
        const answerText = q.person ? q.person.name : q.opts[0];
        G.log.push({ q, res, out, pickText: timeout ? "(no answer)" : opts[i].text, answer: answerText });
        header();
        clock.hidden = true;
        card.classList.add("answered");
        after.append(el("p", "sq-verdict " + (right ? "good" : "bad"), out.text));
        if (out.reason) after.append(el("p", "sq-reason", out.reason));
        const why = el("p", "sq-why", q.person ? (q.why ? q.why(q.person) : `That's ${q.person.name}.`) : q.why);
        after.append(why);
        const more = el("a", "sq-more", q.person ? `${q.person.name} on Wikipedia ↗` : `Read about "${answerText}" on Wikipedia ↗`);
        more.href = q.person ? wikiLink(q.person.wiki) : wikiSearch(answerText);
        more.target = "_blank";
        more.rel = "noopener";
        after.append(more);
        // a player: add the opening of their Wikipedia article
        if (q.person && q.person.wiki)
          wiki(q.person.wiki).then((w) => {
            if (w && w.extract && my === token) {
              why.textContent = `${q.why ? q.why(q.person) : `That's ${q.person.name}.`} ${sentences(w.extract, 2)}`;
              requestAnimationFrame(measure);
            }
          });
        const nextBtn = el("button", "sq-btn primary", cfg.rules.over(G.st) ? "See the scorecard" : cfg.nextLabel);
        nextBtn.type = "button";
        nextBtn.disabled = true;
        nextBtn.addEventListener("click", () => next());
        after.append(nextBtn);
        requestAnimationFrame(measure);
        await (scene ? scene.play(out.scene) : null);
        if (my !== token) return;
        nextBtn.disabled = false;
        if (!matchMedia("(pointer: coarse)").matches) nextBtn.focus({ preventScroll: true });
      }
    }

    function finish() {
      token++;
      const sum = cfg.rules.summary(G.st);
      const best = S.get("bestVal", null);
      const isBest = best == null || sum.value > best;
      if (isBest) {
        S.set("bestVal", sum.value);
        S.set("best", sum.short);
      }
      header();
      if (scene) scene.setup(null);
      const box = el("div", "sq-card sq-end");
      box.append(el("h2", "sq-h", sum.title));
      if (cfg.rules.scorecard) {
        box.append(cfg.rules.scorecard(G.st, el));
        if (isBest) box.append(el("p", "sq-best", "A new personal best!"));
      } else {
        box.append(el("p", "sq-big", sum.big));
        box.append(el("p", "sq-lede", sum.line + (isBest ? " A new personal best!" : "")));
        const strip = el("div", "sq-strip");
        G.log.forEach((l) => strip.append(el("span", "sq-ball " + l.out.kind, l.out.chip)));
        box.append(strip);
      }
      const list = el("ol", "sq-review");
      for (const l of G.log) {
        const li = el("li", l.res.right ? "good" : "bad");
        li.append(el("span", "sq-rq", l.q.person ? `${l.q.q} (${l.q.person.name})` : l.q.q));
        li.append(el("span", "sq-ra", l.res.right ? `✓ ${l.answer} · ${l.out.chipText || l.out.chip}` : `✗ ${l.pickText} · answer: ${l.answer}`));
        list.append(li);
      }
      const qs = el("details", "sq-how sq-qlist");
      qs.append(el("summary", null, `The questions (${G.log.filter((l) => l.res.right).length} of ${G.log.length} right)`), list);
      box.append(qs);
      const again = el("button", "sq-btn primary", "Play again");
      again.type = "button";
      const settings = G.settings, cat = G.cat;
      again.addEventListener("click", () => start({ ...settings }, cat));
      const menu = el("button", "sq-btn", "Change the match");
      menu.type = "button";
      menu.addEventListener("click", showStart);
      const row = el("div", "sq-row");
      row.append(again, menu);
      box.append(row);
      setPanel(box);
    }

    // ---------- open / close ----------
    async function open() {
      root.hidden = false;
      document.body.classList.add("sq-open");
      window.addEventListener("resize", onResize);
      showStart();
      await ensureScene();
      lastT = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    }
    function shut() {
      token++;
      G = null;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      root.hidden = true;
      document.body.classList.remove("sq-open");
    }
    async function close() {
      if (root.querySelector(".sq-modal")) return;
      if (G && !cfg.rules.over(G.st) && G.log.length) {
        const ok = await confirmBox(root, `Leave ${cfg.title.charAt(0) + cfg.title.slice(1).toLowerCase()}?`, cfg.leaveText || "This game ends here and won't count.", "Leave", "Keep playing");
        if (!ok) return;
      }
      shut();
    }
    $("[data-exit]").addEventListener("click", close);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !root.hidden && !root.querySelector(".sq-modal")) close();
    });
    for (const b of document.querySelectorAll(`[data-${cfg.id}]`))
      b.addEventListener("click", () => {
        b.closest("dialog")?.close();
        open();
      });
    return { open, close, count: QS.length };
  }

  window.SportsQuiz = { create, DotStage, pick, shuffle, commons };
})();
