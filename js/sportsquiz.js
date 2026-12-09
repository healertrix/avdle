// The shared engine behind Cricketle and Footble: a full-screen dot-matrix ground with the quiz
// floating on it. Each game brings its question bank (data/cricket.js, data/football.js), its scene
// and its rules (how a right, wrong or slow answer turns into runs, wickets, goals and saves; and
// what an answer is worth at each moment, shown live on the clock).
//
// Question kinds: written questions from the bank; "Who is this?" with a photo from Wikipedia; and
// "Whose Wikipedia page is this?", the opening of a player's Wikipedia article with the name hidden.
//
// Questions are known by a hash of their text (js/qbank.js): repeats are dropped as the bank loads,
// and a player never gets the same question twice until they've seen the whole pool.
(function () {
  "use strict";
  const QB = window.QB;

  // ---------- dot matrix ----------
  // Scenes draw ordinary shapes onto a small offscreen canvas in "virtual" units (180 x 100);
  // present() shows every lit pixel as a round dot. The virtual scene is fitted into the part of the
  // screen the quiz card doesn't cover, and glides smoothly when that space changes.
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
      const ox = (st.cols - VW * scale) / 2;
      const oy = topR + (availH - VH * scale) / 2;
      target = { scale, ox, oy };
      if (!cur) cur = { ...target };
    }
    function resize() {
      const r = canvas.getBoundingClientRect();
      st.dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(r.width * st.dpr));
      canvas.height = Math.max(1, Math.round(r.height * st.dpr));
      const cssCell = r.width < 520 ? 3.4 : r.width < 900 ? 4.4 : 5.2;
      st.cell = cssCell * st.dpr;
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
      // the part of the virtual scene that's on screen (it's wider than 0-180 on wide screens)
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
    Object.assign(st, { resize, begin, present, insets });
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
  const sentences = (text, n) => {
    const parts = String(text || "").replace(/\s*\([^()]*\)/g, "").match(/[^.!?]+[.!?]+(\s|$)/g) || [String(text || "")];
    return parts.slice(0, n).join("").replace(/\s+/g, " ").trim();
  };
  const wikiLink = (title) => `https://en.wikipedia.org/wiki/${encodeURIComponent(String(title).replace(/ /g, "_"))}`;
  const wikiSearch = (q) => `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`;

  // Wikipedia summary for a player: photo, the opening of the article (cached)
  const WIKI = new Map();
  function wiki(title) {
    if (WIKI.has(title)) return WIKI.get(title);
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const t = setTimeout(() => ctl && ctl.abort(), 7000);
    const p = fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, ctl ? { signal: ctl.signal } : {})
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        clearTimeout(t);
        if (!j) return null;
        const img = j.thumbnail || j.originalimage;
        const info = { src: img && img.source, extract: String(j.extract || ""), url: (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || wikiLink(title) };
        if (!info.src) return info;
        return new Promise((res) => {
          const im = new Image();
          im.onload = () => res(info);
          im.onerror = () => res({ ...info, src: null });
          im.src = info.src;
        });
      })
      .catch(() => null);
    WIKI.set(title, p);
    p.then((v) => v || WIKI.delete(title));
    return p;
  }
  // hide a name in a Wikipedia extract: every word of it, and the parts in brackets
  function redact(text, name, title) {
    const words = new Set([...String(name).split(/[\s-]+/), ...String(title).replace(/\(.*?\)/g, "").split(/[\s-]+/)].map((w) => w.replace(/[^\p{L}'.]/gu, "")).filter((w) => w.length > 1));
    let out = sentences(text, 3);
    for (const w of words) out = out.replace(new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^\\p{L}])`, "giu"), "$1▢▢▢");
    return out.replace(/(▢▢▢\s*){2,}/g, "▢▢▢ ");
  }

  // ---------- the game ----------
  function create(cfg) {
    const root = document.getElementById(cfg.id);
    if (!root || !cfg.data) return null;
    const S = store(cfg.id);
    const SEEN = QB.seen(cfg.id + ".seenQ", 5000);

    // the bank: every question hashed once; repeats are dropped as they're added
    const bank = QB.bank();
    const QS = [];
    for (const [cat, diff, q, opts, why] of cfg.data.questions) {
      const id = bank.add(q);
      if (id) QS.push({ id, cat, diff, q, opts, why });
    }
    const PEOPLE = cfg.data.photos || [];
    for (const [title, name, diff] of PEOPLE) {
      const a = bank.add("photo " + title);
      if (a) QS.push({ id: a, cat: "photo", diff, wiki: title, name, kind: "photo", q: "Who is this?" });
      const b = bank.add("clue " + title);
      if (b) QS.push({ id: b, cat: "wiki", diff: Math.min(3, diff + 1), wiki: title, name, kind: "clue", q: "Whose Wikipedia page is this?" });
    }

    // ---------- stage ----------
    root.classList.add("sq", "sq-" + cfg.id);
    root.innerHTML = `
      <div class="sq-stage"><canvas aria-hidden="true"></canvas></div>
      <header class="sq-top">
        <span class="sq-brand"><i aria-hidden="true">${cfg.icon}</i><b>${cfg.title}</b></span>
        <span class="sq-meta" data-meta></span>
        <span class="sq-score" data-score></span>
        <button class="sq-x" type="button" data-exit title="Back to Avdle">✕ <span>Exit</span></button>
      </header>
      <div class="sq-call" data-call aria-live="polite"></div>
      <div class="sq-panel" data-panel></div>`;
    const $ = (s) => root.querySelector(s);
    const canvas = $("canvas");
    const panel = $("[data-panel]");
    const top = $(".sq-top");
    const dots = DotStage(canvas, cfg.stage || {});
    const scene = cfg.scene(dots);
    let raf = 0, lastT = 0;
    function loop(t) {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - (lastT || t)) / 1000);
      lastT = t;
      dots.begin(dt);
      scene.draw(dt);
      dots.present();
    }
    // keep the scene in the space above the card
    const measure = () => {
      const h = root.clientHeight || 1;
      const card = panel.firstElementChild;
      const ch = card ? Math.min(card.getBoundingClientRect().height + 16, h * 0.66) : 0;
      dots.insets(top.getBoundingClientRect().height, ch);
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(panel);
    const onResize = () => {
      dots.resize();
      measure();
    };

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
    function setPanel(node) {
      panel.replaceChildren(node);
      panel.scrollTop = 0;
      requestAnimationFrame(measure);
    }

    function drawQ(skipWiki) {
      const cats = G.cats;
      const inCat = (q) => (!cats.length || cats.includes(q.cat)) && !(skipWiki && q.wiki);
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
      if (!fresh.length) fresh = QS.filter((q) => !q.wiki);
      // gets harder as the game goes on
      const want = cfg.rules.difficulty(G.st);
      const near = fresh.filter((q) => Math.abs(q.diff - want) < 1);
      const q = pick(near.length >= 3 ? near : fresh);
      G.used.add(q.id);
      return q;
    }
    function optionsFor(q) {
      if (!q.wiki) return shuffle(q.opts.map((o, i) => ({ text: o, right: i === 0 })));
      const others = shuffle([...new Set(PEOPLE.map((p) => p[1]).filter((n) => n !== q.name))]);
      return shuffle([{ text: q.name, right: true }, ...others.slice(0, 3).map((t) => ({ text: t, right: false }))]);
    }

    // ---------- screens ----------
    function showStart() {
      G = null;
      token++;
      header();
      call("");
      scene.setup && scene.setup(null);
      const best = S.get("best", null);
      const box = el("div", "sq-card sq-start");
      box.append(el("h2", "sq-h", cfg.title));
      box.append(el("p", "sq-lede", cfg.lede));
      const catWrap = el("div", "sq-group");
      catWrap.append(el("div", "sq-label", "Questions on"));
      const chips = el("div", "sq-chips");
      const chosen = new Set(S.get("cats", []));
      const counts = {};
      for (const q of QS) counts[q.cat] = (counts[q.cat] || 0) + 1;
      const allBtn = el("button", "sq-chip", `Everything · ${QS.length}`);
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
        const b = el("button", "sq-chip", `${label} · ${counts[k]}`);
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

      const how = el("details", "sq-how");
      how.append(el("summary", null, cfg.howTitle || "How scoring works"));
      const ul = el("ul");
      for (const line of cfg.how) ul.append(el("li", null, line));
      how.append(ul);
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
      setPanel(box);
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
      let info = null;
      setPanel(el("div", "sq-card sq-loading", cfg.loading));
      // photo and Wikipedia-clue questions need the article; if it can't be had, ask something else
      for (let tries = 0; q.wiki && tries < 3; tries++) {
        info = await wiki(q.wiki);
        if (my !== token) return;
        const ok = info && (q.kind === "photo" ? info.src : info.extract.length > 80);
        if (ok) break;
        info = null;
        q = drawQ(tries === 2);
      }
      if (q.wiki && !info) q = drawQ(true);
      // fetch the next player's page early so it's ready
      const peek = QS.find((x) => x.wiki && !G.used.has(x.id) && !SEEN.has(x.id) && (!G.cats.length || G.cats.includes(x.cat)));
      if (peek) wiki(peek.wiki);
      scene.setup && scene.setup(G.st, q);
      ask(q, info, my);
    }

    function ask(q, info, my) {
      const opts = optionsFor(q);
      const card = el("div", "sq-card sq-ask");
      const catName = (cfg.cats.find((c) => c[0] === q.cat) || [0, "Mixed"])[1];
      const tag = el("div", "sq-tag");
      tag.append(el("span", null, cfg.rules.label(G.st)), el("span", null, catName), el("span", "sq-diff", "●".repeat(q.diff) + "○".repeat(3 - q.diff)));
      card.append(tag);
      if (q.kind === "photo" && info) {
        const fig = el("figure", "sq-photo");
        const img = el("img");
        img.src = info.src;
        img.alt = "A photo of the person to name";
        fig.append(img);
        card.append(fig);
      }
      card.append(el("h3", "sq-q", q.q));
      if (q.kind === "clue" && info) card.append(el("blockquote", "sq-clue", redact(info.extract, q.name, q.wiki)));
      // the clock, with what an answer is worth right now
      const clock = el("div", "sq-clock");
      const bar = el("div", "sq-timer");
      const fill = el("i");
      bar.append(fill);
      // zones: what an answer scores in each stretch of the clock (the bar drains right to left)
      const zones = el("div", "sq-zones");
      for (const [from, to, label] of cfg.rules.zones(q.diff)) {
        const z = el("span", "sq-zone", label);
        const a = Math.min(TIME, from), b2 = Math.min(TIME, to);
        if (b2 <= a) continue;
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
        if (e.target && /input|textarea/i.test(e.target.tagName)) return;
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
        const answerText = q.wiki ? q.name : q.opts[0];
        G.log.push({ q, res, out, pickText: timeout ? "(no answer)" : opts[i].text, answer: answerText });
        header();
        clock.hidden = true;
        if (q.kind === "clue") card.querySelector(".sq-clue")?.remove();
        // the result, why it scored what it did, and the facts
        after.append(el("p", "sq-verdict " + (right ? "good" : "bad"), out.text));
        if (out.reason) after.append(el("p", "sq-reason", out.reason));
        const why = q.wiki ? `That's ${q.name}. ${info ? sentences(info.extract, 2) : ""}` : q.why;
        after.append(el("p", "sq-why", why));
        const more = el("a", "sq-more", q.wiki ? `More about ${q.name} on Wikipedia ↗` : `Look up "${answerText}" on Wikipedia ↗`);
        more.href = q.wiki ? (info && info.url) || wikiLink(q.wiki) : wikiSearch(answerText);
        more.target = "_blank";
        more.rel = "noopener";
        after.append(more);
        const nextBtn = el("button", "sq-btn primary", cfg.rules.over(G.st) ? "See the scorecard" : cfg.nextLabel);
        nextBtn.type = "button";
        nextBtn.disabled = true;
        nextBtn.addEventListener("click", () => next());
        after.append(nextBtn);
        requestAnimationFrame(measure);
        // shrink the card to the result while the moment plays out
        card.classList.add("answered");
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
      const box = el("div", "sq-card sq-end");
      box.append(el("h2", "sq-h", sum.title));
      box.append(el("p", "sq-big", sum.big));
      box.append(el("p", "sq-lede", sum.line + (isBest ? " A new personal best!" : "")));
      const strip = el("div", "sq-strip");
      G.log.forEach((l) => strip.append(el("span", "sq-ball " + l.out.kind, l.out.chip)));
      box.append(strip);
      const list = el("ol", "sq-review");
      for (const l of G.log) {
        const li = el("li", l.res.right ? "good" : "bad");
        li.append(el("span", "sq-rq", l.q.wiki ? `${l.q.q} (${l.q.name})` : l.q.q));
        li.append(el("span", "sq-ra", l.res.right ? `✓ ${l.answer} · ${l.out.chipText || l.out.chip}` : `✗ ${l.pickText} · answer: ${l.answer}`));
        list.append(li);
      }
      box.append(list);
      const again = el("button", "sq-btn primary", "Play again");
      again.type = "button";
      const fmt = G.format, cats = G.cats;
      again.addEventListener("click", () => start(fmt, cats));
      const menu = el("button", "sq-btn", "Change the rules");
      menu.type = "button";
      menu.addEventListener("click", showStart);
      const row = el("div", "sq-row");
      row.append(again, menu);
      box.append(row);
      setPanel(box);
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
      requestAnimationFrame(measure);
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

  window.SportsQuiz = { create, DotStage, pick, shuffle, redact };
})();
