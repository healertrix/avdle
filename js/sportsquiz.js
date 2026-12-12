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

  // ---------- sound: short made-up stings (no files), muted by the same switch as Crorepati ----------
  const SFX = (() => {
    const KEY = "longshot.settings";
    let ac = null, noiseBuf = null;
    const on = () => {
      try {
        return JSON.parse(localStorage.getItem(KEY) || "{}").sound === true;
      } catch {
        return true;
      }
    };
    const setOn = (v) => {
      try {
        const s = JSON.parse(localStorage.getItem(KEY) || "{}");
        s.sound = !!v;
        localStorage.setItem(KEY, JSON.stringify(s));
      } catch {}
    };
    function ctx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ac) ac = new AC();
      if (ac.state !== "running") ac.resume().catch(() => {});
      return ac;
    }
    function tone(a, f, t, dur, type, vol, f2) {
      const o = a.createOscillator(), g = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    // a crowd: filtered noise that swells and dies away
    function crowd(a, t, dur, vol, freq) {
      if (!noiseBuf) {
        noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = noiseBuf;
      s.loop = true;
      f.type = "bandpass";
      f.frequency.value = freq;
      f.Q.value = 0.7;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(a.destination);
      s.start(t);
      s.stop(t + dur + 0.05);
    }
    function play(kind) {
      if (!on()) return;
      const a = ctx();
      if (!a) return;
      const t = a.currentTime + 0.01;
      if (kind === "right") {
        tone(a, 784, t, 0.14, "triangle", 0.22);
        tone(a, 1175, t + 0.1, 0.3, "triangle", 0.2);
        crowd(a, t + 0.15, 1.8, 0.22, 1100);
      } else if (kind === "wrong") {
        tone(a, 196, t, 0.35, "square", 0.06, 130);
        crowd(a, t + 0.1, 1.1, 0.12, 420);
      } else if (kind === "tap") tone(a, 520, t, 0.06, "sine", 0.08);
    }
    return { on, setOn, play, wake: ctx };
  })();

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
        <button class="sq-x sq-snd" type="button" data-snd></button>
        <button class="sq-x" type="button" data-exit title="Back to Avdle">✕ <span>Exit</span></button>
      </header>
      <div class="sq-pop" data-pop aria-live="polite"></div>
      <div class="sq-panel" data-panel></div>`;
    const $ = (s) => root.querySelector(s);
    const canvas = $("canvas");
    const panel = $("[data-panel]");
    const top = $(".sq-top");
    const sndBtn = $("[data-snd]");
    const paintSnd = () => {
      const on = SFX.on();
      sndBtn.innerHTML = on
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
      sndBtn.setAttribute("aria-pressed", String(on));
      sndBtn.setAttribute("aria-label", on ? "Sound on (tap to mute)" : "Sound off (tap to turn on)");
      sndBtn.title = on ? "Mute" : "Sound on";
    };
    sndBtn.addEventListener("click", () => {
      SFX.setOn(!SFX.on());
      paintSnd();
      if (SFX.on()) SFX.play("tap");
    });
    paintSnd();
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
      // in a room everyone gets the same written questions, in the same order
      if (G.room) {
        const q = G.room.order[G.room.k++ % G.room.order.length];
        G.used.add(q.id);
        return q;
      }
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
      // endless: the same game, but when the match ends a new one starts and the tally keeps going
      const inf = el("button", "sq-btn big sq-inf", "∞ Endless");
      inf.type = "button";
      inf.title = "Never ends: a new match starts whenever one finishes. Stop when you like.";
      inf.addEventListener("click", () => {
        S.set("cat", cat);
        S.set("settings", settings);
        start({ ...settings }, cat, { endless: true });
      });
      const goRow = el("div", "sq-row sq-go-row");
      goRow.append(go, inf);
      box.append(goRow);
      const fr = el("button", "sq-btn sq-friends", "👥 Play with friends");
      fr.type = "button";
      fr.addEventListener("click", () => {
        S.set("cat", cat);
        S.set("settings", settings);
        showRoomJoin();
      });
      box.append(fr);
      setPanel(box);
    }

    function start(settings, cat, o = {}) {
      G = { settings, cat, used: new Set(), st: cfg.rules.newState(settings), log: [], endless: !!o.endless, surprise: o.surprise || null, sets: 1, room: o.room || null };
      paintBoard();
      next();
    }
    // the label over each question: endless and Surprise me say so
    const qLabel = () => (G.surprise ? `🎲 Surprise · question ${G.surprise.n}` : G.endless ? `∞ ${cfg.rules.label(G.st)}${G.sets > 1 ? ` · ${cfg.setWord || "game"} ${G.sets}` : ""}` : cfg.rules.label(G.st));

    async function next() {
      const my = ++token;
      if (!G.surprise && cfg.rules.over(G.st)) {
        if (!G.endless) return finish();
        // endless: a fresh match, same settings; the questions so far stay in the log
        G.sets++;
        G.st = cfg.rules.newState(G.settings);
        pop(`∞ ${(cfg.setWord || "game").toUpperCase()} ${G.sets}`, "big");
      }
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
      tag.append(el("span", null, qLabel()), el("span", null, catName), el("span", "sq-diff", "●".repeat(q.diff) + "○".repeat(3 - q.diff)));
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
        SFX.play(right ? "right" : "wrong");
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
        if (G.room) roomProgress();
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
        const sur = G.surprise;
        const lastOne = !sur && !G.endless && cfg.rules.over(G.st);
        const nextBtn = el("button", "sq-btn primary", sur ? "Next surprise 🎲" : lastOne ? "See the scorecard" : G.endless && cfg.rules.over(G.st) ? `Next ${cfg.setWord || "game"} →` : cfg.nextLabel);
        nextBtn.type = "button";
        // Next works straight away: the new question cuts the replay short (scene.setup ends it)
        nextBtn.addEventListener("click", () => {
          if (!sur) return next();
          shut();
          sur.onNext();
        });
        if (sur || G.endless) {
          const stop = el("button", "sq-btn", sur ? "Back home" : "Stop here");
          stop.type = "button";
          stop.addEventListener("click", () => {
            if (!sur) return finish();
            shut();
            sur.onStop();
          });
          const r = el("div", "sq-row sq-next-row");
          r.append(stop, nextBtn);
          after.append(r);
        } else after.append(nextBtn);
        requestAnimationFrame(measure);
        if (!matchMedia("(pointer: coarse)").matches) nextBtn.focus({ preventScroll: true });
        await (scene ? scene.play(out.scene) : null);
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
      if (window.Profile && G.log.length && !G.room) window.Profile.record(cfg.id, sum.value, sum.short);
      header();
      if (scene) scene.setup(null);
      const box = el("div", "sq-card sq-end");
      if (G.endless) {
        const right = G.log.filter((l) => l.res.right).length;
        box.append(el("p", "sq-endless", `∞ Endless · ${G.log.length} question${G.log.length === 1 ? "" : "s"}, ${right} right${G.sets > 1 ? ` · ${G.sets} ${cfg.setWords || "games"}` : ""}`));
      }
      box.append(el("h2", "sq-h", sum.title));
      const roomBox = G.room ? box : null;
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
      const settings = G.settings, cat = G.cat, endless = G.endless;
      again.addEventListener("click", () => start({ ...settings }, cat, { endless }));
      const menu = el("button", "sq-btn", "Change the match");
      menu.type = "button";
      menu.addEventListener("click", showStart);
      if (roomBox) {
        setPanel(box);
        return roomFinished(box);
      }
      const row = el("div", "sq-row");
      row.append(again, menu);
      box.append(row);
      setPanel(box);
    }

    // ---------- play with friends: a party room on the server (server/kbc-rooms.js) ----------
    // Everyone gets the same questions (from the room's seed) and plays their own match; a live board
    // shows the scores, and the results come when the last player finishes.
    const R = { ws: null, code: null, me: null, host: null, players: [], phase: null, results: null, creds: null, leaving: false };
    const canRoom = /^https?:$/.test(location.protocol);
    const board = el("div", "sq-board");
    board.hidden = true;
    root.append(board);
    const unit = cfg.roomUnit || "pts";
    const scoreOf = (v) => Math.round((v || 0) / 100);
    const myName = () => (window.Profile && window.Profile.name()) || S.get("name", "") || "";
    function rSend(m) {
      if (R.ws && R.ws.readyState === 1) R.ws.send(JSON.stringify(m));
    }
    function rConnect(first) {
      const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws-kbc");
      R.ws = ws;
      R.leaving = false;
      ws.onopen = () => first && first();
      ws.onmessage = (e) => {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        onRoom(m);
      };
      ws.onclose = () => {
        if (R.ws === ws) R.ws = null;
        if (!R.leaving && R.creds && !root.hidden)
          setTimeout(() => !R.ws && R.creds && rConnect(() => rSend({ t: "rejoin", code: R.creds.code, token: R.creds.token, game: cfg.id })), 1500);
      };
    }
    function rLeave() {
      if (R.ws) {
        R.leaving = true;
        rSend({ t: "leave" });
        R.ws.close();
      }
      Object.assign(R, { ws: null, code: null, creds: null, players: [], phase: null, results: null });
      paintBoard();
    }
    function onRoom(m) {
      if (m.t === "error") {
        const e = panel.querySelector(".sq-room-err");
        if (e) e.textContent = m.msg;
        else pop(m.msg);
        return;
      }
      if (m.t === "joined") {
        Object.assign(R, { code: m.code, me: m.id, host: m.host, players: m.players, phase: m.phase, creds: { code: m.code, token: m.token } });
        // game night: tell the night which room this game is in
        const ph = window.PartyHook;
        if (ph && ph.g === cfg.id && ph.onCode) ph.onCode(m.code);
        if (m.round && !(G && G.room)) return roomStart(m.round);
        if (G && G.room) return paintBoard();
        if (m.results) {
          R.results = m.results;
          return showResults();
        }
        return showRoomLobby();
      }
      if (m.t === "players") {
        Object.assign(R, { players: m.players, host: m.host, phase: m.phase });
        paintBoard();
        if (!G && panel.querySelector(".sq-room-lobby")) showRoomLobby();
        return;
      }
      if (m.t === "start") return roomStart(m);
      if (m.t === "results") {
        R.results = m;
        if (!G || (G.room && G.room.done)) showResults();
        return;
      }
      if (m.t === "lobby" && (!G || (G.room && G.room.done))) showRoomLobby();
    }
    function seededRand(str) {
      let h = 1779033703 ^ str.length;
      for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      let a = h >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function roomStart(r) {
      if (window.Party) window.Party.began(cfg.id);
      const settings = { ...cfg.rules.defaults, playerLevel: "1", ...(r.opts || {}) };
      const rand = seededRand(String(r.seed));
      const order = QS.filter((q) => !q.person);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      R.results = null;
      pop("Match on!", "big");
      start(settings, "all", { room: { order, k: 0, done: false } });
    }
    function roomProgress() {
      let won = 0;
      try {
        won = Math.max(0, Math.round(cfg.rules.summary(G.st).value));
      } catch {}
      rSend({ t: "pstate", s: { i: G.log.length, won } });
    }
    function paintBoard() {
      const on = !!(R.code && G && G.room);
      board.hidden = !on;
      root.classList.toggle("sq-in-room", on);
      if (!on) return;
      board.replaceChildren(el("span", "sq-board-code", R.code));
      const rows = R.players.filter((p) => p.status !== "lobby" && p.status !== "watching").sort((a, b) => b.won - a.won);
      for (const p of rows) {
        const c = el("span", "sq-board-p" + (p.id === R.me ? " me" : "") + (p.status === "playing" ? "" : " done") + (p.online ? "" : " off"));
        c.append(el("b", null, p.name), el("span", null, `${scoreOf(p.won)} ${unit}`));
        board.append(c);
      }
    }
    function roomCard(title, sub) {
      const box = el("div", "sq-card sq-room");
      box.append(el("p", "sq-eyebrow", "Play with friends"), el("h2", "sq-h", title));
      if (sub) box.append(el("p", "sq-lede", sub));
      return box;
    }
    function showRoomJoin(code, auto) {
      G = null;
      token++;
      header();
      paintBoard();
      if (scene) scene.setup(null);
      const box = roomCard(`${cfg.title.charAt(0) + cfg.title.slice(1).toLowerCase()} with friends`, "Everyone gets the same questions and plays their own match at the same time. Highest score wins.");
      if (!canRoom) {
        box.append(el("p", "sq-room-err", "Rooms need the Avdle server. Run npm start and open the page from it."));
        const back = el("button", "sq-btn", "← Back");
        back.type = "button";
        back.addEventListener("click", showStart);
        box.append(back);
        return setPanel(box);
      }
      const nameF = el("label", "sq-field");
      const name = el("input", "sq-input sq-name");
      name.maxLength = 20;
      name.placeholder = "Your name";
      name.value = myName();
      nameF.append(el("span", "sq-label", "Your name"), name);
      box.append(nameF);
      const getName = () => {
        const n = name.value.trim().slice(0, 20);
        if (n) {
          S.set("name", n);
          if (window.Profile) window.Profile.setName(n);
        }
        return n || "Player";
      };
      const err = el("p", "sq-room-err");
      const create = el("button", "sq-btn primary big", "Create a room");
      create.type = "button";
      create.addEventListener("click", () => {
        err.textContent = "Creating a room…";
        const n = getName();
        rConnect(() => rSend({ t: "create", kind: "party", game: cfg.id, name: n }));
      });
      const joinRow = el("div", "sq-row sq-join");
      const codeIn = el("input", "sq-input sq-code");
      codeIn.maxLength = 4;
      codeIn.placeholder = "CODE";
      codeIn.autocapitalize = "characters";
      codeIn.value = code || "";
      const join = el("button", "sq-btn", "Join");
      join.type = "button";
      join.addEventListener("click", () => {
        const c = codeIn.value.trim().toUpperCase();
        if (!/^[A-Z]{4}$/.test(c)) return (err.textContent = "Room codes are 4 letters.");
        err.textContent = "Joining…";
        const n = getName();
        rConnect(() => rSend({ t: "join", code: c, name: n, game: cfg.id }));
      });
      codeIn.addEventListener("keydown", (e) => e.key === "Enter" && join.click());
      joinRow.append(codeIn, join);
      const back = el("button", "sq-btn sq-link", "← Back");
      back.type = "button";
      back.addEventListener("click", showStart);
      box.append(create, el("p", "sq-or", "or join one"), joinRow, err, back);
      setPanel(box);
      // straight from Avdle's lobby: create or join without a second tap
      if (auto === "create") return create.click();
      if (auto === "join" && code) return join.click();
      setTimeout(() => (code ? join : name.value ? create : name).focus(), 50);
    }
    function showRoomLobby() {
      G = null;
      token++;
      header();
      paintBoard();
      const isHost = R.host === R.me;
      const box = roomCard("Your room");
      box.classList.add("sq-room-lobby");
      box.append(el("p", "sq-room-code", R.code));
      const copy = el("button", "sq-btn", "Copy invite link");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        const url = `${location.origin}${location.pathname}?sqroom=${R.code}&g=${cfg.id}`;
        try {
          await navigator.clipboard.writeText(url);
          pop("Link copied");
        } catch {
          pop(url);
        }
      });
      box.append(copy);
      const ul = el("ul", "sq-players");
      for (const p of R.players) ul.append(el("li", p.online ? "" : "off", `${p.name}${p.id === R.me ? " (you)" : ""}${p.id === R.host ? " · host" : ""}`));
      box.append(ul);
      const set = { ...cfg.rules.defaults, ...S.get("settings", {}) };
      const opts = {};
      for (const k of Object.keys(cfg.rules.defaults)) opts[k] = set[k];
      if (isHost) {
        const f = cfg.rules.fields.map((x) => {
          const o = x.options && x.options.find((y) => y[0] === set[x.key]);
          return `${x.label}: ${o ? o[1] : set[x.key]}`;
        });
        box.append(el("p", "sq-small", `Match: ${f.join(" · ")}.`));
        const go = el("button", "sq-btn primary big", R.players.length < 2 ? "Waiting for friends…" : `Start the match · ${R.players.length} players`);
        go.type = "button";
        go.disabled = R.players.filter((p) => p.online).length < 2;
        go.addEventListener("click", () => rSend({ t: "start", opts }));
        box.append(go);
        // in a friends room the match starts by itself once everyone is here
        if (window.Party) window.Party.autoStart(cfg.id, R.players.filter((p) => p.online).length, () => rSend({ t: "start", opts }), 2);
      } else box.append(el("p", "sq-small", "Waiting for the host to start…"));
      box.append(el("p", "sq-room-err"));
      const leave = el("button", "sq-btn sq-link", "Leave room");
      leave.type = "button";
      leave.addEventListener("click", () => (rLeave(), showStart()));
      box.append(leave);
      setPanel(box);
    }
    function roomFinished(box) {
      G.room.done = true;
      const right = G.log.filter((l) => l.res.right).length;
      let won = 0;
      try {
        won = Math.max(0, Math.round(cfg.rules.summary(G.st).value));
      } catch {}
      rSend({ t: "done", won, right, how: "top" });
      const ph = window.PartyHook;
      if (ph && ph.g === cfg.id && ph.onDone) {
        let label = String(won);
        try {
          label = cfg.rules.summary(G.st).short;
        } catch {}
        ph.onDone({ value: won, label });
      }
      box.append(el("p", "sq-room-wait", "Waiting for everyone else to finish…"));
      if (R.results) setTimeout(showResults, 400);
    }
    function showResults() {
      const res = R.results;
      if (!res) return;
      G = null;
      token++;
      header();
      paintBoard();
      if (scene) scene.setup(null);
      const rows = res.rows || [];
      const top = rows[0];
      const box = roomCard(top ? (top.id === R.me ? "You win!" : `${top.name} wins!`) : "Results");
      const ol = el("ol", "sq-standings");
      rows.forEach((r) => {
        const li = el("li", r.id === R.me ? "me" : "");
        li.append(el("b", null, r.name), el("span", null, `${r.right} right`), el("strong", null, `${scoreOf(r.won)} ${unit}`));
        ol.append(li);
      });
      box.append(ol);
      const acts = el("div", "sq-row");
      if (window.Party && window.Party.inRoom(cfg.id)) {
        const back = el("button", "sq-btn primary", "Back to the room");
        back.type = "button";
        back.addEventListener("click", () => window.Party.back());
        acts.append(back);
        box.append(acts);
        return setPanel(box);
      }
      const leave = el("button", "sq-btn", "Leave room");
      leave.type = "button";
      leave.addEventListener("click", () => (rLeave(), showStart()));
      acts.append(leave);
      if (R.host === R.me) {
        const again = el("button", "sq-btn primary", "Rematch");
        again.type = "button";
        again.addEventListener("click", () => rSend({ t: "lobby" }));
        acts.append(again);
      } else acts.append(el("p", "sq-small", "The host can start a rematch."));
      box.append(acts);
      setPanel(box);
    }

    // ---------- open / close ----------
    // opts.endless: straight into an endless game with the last settings.
    // opts.surprise: one question for Surprise me ({ n, onNext, onStop }), then back to Avdle.
    async function open(opts = {}) {
      root.hidden = false;
      document.body.classList.add("sq-open");
      SFX.wake();
      paintSnd();
      window.addEventListener("resize", onResize);
      const quick = opts.endless || opts.surprise;
      if (quick) setPanel(el("div", "sq-card sq-loading", cfg.loading));
      else if (opts.room) showRoomJoin(typeof opts.room === "string" ? opts.room : "", opts.auto);
      else showStart();
      const my = token;
      await ensureScene();
      lastT = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
      if (!quick || root.hidden || my !== token) return;
      const settings = { ...cfg.rules.defaults, playerLevel: "1", ...S.get("settings", {}) };
      if (opts.surprise) start(settings, "all", { surprise: opts.surprise });
      else start(settings, S.get("cat", "all"), { endless: true });
    }
    function shut() {
      token++;
      G = null;
      if (R.code || R.ws) rLeave();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      root.hidden = true;
      document.body.classList.remove("sq-open");
    }
    async function close() {
      if (root.querySelector(".sq-modal")) return;
      if (G && G.surprise) {
        const s = G.surprise;
        shut();
        return s.onStop();
      }
      if (G && G.room && !G.room.done) {
        const ok = await confirmBox(root, "Leave the room?", "Your match ends here and your friends carry on without you.", "Leave", "Keep playing");
        if (!ok) return;
      } else if (G && (G.endless || !cfg.rules.over(G.st)) && G.log.length && !panel.querySelector(".sq-end")) {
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
    // invite links: ?sqroom=CODE&g=cricketle
    const inv = new URLSearchParams(location.search);
    if (inv.get("sqroom") && inv.get("g") === cfg.id) setTimeout(() => open({ room: inv.get("sqroom").toUpperCase().slice(0, 4) }), 0);
    // Avdle's Play with friends sets the match up on its own screen, then opens the room
    const setup = () => ({
      title: cfg.title.charAt(0) + cfg.title.slice(1).toLowerCase(),
      fields: cfg.rules.fields,
      settings: { ...cfg.rules.defaults, ...S.get("settings", {}) },
      save: (s) => S.set("settings", { ...S.get("settings", {}), ...s }),
    });
    const api = { open, close, exit: shut, count: QS.length, setup };
    GAMES[cfg.id] = api;
    return api;
  }

  const GAMES = {}; // cricketle, footble: so Avdle can open them (endless, Surprise me)
  window.SportsQuiz = { create, DotStage, pick, shuffle, commons, games: GAMES };
})();
