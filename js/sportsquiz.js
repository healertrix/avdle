// The shared engine behind Cricketle and Footble: a full-screen stage with a dot-matrix scene
// on top and the quiz underneath. Each game brings its question bank (data/cricket.js,
// data/football.js), its scene (js/cricket-scene.js, js/football-scene.js) and its rules
// (how a right, wrong or slow answer turns into runs, wickets, goals and saves).
//
// Questions are known by a hash of their text (js/qbank.js), so a player never gets the same
// question twice until they've seen the whole pool, and a repeated question in the bank is
// dropped as it loads.
(function () {
  "use strict";
  const QB = window.QB;

  // ---------- dot matrix ----------
  // Scenes draw ordinary shapes onto a small offscreen canvas (about 180 x 100 "virtual" units);
  // present() then shows every lit pixel of it as a round dot on the real canvas.
  function DotStage(canvas, opts = {}) {
    const VW = opts.vw || 180, VH = opts.vh || 100;
    const buf = document.createElement("canvas");
    const b = buf.getContext("2d", { willReadFrequently: true });
    const out = canvas.getContext("2d");
    const st = { VW, VH, ctx: b, cols: VW, rows: VH, cell: 4, scale: 1, ox: 0, oy: 0, bg: opts.bg || "#05070d", off: opts.off || "rgba(255,255,255,0.035)" };
    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      // dot size: about 5-6 css px on desktop, smaller on phones
      const cssCell = r.width < 520 ? 3.6 : r.width < 900 ? 4.6 : 5.6;
      st.cell = cssCell * dpr;
      st.cols = Math.max(40, Math.floor(canvas.width / st.cell));
      st.rows = Math.max(30, Math.floor(canvas.height / st.cell));
      buf.width = st.cols;
      buf.height = st.rows;
      // fit the virtual scene inside, centred, keeping its shape (crop a little if very wide)
      st.scale = Math.min(st.cols / VW, (st.rows / VH) * 1.12);
      st.ox = (st.cols - VW * st.scale) / 2;
      st.oy = (st.rows - VH * st.scale) / 2;
      // the part of the virtual scene that's actually visible (wider than 0-180 on wide screens)
      st.x0 = -st.ox / st.scale - 2;
      st.x1 = (st.cols - st.ox) / st.scale + 2;
      st.y0 = -st.oy / st.scale - 2;
      st.y1 = (st.rows - st.oy) / st.scale + 2;
    }
    function begin() {
      b.setTransform(1, 0, 0, 1, 0, 0);
      b.clearRect(0, 0, st.cols, st.rows);
      b.setTransform(st.scale, 0, 0, st.scale, st.ox, st.oy);
      b.imageSmoothingEnabled = false;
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
      for (let y = 0; y < rows; y += 1) for (let x = (y & 1); x < cols; x += 2) out.fillRect(ox + x * cell + cell / 2 - 0.6, oy + y * cell + cell / 2 - 0.6, 1.2, 1.2);
      let last = "";
      for (let y = 0; y < rows; y++) {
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
    }
    st.resize = resize;
    st.begin = begin;
    st.present = present;
    resize();
    return st;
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

  // Wikipedia photo and one-line summary for "Who is this?" questions (cached)
  const PHOTO = new Map();
  function photoOf(title) {
    if (PHOTO.has(title)) return PHOTO.get(title);
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const t = setTimeout(() => ctl && ctl.abort(), 7000);
    const p = fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, ctl ? { signal: ctl.signal } : {})
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        clearTimeout(t);
        const src = j && (j.thumbnail || j.originalimage) && (j.thumbnail || j.originalimage).source;
        if (!src) return null;
        const ex = String(j.extract || "");
        const m = /^.*?[.!?](\s|$)/.exec(ex);
        const extract = (m ? m[0] : ex).trim();
        return new Promise((res) => {
          const img = new Image();
          img.onload = () => res({ src, extract, url: j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page });
          img.onerror = () => res(null);
          img.src = src;
        });
      })
      .catch(() => null);
    PHOTO.set(title, p);
    p.then((v) => v || PHOTO.delete(title));
    return p;
  }

  // ---------- the game ----------
  function create(cfg) {
    const root = document.getElementById(cfg.id);
    if (!root || !cfg.data) return null;
    const S = store(cfg.id);
    const SEEN = QB.seen(cfg.id + ".seenQ", 4000);

    // the bank: every question hashed once; repeats are dropped as they're added
    const bank = QB.bank();
    const QS = [];
    for (const [cat, diff, q, opts, why] of cfg.data.questions) {
      const id = bank.add(q);
      if (id) QS.push({ id, cat, diff, q, opts, why });
    }
    const PHOTOS = cfg.data.photos || [];
    for (const [title, name, diff] of PHOTOS) {
      const id = bank.add("photo " + title);
      if (id) QS.push({ id, cat: "photo", diff, photo: title, name, q: "Who is this?" });
    }

    // ---------- stage ----------
    root.classList.add("sq", "sq-" + cfg.id);
    root.innerHTML = `
      <header class="sq-top">
        <span class="sq-brand"><i aria-hidden="true">${cfg.icon}</i>${cfg.title}</span>
        <span class="sq-meta" data-meta></span>
        <span class="sq-score" data-score></span>
        <button class="sq-x" type="button" data-exit title="Back to Avdle">✕ <span>Exit</span></button>
      </header>
      <div class="sq-stage"><canvas aria-hidden="true"></canvas><div class="sq-call" data-call aria-live="polite"></div></div>
      <div class="sq-panel" data-panel></div>`;
    const $ = (s) => root.querySelector(s);
    const canvas = $("canvas");
    const panel = $("[data-panel]");
    const dots = DotStage(canvas, cfg.stage || {});
    const scene = cfg.scene(dots);
    let raf = 0, lastT = 0;
    function loop(t) {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - (lastT || t)) / 1000);
      lastT = t;
      scene.draw(dt);
      dots.present();
    }
    const onResize = () => dots.resize();

    // ---------- game state ----------
    let G = null;
    let token = 0;
    const TIME = cfg.time || 20;

    function call(text, kind) {
      const c = $("[data-call]");
      c.textContent = text || "";
      c.className = "sq-call" + (text ? " on " + (kind || "") : "");
    }
    function header() {
      $("[data-meta]").textContent = G ? cfg.rules.meta(G.st) : "";
      $("[data-score]").textContent = G ? cfg.rules.score(G.st) : "";
    }

    function drawQ() {
      const cats = G.cats;
      const inCat = (q) => !cats.length || cats.includes(q.cat);
      let pool = QS.filter((q) => inCat(q) && !G.used.has(q.id));
      let fresh = pool.filter((q) => !SEEN.has(q.id));
      if (!fresh.length) {
        // seen every one of these: start this pool over
        const ids = new Set(pool.map((q) => q.id));
        SEEN.forget((id) => ids.has(id));
        fresh = pool;
      }
      if (!fresh.length) {
        G.used.clear();
        fresh = QS.filter(inCat);
      }
      // gets harder as the game goes on
      const want = cfg.rules.difficulty(G.st);
      const near = fresh.filter((q) => Math.abs(q.diff - want) < 1);
      const q = pick(near.length >= 3 ? near : fresh);
      G.used.add(q.id);
      return q;
    }
    function optionsFor(q) {
      if (!q.photo) return shuffle(q.opts.map((o, i) => ({ text: o, right: i === 0 })));
      const others = shuffle(PHOTOS.map((p) => p[1]).filter((n) => n !== q.name));
      return shuffle([{ text: q.name, right: true }, ...[...new Set(others)].slice(0, 3).map((t) => ({ text: t, right: false }))]);
    }

    // ---------- screens ----------
    function showStart() {
      G = null;
      header();
      call("");
      scene.setup && scene.setup(null);
      const best = S.get("best", null);
      panel.replaceChildren();
      const box = el("div", "sq-start");
      box.append(el("h2", "sq-h", cfg.title));
      box.append(el("p", "sq-lede", cfg.lede));
      const catWrap = el("div", "sq-group");
      catWrap.append(el("div", "sq-label", "Questions on"));
      const chips = el("div", "sq-chips");
      const chosen = new Set(S.get("cats", []));
      const counts = {};
      for (const q of QS) counts[q.cat] = (counts[q.cat] || 0) + 1;
      const allBtn = el("button", "sq-chip", `Everything (${QS.length})`);
      allBtn.type = "button";
      const catBtns = [];
      const sync = () => {
        allBtn.classList.toggle("on", !chosen.size);
        for (const [k, b] of catBtns) b.classList.toggle("on", chosen.has(k));
      };
      allBtn.addEventListener("click", () => {
        chosen.clear();
        sync();
      });
      chips.append(allBtn);
      for (const [k, label] of cfg.cats) {
        if (!counts[k]) continue;
        const b = el("button", "sq-chip", `${label} (${counts[k]})`);
        b.type = "button";
        b.addEventListener("click", () => {
          chosen.has(k) ? chosen.delete(k) : chosen.add(k);
          sync();
        });
        catBtns.push([k, b]);
        chips.append(b);
      }
      sync();
      catWrap.append(chips);
      box.append(catWrap);

      const fmtWrap = el("div", "sq-group");
      fmtWrap.append(el("div", "sq-label", cfg.formatLabel));
      const fmts = el("div", "sq-chips");
      let fmt = S.get("fmt", cfg.rules.formats[0].key);
      const fbtns = cfg.rules.formats.map((f) => {
        const b = el("button", "sq-chip", f.label);
        b.type = "button";
        b.addEventListener("click", () => {
          fmt = f.key;
          fbtns.forEach((x) => x.classList.toggle("on", x === b));
        });
        b.classList.toggle("on", f.key === fmt);
        fmts.append(b);
        return b;
      });
      fmtWrap.append(fmts);
      box.append(fmtWrap);

      const how = el("ul", "sq-how");
      for (const line of cfg.how) how.append(el("li", null, line));
      box.append(how);
      if (best) box.append(el("p", "sq-best", `Your best: ${best}`));
      const go = el("button", "sq-btn primary", cfg.goLabel);
      go.type = "button";
      go.addEventListener("click", () => {
        S.set("cats", [...chosen]);
        S.set("fmt", fmt);
        start(cfg.rules.formats.find((f) => f.key === fmt) || cfg.rules.formats[0], [...chosen]);
      });
      box.append(go);
      panel.append(box);
    }

    function start(format, cats) {
      G = { format, cats, used: new Set(), st: cfg.rules.newState(format), log: [] };
      next();
    }

    async function next() {
      const my = ++token;
      if (cfg.rules.over(G.st)) return finish();
      header();
      call("");
      let q = drawQ();
      let photo = null;
      panel.replaceChildren(el("div", "sq-loading", cfg.loading));
      if (q.photo) {
        photo = await photoOf(q.photo);
        if (my !== token) return;
        // no photo (offline, or none on Wikipedia): ask something else
        for (let tries = 0; !photo && tries < 3; tries++) {
          q = drawQ();
          if (!q.photo) break;
          photo = await photoOf(q.photo);
          if (my !== token) return;
        }
        if (q.photo && !photo) {
          const textQs = QS.filter((x) => !x.photo && !G.used.has(x.id));
          q = pick(textQs.length ? textQs : QS.filter((x) => !x.photo));
          G.used.add(q.id);
        }
      }
      // fetch the next photo early so it's ready
      const peek = QS.find((x) => x.photo && !G.used.has(x.id) && !SEEN.has(x.id));
      if (peek) photoOf(peek.photo);
      scene.setup && scene.setup(G.st, q);
      ask(q, photo, my);
    }

    function ask(q, photo, my) {
      const opts = optionsFor(q);
      panel.replaceChildren();
      const card = el("div", "sq-card");
      const tag = el("div", "sq-tag", `${cfg.rules.label(G.st)} · ${(cfg.cats.find((c) => c[0] === q.cat) || [0, "Mixed"])[1]} · ${"●".repeat(q.diff)}${"○".repeat(3 - q.diff)}`);
      card.append(tag);
      if (photo) {
        const fig = el("figure", "sq-photo");
        const img = el("img");
        img.src = photo.src;
        img.alt = "A photo of the person to name";
        fig.append(img);
        card.append(fig);
      }
      card.append(el("h3", "sq-q", q.q));
      const bar = el("div", "sq-timer");
      const fill = el("i");
      bar.append(fill);
      card.append(bar);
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
      panel.append(card);
      panel.scrollTop = 0;

      const t0 = performance.now();
      let done = false;
      const tick = () => {
        if (done || my !== token) return;
        const left = Math.max(0, TIME - (performance.now() - t0) / 1000);
        fill.style.transform = `scaleX(${left / TIME})`;
        bar.classList.toggle("low", left < 5);
        if (left <= 0) return answer(-1);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      const onKey = (e) => {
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
        });
        SEEN.add(q.id);
        const res = { right, timeout, speed: Math.max(0, 1 - secs / TIME), secs, diff: q.diff };
        const out = cfg.rules.resolve(G.st, res);
        G.log.push({ q, res, out, pickText: timeout ? "(no answer)" : opts[i].text, answer: q.photo ? q.name : q.opts[0] });
        header();
        bar.hidden = true;
        // the explanation
        const verdict = el("p", "sq-verdict " + (right ? "good" : "bad"), out.text);
        after.append(verdict);
        const why = q.photo ? `That's ${q.name}.${photo && photo.extract ? " " + photo.extract : ""}` : q.why;
        after.append(el("p", "sq-why", why));
        const nextBtn = el("button", "sq-btn primary", cfg.rules.over(G.st) ? "See the scorecard" : cfg.nextLabel);
        nextBtn.type = "button";
        nextBtn.disabled = true;
        nextBtn.addEventListener("click", () => next());
        after.append(nextBtn);
        after.scrollIntoView({ block: "nearest", behavior: "smooth" });
        // the scene plays the moment, then the big call
        await scene.play(out.scene);
        if (my !== token) return;
        call(out.call, out.kind);
        nextBtn.disabled = false;
        if (!matchMedia("(pointer: coarse)").matches) nextBtn.focus({ preventScroll: true });
      }
    }

    function finish() {
      token++;
      const sum = cfg.rules.summary(G.st, G.format);
      const best = S.get("bestVal", null);
      const isBest = best == null || sum.value > best;
      if (isBest) {
        S.set("bestVal", sum.value);
        S.set("best", sum.short);
      }
      header();
      call(sum.call, "end");
      scene.setup && scene.setup(null);
      panel.replaceChildren();
      const box = el("div", "sq-end");
      box.append(el("h2", "sq-h", sum.title));
      box.append(el("p", "sq-big", sum.big));
      box.append(el("p", "sq-lede", sum.line + (isBest ? " A new personal best!" : "")));
      const strip = el("div", "sq-strip");
      G.log.forEach((l) => strip.append(el("span", "sq-ball " + l.out.kind, l.out.chip)));
      box.append(strip);
      const list = el("ol", "sq-review");
      for (const l of G.log) {
        const li = el("li", l.res.right ? "good" : "bad");
        li.append(el("span", "sq-rq", l.q.photo ? `Who is this? (${l.q.name})` : l.q.q));
        li.append(el("span", "sq-ra", l.res.right ? `✓ ${l.answer}` : `✗ ${l.pickText} · answer: ${l.answer}`));
        list.append(li);
      }
      box.append(list);
      const again = el("button", "sq-btn primary", "Play again");
      again.type = "button";
      again.addEventListener("click", () => start(G.format, G.cats));
      const menu = el("button", "sq-btn", "Change the rules");
      menu.type = "button";
      menu.addEventListener("click", showStart);
      const row = el("div", "sq-row");
      row.append(again, menu);
      box.append(row);
      panel.append(box);
      panel.scrollTop = 0;
    }

    // ---------- open / close ----------
    function open() {
      root.hidden = false;
      document.body.classList.add("sq-open");
      dots.resize();
      window.addEventListener("resize", onResize);
      lastT = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
      showStart();
    }
    function close() {
      if (G && !cfg.rules.over(G.st) && G.log.length && !confirm(`Leave ${cfg.title}? This game will end.`)) return;
      token++;
      G = null;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      root.hidden = true;
      document.body.classList.remove("sq-open");
    }
    $("[data-exit]").addEventListener("click", close);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !root.hidden) close();
    });
    for (const b of document.querySelectorAll(`[data-${cfg.id}]`))
      b.addEventListener("click", () => {
        b.closest("dialog")?.close();
        open();
      });
    return { open, close, count: QS.length };
  }

  window.SportsQuiz = { create, DotStage, pick, shuffle };
})();
