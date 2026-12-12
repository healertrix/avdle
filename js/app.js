// Longshot app: canvas map, game flow, review, "learn more", persistence.
//
// Performance: the map is drawn on a <canvas>. Country shapes are projected once
// into Path2D objects; panning/zooming only changes the canvas transform and
// redraws on the next animation frame. A lighter outline set is used when zoomed
// out, and anything off-screen is skipped.
(() => {
  "use strict";
  const E = window.Engine;
  const TIERS = E.TIERS;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const fmt = (n) => n.toLocaleString("en-US");

  // ---------- storage (never throws) ----------
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem("longshot." + k);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("longshot." + k, JSON.stringify(v));
      } catch {}
    },
  };
  const SEEN_MAP = window.QB.seen("longshot.seen", 800);
  const SEEN_PEOPLE = window.QB.seen("longshot.seenPeople", 1200);
  // dark unless you've switched to light (the sun/moon button in the top bar)
  const settings = { night: store.get("theme", "dark") !== "light", names: true, borders: true, timer: false };
  const stats = Object.assign(
    { daily: { played: 0, streak: 0, maxStreak: 0, best: 0, lastKey: null }, unlimited: { runs: 0, best: 0 }, people: { runs: 0, best: 0 } },
    store.get("stats", {})
  );

  // ---------- state ----------
  const S = {
    mode: null, // "daily" | "unlimited" | "practice"
    dailyKey: null,
    prompts: [],
    idx: 0,
    picks: [],
    sel: null, // { id, part, lonlat }
    phase: "idle", // "pick" | "verdict" | "review"
    reviewIdx: 0,
    deadline: 0,
    runNo: 0,
    recorded: false,
  };

  // =====================================================================
  // Map
  // =====================================================================
  const mapEl = $("#map");
  const canvas = document.createElement("canvas");
  mapEl.append(canvas);
  const ctx = canvas.getContext("2d");

  const hi = topojson.feature(WORLD, WORLD.objects.countries).features;
  const lo = topojson.feature(WORLD_LO, WORLD_LO.objects.countries).features;
  const meshOf = (topo, f) => topojson.mesh(topo, topo.objects.countries, f);
  const hiBorders = meshOf(WORLD, (a, b) => a !== b && a.properties.owner !== b.properties.owner);
  const loBorders = meshOf(WORLD_LO, (a, b) => a !== b && a.properties.owner !== b.properties.owner);
  const hiCoast = meshOf(WORLD, (a, b) => a === b);
  const loCoast = meshOf(WORLD_LO, (a, b) => a === b);
  const onMap = new Set(hi.map((f) => f.properties.owner));
  const markers = E.COUNTRIES.filter((c) => c.area < 2100 || !onMap.has(c.id)).map((c) => ({ c, lonlat: [c.latlng[1], c.latlng[0]], xy: null }));

  let W = 0, H = 0, dpr = 1, proj = null;
  let T = d3.zoomIdentity; // current zoom transform
  const shapes = { hi: [], lo: [], hiBorders: null, loBorders: null, hiCoast: null, loCoast: null };
  let theme = {};
  let patterns = [];
  let deco = [];

  function readTheme() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    theme = {
      sea: v("--sea"), land: v("--land"), faded: v("--land-faded"), selected: v("--selected"), disputed: v("--disputed"),
      border: v("--border-ink"), coast: v("--coast"), deco: v("--deco"), hatch: v("--hatch"), wrong: v("--wrong"),
      wax: v("--wax"), waxDark: v("--wax-dark"), paper: v("--paper"), ink: v("--ink"),
      tiers: [v("--t0"), v("--t1"), v("--t2"), v("--t3"), v("--t4")],
    };
    makePatterns();
  }

  // Hatch overlays per tier (dots, two diagonals, crosshatch, stars) so tiers read without colour.
  function makePatterns() {
    patterns = [0, 1, 2, 3, 4].map((t) => {
      const s = Math.round((t === 4 ? 10 : 7) * dpr);
      const c = document.createElement("canvas");
      c.width = c.height = s;
      const g = c.getContext("2d");
      g.strokeStyle = g.fillStyle = theme.hatch || "rgba(0,0,0,0.5)";
      g.lineWidth = Math.max(1, dpr);
      g.beginPath();
      if (t === 0) {
        g.arc(s / 2, s / 2, dpr, 0, Math.PI * 2);
        g.fill();
      }
      if (t === 1 || t === 3) {
        g.moveTo(0, s); g.lineTo(s, 0); g.moveTo(-1, 1); g.lineTo(1, -1); g.moveTo(s - 1, s + 1); g.lineTo(s + 1, s - 1);
      }
      if (t === 2 || t === 3) {
        g.moveTo(0, 0); g.lineTo(s, s); g.moveTo(-1, s - 1); g.lineTo(1, s + 1); g.moveTo(s - 1, -1); g.lineTo(s + 1, 1);
      }
      if (t === 1 || t === 2 || t === 3) g.stroke();
      if (t === 4) {
        const m = s / 2, r = s * 0.32;
        g.moveTo(m, m - r); g.lineTo(m + r * 0.25, m - r * 0.25); g.lineTo(m + r, m); g.lineTo(m + r * 0.25, m + r * 0.25);
        g.lineTo(m, m + r); g.lineTo(m - r * 0.25, m + r * 0.25); g.lineTo(m - r, m); g.lineTo(m - r * 0.25, m - r * 0.25);
        g.closePath();
        g.fill();
      }
      return ctx.createPattern(c, "repeat");
    });
  }

  function layout() {
    document.documentElement.style.setProperty("--top-h", $("#topbar").offsetHeight + "px");
    W = mapEl.clientWidth;
    H = mapEl.clientHeight;
    if (!W || !H) return;
    // phones redraw at a slightly lower resolution so pinch-zoom stays smooth
    dpr = Math.min(window.innerWidth < 700 ? 1.5 : 2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    const pad = Math.min(W, H) * 0.03;
    proj = d3.geoNaturalEarth1().fitExtent([[pad, pad + 64], [W - pad, H - pad - 56]], { type: "FeatureCollection", features: hi });
    const gp = d3.geoPath(proj).digits(2);
    const build = (f) => ({ f, owner: f.properties.owner, path: new Path2D(gp(f) || ""), b: gp.bounds(f) });
    shapes.hi = hi.map(build);
    shapes.lo = lo.map(build);
    shapes.hiBorders = new Path2D(gp(hiBorders));
    shapes.loBorders = new Path2D(gp(loBorders));
    shapes.hiCoast = new Path2D(gp(hiCoast));
    shapes.loCoast = new Path2D(gp(loCoast));
    for (const m of markers) m.xy = proj(m.lonlat);
    buildDecorations();
    makePatterns();
    zoom.extent([[0, 0], [W, H]]).translateExtent([[-W * 0.3, -H * 0.3], [W * 1.3, H * 1.3]]);
    d3.select(canvas).call(zoom.transform, d3.zoomIdentity);
    requestDraw();
  }

  // ---------- decorations (faint, in open ocean, fade out when zoomed) ----------
  function buildDecorations() {
    deco = [];
    const s = Math.max(0.55, Math.min(1.3, proj.scale() / 190));
    const narrow = W < 640;
    const put = (lon, lat, scale, items) => deco.push({ xy: proj([lon, lat]), scale, items });
    // compass rose (North Pacific)
    const R = 34, items = [];
    items.push({ stroke: new Path2D(`M${R * 0.78},0 A${R * 0.78},${R * 0.78} 0 1 1 ${-R * 0.78},0 A${R * 0.78},${R * 0.78} 0 1 1 ${R * 0.78},0`) });
    let ticks = "";
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2, r1 = R * 0.78, r2 = R * (i % 4 ? 0.84 : 0.9);
      ticks += `M${Math.sin(a) * r1},${-Math.cos(a) * r1} L${Math.sin(a) * r2},${-Math.cos(a) * r2} `;
    }
    items.push({ stroke: new Path2D(ticks) });
    const point = (deg, len, w) => {
      const a = (deg * Math.PI) / 180, px = Math.sin(a) * len, py = -Math.cos(a) * len, qx = Math.cos(a) * w, qy = Math.sin(a) * w;
      items.push({ fill: new Path2D(`M0,0 L${qx},${qy} L${px},${py}Z`) });
      items.push({ paper: new Path2D(`M0,0 L${-qx},${-qy} L${px},${py}Z`) });
    };
    for (const d of [45, 135, 225, 315]) point(d, R * 0.6, R * 0.1);
    for (const d of [0, 90, 180, 270]) point(d, R, R * 0.15);
    items.push({ text: "N", x: 0, y: -R - 6 });
    put(-163, 36, s * (narrow ? 0.7 : 1), items);
    if (narrow) return;
    // sea serpent (South Pacific)
    put(-118, -44, s * 0.9, [
      { stroke: new Path2D("M-46,6 C-42,-14 -26,-22 -20,-8 C-18,-2 -22,4 -28,6 M-46,6 C-50,0 -56,-2 -60,1 M-48,-1 L-55,-6 M-6,6 C-2,-16 14,-16 18,6 M28,6 C31,-10 43,-10 46,6 M56,6 C58,-4 64,-6 70,-12 L74,-16 M70,-12 L77,-10") },
      { fill: new Path2D("M-28.7,-12 a1.3,1.3 0 1 0 2.6,0 a1.3,1.3 0 1 0 -2.6,0") },
      { stroke: new Path2D("M-66,10 h20 M-38,10 h28 M-2,10 h24 M30,10 h20 M56,10 h20 M-56,15 h16 M-10,15 h22 M34,15 h28") },
    ]);
    // sailing ship (South Atlantic)
    put(-24, -30, s * 0.8, [
      { paper: new Path2D("M-30,0 L30,0 L24,9 L-22,9 Z") },
      { stroke: new Path2D("M-30,0 L-36,-5 M-8,0 V-46 M12,0 V-38 M-8,-46 L-4,-49 L-8,-50") },
      { paper: new Path2D("M-20,-42 Q-8,-38 4,-42 L4,-26 Q-8,-22 -20,-26 Z M-18,-22 Q-8,-18 2,-22 L2,-6 Q-8,-2 -18,-6 Z M2,-34 Q12,-30 22,-34 L22,-20 Q12,-16 2,-20 Z M4,-16 Q12,-12 20,-16 L20,-4 Q12,-1 4,-4 Z") },
      { stroke: new Path2D("M-40,14 h18 M-14,14 h30 M22,14 h18 M-30,19 h14 M4,19 h22") },
    ]);
  }

  // ---------- drawing ----------
  let drawQueued = false;
  function requestDraw() {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(draw);
  }

  // What colour each country gets right now.
  //   paint.tiers: id -> tier, set during review (all answers shown)
  //   paint.pick / pickTier: the country you picked (ringed; coloured by your result)
  let paint = { tiers: null, pick: null, pickTier: null };
  const tierOrWrong = (t) => (t == null ? theme.wrong : theme.tiers[t]);
  function fillFor(owner) {
    if (owner === "DISPUTED") return theme.disputed;
    if (paint.life?.countries?.includes(owner)) return theme.selected;
    if (paint.tiers) {
      const t = paint.tiers[owner];
      if (t !== undefined) return theme.tiers[t];
      return owner === paint.pick ? theme.wrong : theme.faded;
    }
    if (paint.pick && owner === paint.pick) return tierOrWrong(paint.pickTier);
    if (S.phase === "pick" && S.sel && settings.names && owner === S.sel.id) return theme.selected;
    return theme.land;
  }

  function draw() {
    drawQueued = false;
    if (!proj) return;
    const k = T.k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = theme.sea;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * T.x, dpr * T.y);

    // visible area in base coordinates, for culling
    const vx0 = -T.x / k, vy0 = -T.y / k, vx1 = (W - T.x) / k, vy1 = (H - T.y) / k;
    const visible = (b) => b[1][0] >= vx0 && b[0][0] <= vx1 && b[1][1] >= vy0 && b[0][1] <= vy1;
    const useLo = k < 2.4;
    const set = useLo ? shapes.lo : shapes.hi;

    for (const s of set) {
      if (!visible(s.b)) continue;
      ctx.fillStyle = fillFor(s.owner);
      ctx.fill(s.path);
    }
    // hatching over revealed answers
    if (paint.tiers) {
      const m = new DOMMatrix().scale(1 / (dpr * k));
      for (const s of set) {
        const t = paint.tiers[s.owner];
        if (t === undefined || !visible(s.b)) continue;
        patterns[t].setTransform(m);
        ctx.fillStyle = patterns[t];
        ctx.fill(s.path);
      }
    }
    // ink
    ctx.lineJoin = "round";
    if (settings.borders || paint.tiers) {
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 0.7 / k;
      ctx.globalAlpha = paint.tiers ? 0.6 : 0.9;
      ctx.stroke(useLo ? shapes.loBorders : shapes.hiBorders);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = theme.coast;
    ctx.lineWidth = 0.9 / k;
    ctx.stroke(useLo ? shapes.loCoast : shapes.hiCoast);

    // ring around your picked country
    if (paint.pick) {
      ctx.strokeStyle = theme.wax;
      ctx.lineWidth = 2.4 / k;
      for (const s of shapes.hi) if (s.owner === paint.pick && visible(s.b)) ctx.stroke(s.path);
    }

    // decorations
    const fade = k <= 1.8 ? 1 : Math.max(0, 1 - (k - 1.8) / 1.4);
    if (fade > 0) {
      ctx.globalAlpha = 0.42 * fade;
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      for (const d of deco) {
        ctx.save();
        ctx.translate(d.xy[0], d.xy[1]);
        ctx.scale(d.scale, d.scale);
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = theme.deco;
        for (const it of d.items) {
          if (it.stroke) ctx.stroke(it.stroke);
          if (it.fill) {
            ctx.fillStyle = theme.deco;
            ctx.fill(it.fill);
          }
          if (it.paper) {
            ctx.fillStyle = theme.sea;
            ctx.fill(it.paper);
            ctx.stroke(it.paper);
          }
          if (it.text) {
            ctx.fillStyle = theme.deco;
            ctx.fillText(it.text, it.x, it.y);
          }
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    // tiny-country dots
    const r = 4.5 / k;
    ctx.lineWidth = 1.2 / k;
    for (const m of markers) {
      const id = m.c.id;
      let fill = theme.paper;
      if (paint.tiers) fill = paint.tiers[id] !== undefined ? theme.tiers[paint.tiers[id]] : id === paint.pick ? theme.wrong : theme.faded;
      else if (paint.pick === id) fill = tierOrWrong(paint.pickTier);
      else if (S.phase === "pick" && S.sel && S.sel.id === id) fill = theme.wax;
      ctx.beginPath();
      ctx.arc(m.xy[0], m.xy[1], r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = id === paint.pick ? theme.wax : theme.coast;
      ctx.stroke();
    }

    if (paint.life) drawLife(k);

    // other players' pins (multiplayer reveal), with name tags
    if (paint.pins) {
      ctx.font = "700 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      for (const pin of paint.pins) {
        const p = proj(pin.lonlat);
        if (!p) continue;
        ctx.setTransform(dpr, 0, 0, dpr, dpr * (p[0] * k + T.x), dpr * (p[1] * k + T.y));
        ctx.fillStyle = pin.color;
        ctx.strokeStyle = "rgba(0,0,0,0.45)";
        ctx.lineWidth = 1.2;
        ctx.fill(PIN);
        ctx.stroke(PIN);
        ctx.beginPath();
        ctx.arc(0, -19, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        const w = ctx.measureText(pin.label).width + 10;
        ctx.fillStyle = theme.paper;
        ctx.strokeStyle = pin.color;
        ctx.beginPath();
        ctx.roundRect(-w / 2, -48, w, 17, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = theme.coast;
        ctx.fillText(pin.label, 0, -35.5);
      }
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * T.x, dpr * T.y);
    }

    // the pin (drawn at screen size)
    if (S.sel && (S.phase === "pick" || S.phase === "verdict" || S.phase === "waiting")) {
      const p = proj(S.sel.lonlat);
      ctx.setTransform(dpr, 0, 0, dpr, dpr * (p[0] * k + T.x), dpr * (p[1] * k + T.y));
      ctx.fillStyle = theme.wax;
      ctx.strokeStyle = theme.waxDark;
      ctx.lineWidth = 1.4;
      ctx.fill(PIN);
      ctx.stroke(PIN);
      ctx.beginPath();
      ctx.arc(0, -19, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
    }
  }
  const PIN = new Path2D("M0,0 C-2,-7 -10,-11 -10,-19 A10,10 0 1 1 10,-19 C10,-11 2,-7 0,0Z");

  // Who lived here?: birth (★) and death (✝) markers joined by a dashed great-circle line.
  function drawLife(k) {
    const L = paint.life;
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * T.x, dpr * T.y);
    if (d3.geoDistance(L.born, L.died) > 0.003) {
      const interp = d3.geoInterpolate(L.born, L.died);
      ctx.beginPath();
      let prev = null;
      for (let i = 0; i <= 64; i++) {
        const p = proj(interp(i / 64));
        if (!prev || Math.abs(p[0] - prev[0]) > W / 3) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
        prev = p;
      }
      ctx.strokeStyle = "rgba(232, 168, 38, 0.28)";
      ctx.lineWidth = 7 / k;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.setLineDash([7 / k, 6 / k]);
      ctx.strokeStyle = LIFE_GOLD;
      ctx.lineWidth = 2.2 / k;
      ctx.stroke();
      ctx.setLineDash([]);
      // the arrow
      const m0 = proj(interp(0.48)), m1 = proj(interp(0.52));
      if (Math.abs(m1[0] - m0[0]) < W / 3) {
        const a = Math.atan2(m1[1] - m0[1], m1[0] - m0[0]);
        const s = 7 / k;
        ctx.beginPath();
        ctx.moveTo(m1[0] + Math.cos(a) * s, m1[1] + Math.sin(a) * s);
        ctx.lineTo(m1[0] + Math.cos(a + 2.5) * s, m1[1] + Math.sin(a + 2.5) * s);
        ctx.lineTo(m1[0] + Math.cos(a - 2.5) * s, m1[1] + Math.sin(a - 2.5) * s);
        ctx.closePath();
        ctx.fillStyle = LIFE_GOLD;
        ctx.fill();
      }
    }
    const toScreen = (ll) => {
      const p = proj(ll);
      return [p[0] * k + T.x, p[1] * k + T.y];
    };
    const b = toScreen(L.born), d = toScreen(L.died);
    const close = Math.hypot(b[0] - d[0], b[1] - d[1]) < 44;
    // labels go on the outside so they don't collide
    const bUp = close ? true : b[1] <= d[1];
    lifeMarker(d, "#2b3242", "#ffffff", "✝", L.diedText, close ? false : !bUp, close ? 12 : 0);
    lifeMarker(b, LIFE_GOLD, "#2a1a00", "★", L.bornText, bUp, close ? -12 : 0);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * T.x, dpr * T.y);
  }
  const LIFE_GOLD = "#e8a826";
  function lifeMarker([x, y], fill, ink, glyph, text, up, dx) {
    ctx.setTransform(dpr, 0, 0, dpr, dpr * (x + dx), dpr * y);
    // a soft halo, then the badge
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fillStyle = fill === LIFE_GOLD ? "rgba(232, 168, 38, 0.2)" : "rgba(43, 50, 66, 0.18)";
    ctx.fill();
    ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(glyph, 0, 1);
    // the label: a little card above or below
    ctx.font = "700 13px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 20;
    const ty = up ? -50 : 24;
    ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.roundRect(-w / 2, ty, w, 26, 13);
    ctx.fillStyle = theme.paper;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.beginPath();
    ctx.roundRect(-w / 2, ty, w, 26, 13);
    ctx.lineWidth = 2;
    ctx.strokeStyle = fill;
    ctx.stroke();
    ctx.fillStyle = theme.ink || theme.coast;
    ctx.fillText(text, 0, ty + 13.5);
    ctx.textBaseline = "alphabetic";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  // Zoom so both life markers sit in the clear part of the screen.
  function fitLife() {
    const L = paint.life;
    if (!L || !proj) return;
    const a = proj(L.born), b = proj(L.died);
    const narrow = W < 640;
    const sheet = $("#personSheet");
    const top = narrow ? 140 : 150;
    const bottom = !sheet.hidden ? Math.min(H * (narrow ? 0.62 : 0.55), sheet.offsetHeight + 40) : narrow ? 170 : 150;
    const availW = W - (narrow ? 70 : 220), availH = Math.max(80, H - top - bottom);
    const bw = Math.abs(a[0] - b[0]) + 40, bh = Math.abs(a[1] - b[1]) + 60;
    const kk = Math.max(1, Math.min(8, Math.min(availW / bw, availH / bh)));
    const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    const t = d3.zoomIdentity.translate(W / 2 - cx * kk, top + availH / 2 - cy * kk).scale(kk);
    d3.select(canvas).transition().duration(500).call(zoom.transform, t);
  }

  // ---------- zoom & hit-testing ----------
  const zoom = d3
    .zoom()
    .scaleExtent([1, 60])
    .clickDistance(6)
    .on("zoom", (ev) => {
      T = ev.transform;
      requestDraw();
    });
  d3.select(canvas).call(zoom).on("dblclick.zoom", null);

  function hitTest(sx, sy) {
    const bx = (sx - T.x) / T.k, by = (sy - T.y) / T.k;
    // tiny-country dots first (generous touch radius)
    let best = null, bestD = 14;
    for (const m of markers) {
      const d = Math.hypot((m.xy[0] - bx) * T.k, (m.xy[1] - by) * T.k);
      if (d < bestD) {
        best = m;
        bestD = d;
      }
    }
    if (best) return { owner: best.c.id, part: null, lonlat: best.lonlat };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const inside = (s) => s.b[0][0] <= bx && bx <= s.b[1][0] && s.b[0][1] <= by && by <= s.b[1][1] && ctx.isPointInPath(s.path, bx, by);
    // disputed areas sit on top of the shapes around them (the map's Morocco includes Western Sahara)
    for (const s of shapes.hi) if (s.owner === "DISPUTED" && inside(s)) return { owner: "DISPUTED", part: s.f.properties.part };
    for (const s of shapes.hi) if (s.owner !== "DISPUTED" && inside(s)) return { owner: s.owner, part: s.f.properties.part || null, lonlat: proj.invert([bx, by]) };
    return null;
  }

  d3.select(canvas).on("click", (ev) => {
    const hit = hitTest(ev.offsetX, ev.offsetY);
    if (S.phase === "review") {
      if (hit && hit.owner !== "DISPUTED") openCountry(hit.owner);
      return;
    }
    if (S.phase !== "pick") return;
    if (!hit) return toast("Your pin needs to land on a country.");
    if (hit.owner === "DISPUTED") return toast(`${hit.part} is disputed. Pick another spot.`);
    S.sel = { id: hit.owner, part: hit.part, lonlat: hit.lonlat };
    renderPick();
    requestDraw();
  });

  function zoomToCountry(id) {
    const parts = shapes.hi.filter((s) => s.owner === id);
    const areaOf = (b) => (b[1][0] - b[0][0]) * (b[1][1] - b[0][1]);
    let b;
    if (parts.length) b = parts.reduce((a, s) => (areaOf(s.b) > areaOf(a.b) ? s : a)).b; // largest piece: France, not French Polynesia
    else {
      const m = markers.find((x) => x.c.id === id);
      if (!m) return;
      b = [[m.xy[0] - 4, m.xy[1] - 4], [m.xy[0] + 4, m.xy[1] + 4]];
    }
    const bw = Math.max(b[1][0] - b[0][0], 6), bh = Math.max(b[1][1] - b[0][1], 6);
    const k = Math.max(1, Math.min(14, 0.4 / Math.max(bw / W, bh / H)));
    const cx = (b[0][0] + b[1][0]) / 2, cy = (b[0][1] + b[1][1]) / 2;
    const narrow = W < 640;
    // keep the country clear of the side panel (desktop) or bottom sheet (phone)
    const tx = narrow ? W / 2 : (W - 420) / 2;
    const ty = narrow ? H * 0.22 : H * 0.42;
    const t = d3.zoomIdentity.translate(tx - cx * k, ty - cy * k).scale(k);
    d3.select(canvas).transition().duration(450).call(zoom.transform, t);
  }

  // keyboard: arrows pan, +/- zoom, Enter acts, Esc closes
  document.addEventListener("keydown", (ev) => {
    if (document.querySelector("dialog[open]") || !$("#home").hidden || !$("#camp").hidden || !$("#lobby").hidden || !$("#mpOver").hidden) return;
    if (ev.key === "Escape" && !$("#detail").hidden) return closeDetail();
    const busy = ev.target.closest("button, input, a, summary");
    const step = 60;
    const pan = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[ev.key];
    const sel = d3.select(canvas);
    if (pan && !busy) {
      ev.preventDefault();
      sel.transition().duration(120).call(zoom.translateBy, pan[0] / T.k, pan[1] / T.k);
    } else if ((ev.key === "+" || ev.key === "=") && !busy) sel.transition().duration(150).call(zoom.scaleBy, 1.6);
    else if (ev.key === "-" && !busy) sel.transition().duration(150).call(zoom.scaleBy, 1 / 1.6);
    else if ((ev.key === "Enter" || ev.key === " ") && !busy) {
      ev.preventDefault();
      if (S.phase === "pick" && S.sel) S.mode === "multi" ? mpDrop() : drop();
      else if (S.phase === "verdict") $("#sheetActions .btn.primary")?.click();
      else if (S.phase === "person") $("#personSheet .btn.primary")?.click();
    }
  });
  $("#zoomCtl").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-zoom]");
    if (!b) return;
    const t = d3.select(canvas).transition().duration(220);
    if (b.dataset.zoom === "in") t.call(zoom.scaleBy, 1.8);
    else if (b.dataset.zoom === "out") t.call(zoom.scaleBy, 1 / 1.8);
    else t.call(zoom.transform, d3.zoomIdentity);
  });

  function renderPick() {
    const box = $("#pick");
    box.replaceChildren();
    if (!S.sel) {
      box.append(el("span", "pick-hint", "Tap the map to place your pin"));
      $("#dropBtn").disabled = true;
      return;
    }
    const c = E.BY_ID[S.sel.id];
    if (settings.names) {
      box.append(`${c.flag} ${c.name}`);
      if (S.sel.part) box.append(el("span", "sub", ` · ${S.sel.part}`));
    } else box.append(el("span", "pick-hint", "Pin placed. Tap to move it."));
    $("#dropBtn").disabled = false;
  }

  // =====================================================================
  // Game flow
  // =====================================================================
  // ---------- Today's Avdle: 5 countries, then 3 people, then 3 dates. Same for everyone, new every day. ----------
  const dailyPeopleFor = (key) => P.draw(E.seededRng(`avdle-people-${key}`), 3, new Set(), "rising");
  function dailyYears(key) {
    try {
      return JSON.parse(localStorage.getItem("warpath.daily." + key) || "[]") || [];
    } catch {
      return [];
    }
  }
  function dailyState(key) {
    const prompts = E.dailyPrompts(key);
    const saved = store.get("daily." + key, null);
    const picks = saved?.picks || [];
    // ignore saves from an older version of the prompt list
    const places = picks.every((p, i) => prompts[i] && p.prompt === prompts[i].id) ? picks : [];
    return { prompts, places, people: store.get("dailyPeople." + key, []), years: dailyYears(key) };
  }
  const sumPts = (a) => a.reduce((s, p) => s + ((p && p.points) || 0), 0);
  // In Today's Avdle each of the three parts is worth the same: up to 5,000 points.
  //   countries: 5 × up to 1,000, by how rare your right answer is (as in Maple)
  //   people:    3 × up to 1,667 for naming them (half with a hint or the 4 options)
  //   dates:     3 × up to 1,667, by how close your year is
  const DAILY_SHARE = 5000 / 3;
  const dailyPeoplePts = (a) =>
    Math.round(a.reduce((s, p) => s + (p && p.correct ? DAILY_SHARE * Math.min(1, (p.points || 0) / ((P.TIERS[p.tier] || {}).points || p.points || 1)) : 0), 0));
  const dailyYearPts = (a) => Math.round(a.reduce((s, r) => s + (r && r.points ? DAILY_SHARE * Math.min(1, r.points / (r.max || 1000)) : 0), 0));
  const dailyParts = (st) => ({ places: sumPts(st.places), people: dailyPeoplePts(st.people), years: dailyYearPts(st.years) });
  const dailyTotal = (key) => {
    const d = dailyParts(dailyState(key));
    return d.places + d.people + d.years;
  };
  const dailyDone = (st) => st.places.length >= 5 && st.people.length >= 3 && st.years.length >= 3;
  function startDaily() {
    const key = E.localDateKey();
    S.dailyKey = key;
    const st = dailyState(key);
    const go = () => {
      if (st.places.length < 5) return startDailyPlaces(st);
      if (st.people.length < 3) return startDailyPeople(key, st);
      if (st.years.length < 3) return startDailyYears(key);
      showDailyCamp();
    };
    if (!st.places.length && !st.people.length && !st.years.length) showHowTo("daily", go);
    else go();
  }
  function startDailyPlaces(st) {
    S.mode = "daily";
    S.daily = null;
    S.prompts = st.prompts;
    S.picks = st.places.slice();
    S.idx = S.picks.length;
    enterGame();
  }
  async function startDailyPeople(key, st) {
    hideAllPanels();
    if (!P.LIST) toast("Loading famous people…");
    try {
      await loadPeople();
    } catch {
      toast("Couldn't load the famous people list. Check your connection.");
      return showHome();
    }
    S.mode = "people";
    S.daily = key;
    S.peopleInfinite = false;
    S.recorded = true;
    S.people = dailyPeopleFor(key);
    S.picks = st.people.slice();
    S.idx = S.picks.length;
    showPerson();
  }
  function startDailyYears(key) {
    if (!window.WarpathUI) return showDailyCamp();
    showHome();
    window.WarpathUI.open({ daily: { key, number: E.dailyNumber(key), onDone: () => startDaily() } });
  }
  async function showDailyCamp() {
    const key = S.dailyKey || E.localDateKey();
    const st = dailyState(key);
    if (st.people.length && !P.LIST) {
      try {
        await loadPeople();
      } catch {}
    }
    S.mode = "daily";
    S.daily = null;
    S.dailyKey = key;
    S.prompts = st.prompts;
    S.picks = st.places.slice();
    S.idx = S.picks.length;
    stopTimer();
    recordStats();
    S.phase = "idle";
    S.sel = null;
    paint = { tiers: null, pick: null, pickTier: null };
    hideAllPanels();
    $("#zoomCtl").hidden = true;
    $("#runInfo").hidden = true;
    requestDraw();
    const n = E.dailyNumber(key);
    const parts = dailyParts(st);
    const total = parts.places + parts.people + parts.years;
    const WP = window.Warpath;
    const rowP = st.places.map((p) => (p.correct ? TIERS[p.tier].emoji : "⬛")).join("");
    const rowH = st.people.map((p) => (p.correct ? P.TIERS[p.tier].emoji : "⬛")).join("");
    const rowY = st.years.map((r) => (WP ? WP.TIERS[r.tier].emoji : "")).join("");
    $("#campEyebrow").textContent = `Today's Avdle #${n}`;
    $("#campScore").textContent = `${fmt(total)} pts`;
    $("#campEmoji").textContent = `🌍 ${rowP}   👤 ${rowH}   📅 ${rowY}`;
    const actions = $("#campActions");
    actions.replaceChildren();
    const btn = (label, primary, fn) => {
      const b = el("button", "btn" + (primary ? " primary" : ""), label);
      b.addEventListener("click", fn);
      actions.append(b);
    };
    btn("See the country answers on the map", true, () => showReview(0));
    btn("Share", false, async () => {
      const url = /^https?:/.test(location.href) ? `\n${location.origin}${location.pathname}` : "";
      const text = `Today's Avdle #${n} · ${fmt(total)} pts\n🌍 ${rowP}\n👤 ${rowH}\n📅 ${rowY}${url}`;
      try {
        if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
        else {
          await navigator.clipboard.writeText(text);
          toast("Result copied to clipboard");
        }
      } catch {
        toast("Couldn't share from here.");
      }
    });
    btn("Play Maple", false, chooseMaple);
    btn("Home", false, showHome);

    const list = $("#campList");
    list.replaceChildren();
    const head = (t) => list.append(el("li", "ans-head", t));
    head(`🌍 Countries · ${fmt(parts.places)} pts`);
    st.places.forEach((pick, i) => {
      const p = st.prompts[i];
      if (!p) return;
      const li = el("li");
      li.append(el("p", "ans-prompt", p.text));
      const row = el("div", "ans-pick");
      const c = pick.country ? E.BY_ID[pick.country] : null;
      row.append(el("span", null, c ? `${c.flag} ${c.name}` : "No pin"));
      row.append(el("span", pick.correct ? `chip t${pick.tier}` : "chip", pick.correct ? `${TIERS[pick.tier].label} +${fmt(pick.points)}` : "+0"));
      li.append(row);
      const view = el("button", "link-btn", `View all ${p.answers.length} answers on the map →`);
      view.addEventListener("click", () => showReview(i));
      li.append(view);
      list.append(li);
    });
    head(`👤 Famous people · ${fmt(parts.people)} pts`);
    st.people.forEach((pick) => {
      const person = P.BY_ID && P.BY_ID[pick.person];
      const li = el("li");
      li.append(el("p", "ans-prompt", person ? person.name : "A famous person"));
      const row = el("div", "ans-pick");
      row.append(el("span", null, pick.guess ? `You said: ${pick.guess}` : "No answer"));
      row.append(el("span", pick.correct ? `chip t${pick.tier}` : "chip", pick.correct ? `+${fmt(pick.points)}` : "+0"));
      li.append(row);
      if (person) {
        const view = el("button", "link-btn", "See where they lived and died →");
        view.addEventListener("click", () => showPersonReveal(person, pick, "Back to results", showDailyCamp));
        li.append(view);
      }
      list.append(li);
    });
    head(`📅 Dates · ${fmt(parts.years)} pts`);
    st.years.forEach((r) => {
      const ev = WP && WP.LIST[r.event];
      const li = el("li");
      li.append(el("p", "ans-prompt", ev ? ev.text : "A moment in history"));
      const row = el("div", "ans-pick");
      row.append(el("span", null, ev ? `${WP.yearText(ev.y)} · you said ${r.guess != null ? WP.yearText(r.guess) : "nothing"}` : ""));
      row.append(el("span", "chip", `+${fmt(r.points)}`));
      li.append(row);
      list.append(li);
    });
    $("#camp").hidden = false;
    $("#camp").scrollTop = 0;
    startCountdown();
  }
  function startUnlimited(n) {
    S.mode = "unlimited";
    S.recorded = false;
    S.runNo = stats.unlimited.runs + 1;
    const count = typeof n === "number" && n > 0 ? n : store.get("lenMaple", 5) || 5;
    S.prompts = E.drawPrompts(Math.random, count, new Set(SEEN_MAP.ids()));
    S.picks = [];
    S.idx = 0;
    enterGame();
  }
  // Infinite: one prompt at a time, every answer shown straight away, and it never ends.
  function startInfinite() {
    S.mode = "infinite";
    S.prompts = E.drawPrompts(Math.random, 1, new Set(SEEN_MAP.ids()));
    S.picks = [];
    S.idx = 0;
    enterGame();
  }
  function nextInfinite() {
    const seen = new Set([...SEEN_MAP.ids(), ...S.prompts.map((p) => p.id)]);
    S.prompts.push(E.drawPrompts(Math.random, 1, seen)[0]);
    S.idx = S.prompts.length - 1;
    showPrompt();
  }
  function startPractice() {
    S.mode = "practice";
    S.prompts = E.drawPrompts(Math.random, 1, new Set(SEEN_MAP.ids()));
    S.picks = [];
    S.idx = 0;
    enterGame();
  }

  function hideAllPanels() {
    for (const id of ["#promptCard", "#dock", "#sheet", "#review", "#detail", "#home", "#camp", "#mpBoard", "#lobby", "#mpOver", "#guessDock", "#yearDock", "#personSheet", "#promptHint"]) {
      const n = $(id);
      if (n) n.hidden = true;
    }
    $("#dropBtn").hidden = false;
    document.querySelector("#dock .skip-btn")?.remove();
    $("#exitBtn").hidden = false; // every screen but home has a way out
    document.body.classList.add("in-game"); // a quieter top bar while you play
    if (!S.keepDots) dotWorld(false); // leaving a Dates question: the dots fly away and the normal map comes back
  }
  // The dot-matrix world behind Dates questions (drawn by Warpath).
  function dotWorld(on, clue) {
    const UI = window.WarpathUI;
    if (!UI || !UI.backdropShow) return;
    if (!on) return UI.backdropHide();
    S.dotN = (S.dotN || 0) + 1;
    return UI.backdropShow({ clue, index: S.dotN, area: dotArea });
  }
  function dotArea() {
    const card = $("#promptCard");
    const dock = !$("#yearDock").hidden ? $("#yearDock") : !$("#sheet").hidden ? $("#sheet") : null;
    const top = card && !card.hidden ? card.getBoundingClientRect().bottom + 4 : $("#topbar").getBoundingClientRect().bottom;
    const bottom = dock ? dock.getBoundingClientRect().top - 4 : window.innerHeight;
    return { top, bottom };
  }
  function enterGame() {
    hideAllPanels();
    $("#runInfo").hidden = false;
    $("#zoomCtl").hidden = false;
    showPrompt();
  }

  function modeLabel() {
    if (S.mode === "multi") return `Room ${MP.room ? MP.room.code : ""}`;
    if (S.mode === "mix") return S.surprise ? "🎲 Surprise me" : `∞ Mix · ${(S.mixLog || []).length} answered`;
    if (S.mode === "daily") return `Today's Avdle #${E.dailyNumber(S.dailyKey)} · countries`;
    if (S.mode === "people" && S.daily) return `Today's Avdle #${E.dailyNumber(S.daily)} · people`;
    if (S.mode === "people" && S.peopleInfinite) return `∞ Lifle · ${S.picks.length} answered`;
    if (S.mode === "unlimited") return `Maple · game ${S.runNo}`;
    if (S.mode === "infinite") return `∞ Maple · ${S.picks.length} answered`;
    if (S.mode === "people") return `Lifle · ${{ veryeasy: "very easy", easy: "easy", medium: "medium", hard: "hard", rising: "rising" }[store.get("peopleLevel", "rising")]} · game ${S.runNo}`;
    return "Practice";
  }
  const runScore = () => (S.mode === "mix" ? (S.mixLog || []).reduce((s, x) => s + x.points, 0) : S.picks.reduce((s, p) => s + p.points, 0));
  const updateScore = () =>
    ($("#scoreLabel").textContent = S.mode === "practice" ? "" : `${fmt(S.mode === "multi" ? mpMyScore() : runScore())} pts`);

  function showPrompt() {
    $("#promptCard").classList.remove("life");
    const p = S.prompts[S.idx];
    S.sel = null;
    S.phase = "pick";
    paint = { tiers: null, pick: null, pickTier: null };
    $("#modeLabel").textContent = modeLabel();
    updateScore();
    $("#promptCount").textContent = S.mode === "practice" ? "Practice" : S.mode === "infinite" ? `∞ Prompt ${S.idx + 1}` : `Prompt ${S.idx + 1} of ${S.prompts.length}`;
    $("#promptFamily").textContent = E.FAMILY_LABEL[p.family] || "";
    $("#promptText").textContent = p.text;
    $("#promptNote").textContent = p.note;
    hideAllPanels();
    $("#runInfo").hidden = false;
    $("#zoomCtl").hidden = false;
    $("#promptCard").hidden = false;
    $("#dock").hidden = false;
    renderPick();
    startTimer();
    markSeen(p.id);
    d3.select(canvas).transition().duration(300).call(zoom.transform, d3.zoomIdentity);
    requestDraw();
  }

  // what this player has been asked lately: a Set by stable id (js/qbank.js), one lookup per check
  function markSeen(id) {
    SEEN_MAP.add(id);
  }

  let timerId = null;
  function startTimer() {
    stopTimer();
    const t = $("#timer");
    if (!settings.timer || S.mode === "practice") {
      t.hidden = true;
      return;
    }
    S.deadline = Date.now() + 60000;
    t.hidden = false;
    const tick = () => {
      const left = Math.max(0, Math.ceil((S.deadline - Date.now()) / 1000));
      t.textContent = `0:${String(left).padStart(2, "0")}`;
      t.classList.toggle("low", left <= 10);
      if (left === 0) {
        stopTimer();
        drop(true);
      }
    };
    tick();
    timerId = setInterval(tick, 250);
  }
  function stopTimer() {
    clearInterval(timerId);
    timerId = null;
  }

  function drop(timedOut = false) {
    if (S.phase !== "pick") return;
    stopTimer();
    const p = S.prompts[S.idx];
    const res = S.sel ? E.judge(p, S.sel.id) : { correct: false, tier: null, points: 0 };
    const pick = { prompt: p.id, country: S.sel?.id ?? null, ...res, timedOut: timedOut && !S.sel };
    $("#dock").hidden = true;
    if (S.mode === "practice") {
      S.picks = [pick];
      return showReview(0); // practice shows every answer straight away
    }
    if (S.mode === "infinite" || S.mode === "mix") {
      S.picks[S.idx] = pick;
      if (S.mode === "mix") S.mixLog.push({ kind: "places", id: p.id, points: pick.points });
      return showReview(S.idx); // infinite also shows every answer straight away
    }
    S.picks.push(pick);
    if (S.mode === "daily") store.set("daily." + S.dailyKey, { picks: S.picks });
    S.phase = "verdict";
    paint = { tiers: null, pick: pick.country, pickTier: pick.tier };
    updateScore();
    showVerdict(p, pick);
    requestDraw();
  }

  // After each pick: only your verdict. The full answer map comes at the end of the run.
  function showVerdict(p, pick) {
    const chip = $("#verdictChip");
    const c = pick.country ? E.BY_ID[pick.country] : null;
    if (pick.correct) {
      chip.className = `chip t${pick.tier}`;
      chip.textContent = TIERS[pick.tier].label;
      $("#verdictPoints").textContent = `+${fmt(pick.points)}`;
    } else {
      chip.className = "chip";
      chip.textContent = pick.timedOut ? "Out of time" : "Off the map";
      $("#verdictPoints").textContent = "+0";
    }
    $("#verdictTitle").textContent = c ? `${c.flag} ${c.name}` : "No pin dropped";
    $("#verdictWhy").textContent = c ? E.explain(p, c.id).text : `${p.answers.length} countries would have counted. You'll see them all at the end.`;

    const actions = $("#sheetActions");
    actions.replaceChildren();
    const btn = (label, primary, fn) => {
      const b = el("button", "btn" + (primary ? " primary" : ""), label);
      b.addEventListener("click", fn);
      actions.append(b);
      return b;
    };
    if (c) btn(`About ${c.name}`, false, () => openCountry(c.id, p));
    const last = S.idx === S.prompts.length - 1;
    btn(last ? (S.mode === "daily" ? "Next: famous people ▶" : "See results") : "Next prompt", true, () => {
      S.idx++;
      if (S.idx >= S.prompts.length) S.mode === "daily" ? startDaily() : showCamp();
      else showPrompt();
    });
    $("#sheet").hidden = false;
    actions.querySelector(".btn.primary").focus({ preventScroll: true });
  }

  // =====================================================================
  // Review: every answer for a prompt, painted on the map
  // =====================================================================
  const promptAt = (i) => S.prompts[i] || E.BY_PROMPT[S.picks[i].prompt];

  function showReview(i) {
    if (S.mode !== "multi") S.reviewRounds = null;
    S.reviewIdx = i;
    S.phase = "review";
    const pick = S.picks[i];
    const p = promptAt(i);
    hideAllPanels();
    $("#runInfo").hidden = false;
    $("#zoomCtl").hidden = false;
    $("#modeLabel").textContent = modeLabel();
    updateScore();
    paint = { tiers: p.tiers, pick: pick.country, pickTier: pick.tier };
    if (S.mode === "multi") {
      paint.pins = mpPinsForRound(i);
    }

    const practice = S.mode === "practice";
    const infinite = S.mode === "infinite" || S.mode === "mix";
    $("#revCount").textContent = practice ? "Practice" : S.mode === "mix" ? `∞ Question ${S.mixLog.length} · ${fmt(runScore())} pts` : infinite ? `∞ Prompt ${i + 1} · ${fmt(runScore())} pts` : `Answers ${i + 1} of ${S.picks.length}`;
    $("#revPrev").hidden = $("#revNext").hidden = practice || infinite;
    $("#revPrev").disabled = i === 0;
    $("#revNext").disabled = i >= S.picks.length - 1;
    $("#revPrompt").textContent = p.text;

    const pickBox = $("#revPick");
    pickBox.replaceChildren();
    if (pick.country) {
      const c = E.BY_ID[pick.country];
      pickBox.append(el("span", null, "Your pin:"));
      const b = el("button", "link-btn", `${c.flag} ${c.name}`);
      b.addEventListener("click", () => openCountry(c.id));
      pickBox.append(b);
      pickBox.append(el("span", pick.correct ? `chip t${pick.tier}` : "chip", pick.correct ? `${TIERS[pick.tier].label} +${fmt(pick.points)}` : "Off the map +0"));
    } else pickBox.append(el("span", null, pick.timedOut ? "Out of time: no pin." : "No pin dropped."));

    const legend = $("#revLegend");
    legend.replaceChildren();
    const groups = E.answersByTier(p);
    legend.append(el("span", null, `${p.answers.length} answers:`));
    TIERS.forEach((t, ti) => {
      if (!groups[ti].length) return;
      const s = el("span");
      s.append(el("i", `dot-t${ti}`), `${t.label} ${groups[ti].length}`);
      legend.append(s);
    });

    const chips = $("#revAnswers");
    chips.replaceChildren();
    // rarest first: that's where the learning is
    for (let ti = TIERS.length - 1; ti >= 0; ti--) {
      if (!groups[ti].length) continue;
      const row = el("div", "tier-row");
      row.append(el("b", `t${ti}`, `${TIERS[ti].label} · ${fmt(TIERS[ti].points)}`));
      for (const id of groups[ti]) {
        const c = E.BY_ID[id];
        const b = el("button", "ans-chip" + (id === pick.country ? " mine" : ""));
        b.append(el("i", `dot-t${ti}`), `${c.flag} ${c.name}`);
        b.addEventListener("click", () => openCountry(id));
        row.append(b);
      }
      chips.append(row);
    }

    const topic = $("#revTopic");
    topic.hidden = !p.topic;
    if (p.topic) {
      topic.textContent = `Learn more: ${p.topic} →`;
      topic.onclick = () => openTopic(p.topic);
    }

    const actions = $("#revActions");
    actions.replaceChildren();
    const btn = (label, primary, fn) => {
      const b = el("button", "btn" + (primary ? " primary" : ""), label);
      b.addEventListener("click", fn);
      actions.append(b);
    };
    if (practice) {
      btn("Try again", false, () => {
        S.picks = [];
        showPrompt();
      });
      btn("New prompt", true, startPractice);
    } else if (S.mode === "mix" && S.surprise) {
      btn("Back home", false, S.surprise.onStop);
      btn("Next surprise 🎲", true, S.surprise.onNext);
    } else if (infinite) {
      btn("Stop", false, showHome);
      btn(S.mode === "mix" ? "Next question" : "Next prompt", true, S.mode === "mix" ? nextMix : nextInfinite);
    } else if (S.mode === "multi") btn("Standings", true, mpOver);
    else btn("Results", true, S.mode === "daily" ? showDailyCamp : showCamp);

    $("#review").hidden = false;
    $("#review").scrollTop = 0;
    d3.select(canvas).transition().duration(300).call(zoom.transform, d3.zoomIdentity);
    requestDraw();
  }
  $("#revPrev").addEventListener("click", () => S.reviewIdx > 0 && showReview(S.reviewIdx - 1));
  $("#revNext").addEventListener("click", () => S.reviewIdx < S.picks.length - 1 && showReview(S.reviewIdx + 1));

  // =====================================================================
  // Learn more: country or topic panel
  // =====================================================================
  const wikiCache = new Map();
  function wikiSummary(title) {
    if (wikiCache.has(title)) return wikiCache.get(title);
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`;
    const job = fetch(url, { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    wikiCache.set(title, job);
    return job;
  }
  function renderWiki(box, title) {
    box.replaceChildren(el("p", "small", "Loading from Wikipedia…"));
    wikiSummary(title).then((w) => {
      box.replaceChildren();
      if (!w || !w.extract) {
        box.append(el("p", "small", "Couldn't reach Wikipedia right now."));
        return;
      }
      if (w.thumbnail?.source) {
        const img = el("img");
        img.src = w.thumbnail.source;
        img.alt = "";
        img.loading = "lazy";
        box.append(img);
      }
      box.append(el("p", null, w.extract));
      const a = el("a", null, "Read the full article on Wikipedia →");
      a.href = w.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`;
      a.target = "_blank";
      a.rel = "noopener";
      box.append(a);
    });
  }

  function openCountry(id, promptOverride) {
    const prompt = promptOverride || (S.phase === "review" ? promptAt(S.reviewIdx) : null);
    const prof = E.profile(id);
    const c = prof.country;
    const body = $("#detailBody");
    body.replaceChildren();
    body.append(el("h3", null, `${c.flag} ${c.name}`));

    if (prompt) {
      const ex = E.explain(prompt, id);
      const why = el("div", "why " + (ex.correct ? "yes" : "no"));
      const head = el("p");
      head.style.margin = "0 0 6px";
      head.append(el("span", ex.correct ? `chip t${ex.tier}` : "chip", ex.correct ? `${TIERS[ex.tier].label} · ${fmt(TIERS[ex.tier].points)} pts` : "Not an answer"));
      const text = el("p", null, ex.text);
      text.style.margin = "0";
      why.append(head, text);
      body.append(why);
      if (prompt.source) body.append(el("p", "small", `Source: ${prompt.source}`));
    }

    body.append(el("h4", null, "Facts"));
    const dl = el("dl", "facts");
    for (const [k, v] of prof.rows) dl.append(el("dt", null, k), el("dd", null, v));
    body.append(dl);

    if (prof.trivia.length) {
      body.append(el("h4", null, "Did you know"));
      const ul = el("ul", "trivia");
      for (const t of prof.trivia.slice(0, 10)) ul.append(el("li", null, t.text));
      body.append(ul);
    }

    body.append(el("h4", null, `About ${c.name}`));
    const wiki = el("div", "wiki");
    body.append(wiki);
    renderWiki(wiki, prof.wiki);

    $("#detail").hidden = false;
    $("#detail").scrollTop = 0;
    if (S.phase === "review") zoomToCountry(id);
  }

  function openTopic(title) {
    const body = $("#detailBody");
    body.replaceChildren(el("h3", null, title));
    const wiki = el("div", "wiki");
    body.append(wiki);
    renderWiki(wiki, title);
    $("#detail").hidden = false;
    $("#detail").scrollTop = 0;
  }
  function closeDetail() {
    $("#detail").hidden = true;
  }
  $("#detailClose").addEventListener("click", closeDetail);

  // =====================================================================
  // Results
  // =====================================================================
  function recordStats() {
    const total = S.mode === "daily" ? dailyTotal(S.dailyKey) : runScore();
    if (S.mode === "daily") {
      const saved = store.get("daily." + S.dailyKey, {});
      if (saved.recorded) return;
      const d = stats.daily;
      const prev = d.lastKey ? E.dailyNumber(d.lastKey) : null;
      const now = E.dailyNumber(S.dailyKey);
      d.streak = prev === now - 1 ? d.streak + 1 : 1;
      d.maxStreak = Math.max(d.maxStreak, d.streak);
      d.played++;
      d.best = Math.max(d.best, total);
      d.lastKey = S.dailyKey;
      if (PF) PF.record("daily", total, `${fmt(total)} pts`);
      store.set("daily." + S.dailyKey, { ...saved, picks: S.picks, recorded: true });
    } else if (S.mode === "unlimited" && !S.recorded) {
      S.recorded = true;
      stats.unlimited.runs++;
      stats.unlimited.best = Math.max(stats.unlimited.best, total);
      if (PF) PF.record("maple", total, `${fmt(total)} pts`);
    }
    store.set("stats", stats);
  }

  function shareText() {
    const row = S.picks.map((p) => (p.correct ? TIERS[p.tier].emoji : "⬛")).join("");
    const head = S.mode === "daily" ? `Avdle Daily #${E.dailyNumber(S.dailyKey)}` : "Avdle · Maple";
    const url = /^https?:/.test(location.href) ? `\n${location.origin}${location.pathname}` : "";
    return `${head} · ${fmt(runScore())} pts\n${row}${url}`;
  }

  function showCamp() {
    stopTimer();
    recordStats();
    S.phase = "idle";
    S.sel = null;
    paint = { tiers: null, pick: null, pickTier: null };
    hideAllPanels();
    $("#zoomCtl").hidden = true;
    $("#runInfo").hidden = true;
    requestDraw();

    $("#campEyebrow").textContent = S.mode === "daily" ? `Daily #${E.dailyNumber(S.dailyKey)} · expedition logged` : `Maple · game ${S.runNo}`;
    $("#campScore").textContent = `${fmt(runScore())} pts`;
    $("#campEmoji").textContent = S.picks.map((p) => (p.correct ? TIERS[p.tier].emoji : "⬛")).join(" ");

    const actions = $("#campActions");
    actions.replaceChildren();
    const btn = (label, primary, fn) => {
      const b = el("button", "btn" + (primary ? " primary" : ""), label);
      b.addEventListener("click", fn);
      actions.append(b);
    };
    btn("See all answers on the map", true, () => showReview(0));
    btn("Share", false, async () => {
      const text = shareText();
      try {
        if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
        else {
          await navigator.clipboard.writeText(text);
          toast("Result copied to clipboard");
        }
      } catch {
        toast("Couldn't share from here.");
      }
    });
    btn(S.mode === "unlimited" ? "Play again" : "Play Maple", false, startUnlimited);
    btn("Home", false, showHome);

    const list = $("#campList");
    list.replaceChildren();
    S.picks.forEach((pick, i) => {
      const p = promptAt(i);
      if (!p) return;
      const li = el("li");
      li.append(el("p", "ans-prompt", p.text));
      const row = el("div", "ans-pick");
      const c = pick.country ? E.BY_ID[pick.country] : null;
      row.append(el("span", null, c ? `${c.flag} ${c.name}` : "No pin"));
      row.append(el("span", pick.correct ? `chip t${pick.tier}` : "chip", pick.correct ? `${TIERS[pick.tier].label} +${fmt(pick.points)}` : "+0"));
      li.append(row);
      if (c) li.append(el("p", "ans-why", E.explain(p, c.id).text));
      const view = el("button", "link-btn", `View all ${p.answers.length} answers on the map →`);
      view.addEventListener("click", () => showReview(i));
      li.append(view);
      list.append(li);
    });
    $("#camp").hidden = false;
    $("#camp").scrollTop = 0;
    startCountdown();
  }

  let cdId = null;
  function startCountdown() {
    clearInterval(cdId);
    const out = $("#countdown");
    if (S.mode !== "daily") {
      out.textContent = "";
      return;
    }
    const tick = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const s = Math.max(0, Math.floor((next - now) / 1000));
      const pad = (n) => String(n).padStart(2, "0");
      out.textContent = `Next Avdle in ${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
    };
    tick();
    cdId = setInterval(tick, 1000);
  }

  // =====================================================================
  // Home
  // =====================================================================
  function showHome() {
    S.surprise = null;
    if (MP.creds) mpLeave(true);
    stopTimer();
    clearInterval(cdId);
    S.phase = "idle";
    S.sel = null;
    paint = { tiers: null, pick: null, pickTier: null };
    hideAllPanels();
    $("#zoomCtl").hidden = true;
    $("#runInfo").hidden = true;
    requestDraw();

    const key = E.localDateKey();
    const today = E.dailyPrompts(key).map((p) => p.id);
    const saved = store.get("daily." + key, null);
    const valid = saved?.picks?.length && saved.picks.every((p, i) => p.prompt === today[i]);
    const n = valid ? saved.picks.length : 0;
    $("#dailyNum").textContent = `#${E.dailyNumber(key)}`;
    const dst = dailyState(key);
    const dn = dst.places.length + dst.people.length + dst.years.length;
    if (dailyDone(dst)) $("#dailyDesc").textContent = `Done: ${fmt(dailyTotal(key))} pts. Tap to see your results.`;
    else if (dn > 0) $("#dailyDesc").textContent = `In progress: ${dn} of 11 answered. Tap to resume.`;
    else $("#dailyDesc").textContent = "5 countries, 3 people and 3 dates. Same for everyone, new every day.";
    // today's progress, one dot per question
    const dots = (id, list, total, ok) => {
      const box = $(id);
      if (!box) return;
      box.replaceChildren();
      for (let i = 0; i < total; i++) box.append(el("b", i < list.length ? (ok(list[i]) ? "hit" : "miss") : ""));
    };
    dots("#ddPlaces", dst.places, 5, (p) => p.correct);
    dots("#ddPeople", dst.people, 3, (p) => p.correct);
    dots("#ddYears", dst.years, 3, (r) => r.points > 0);
    paintMe();

    const fams = [...new Set(Object.keys(E.FAMILIES).map((f) => E.FAMILY_LABEL[f]))];
    $("#topics").textContent = `${fmt(E.POOL.length)} prompts across ${fams.join(", ").toLowerCase()}, plus over 3,000 famous people.`;

    const row = $("#statsRow");
    row.replaceChildren();
    if (stats.daily.played || stats.unlimited.runs) {
      for (const [v, l] of [[stats.daily.played, "Dailies played"], [stats.daily.streak, "Streak"], [fmt(stats.daily.best), "Best daily"], [fmt(stats.unlimited.best), "Best run"]]) {
        const s = el("div", "stat");
        s.append(el("strong", null, String(v)), el("span", null, l));
        row.append(s);
      }
    }
    $("#home").hidden = false;
    $("#exitBtn").hidden = true;
    document.body.classList.remove("in-game");
    $("#home").scrollTop = 0;
  }

  // =====================================================================
  // Multiplayer: rooms on the Longshot server (server/server.js)
  // The server draws the prompts, runs the clock and scores every pick.
  // =====================================================================
  const canMulti = /^https?:$/.test(location.protocol);
  const PLAYER_COLORS = ["#c0392b", "#2563eb", "#16a34a", "#7c3aed", "#0d9488", "#db2777", "#475569", "#9a3412"];
  const MP = { ws: null, room: null, me: null, creds: null, shown: null, retry: null, pendingOpen: null };
  const CRED_KEY = "longshot.mp";
  function mpLoadCreds() {
    try {
      return JSON.parse(sessionStorage.getItem(CRED_KEY));
    } catch {
      return null;
    }
  }
  function mpSaveCreds(c) {
    try {
      if (c) sessionStorage.setItem(CRED_KEY, JSON.stringify(c));
      else sessionStorage.removeItem(CRED_KEY);
    } catch {}
  }
  const mpPlayers = () => (MP.room ? MP.room.players : []);
  const mpColor = (id) => PLAYER_COLORS[Math.max(0, mpPlayers().findIndex((p) => p.id === id)) % PLAYER_COLORS.length];
  const mpMe = () => mpPlayers().find((p) => p.id === MP.me);
  function mpMyScore() {
    return mpMe()?.score || 0;
  }
  const mpSend = (m) => {
    if (MP.ws && MP.ws.readyState === 1) MP.ws.send(JSON.stringify(m));
  };

  function mpConnect(onOpen) {
    if (MP.ws && MP.ws.readyState === 1) return onOpen?.();
    if (MP.ws && MP.ws.readyState === 0) return void (MP.pendingOpen = onOpen);
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
    MP.ws = ws;
    MP.pendingOpen = onOpen;
    ws.onopen = () => {
      $("#mpStatus").textContent = "";
      const f = MP.pendingOpen;
      MP.pendingOpen = null;
      f?.();
    };
    ws.onmessage = (ev) => {
      let m;
      try {
        m = JSON.parse(ev.data);
      } catch {
        return;
      }
      mpMessage(m);
    };
    ws.onclose = () => {
      if (MP.ws !== ws) return;
      MP.ws = null;
      if (!MP.creds) {
        $("#mpStatus").textContent = "Couldn't reach the server.";
        return;
      }
      $("#mpStatus").textContent = "Connection lost. Reconnecting…";
      toast("Connection lost. Reconnecting…");
      clearTimeout(MP.retry);
      MP.retry = setTimeout(() => MP.creds && mpConnect(() => mpSend({ t: "rejoin", ...MP.creds })), 1500);
    };
  }

  function mpMessage(m) {
    if (m.t === "error") {
      $("#mpStatus").textContent = m.msg;
      toast(m.msg);
    } else if (m.t === "joined") {
      const ph = window.PartyHook;
      if (ph && AVDLE_CATS[ph.g] && ph.onCode) ph.onCode(m.code);
      MP.creds = { code: m.code, id: m.id, token: m.token };
      mpSaveCreds(MP.creds);
      history.replaceState(null, "", `?room=${m.code}`);
    } else if (m.t === "gone") {
      MP.creds = null;
      MP.room = null;
      mpSaveCreds(null);
      history.replaceState(null, "", location.pathname);
      toast("That room has closed.");
      showLobby();
    } else if (m.t === "hint") {
      if (MP.room && m.round === MP.room.round) showHintText(m.text);
    } else if (m.t === "opts") {
      if (MP.room && m.round === MP.room.round && S.phase === "guess") showOptionNames(m.names || []);
    } else if (m.t === "result" && m.kind === "people") {
      mpPersonResult(m);
    } else if (m.t === "result" && m.kind === "year") {
      mpYearResult(m);
    } else if (m.t === "result") {
      const c = m.country ? E.BY_ID[m.country] : null;
      toast(c ? `${c.flag} ${c.name}: ${m.correct ? `${TIERS[m.tier].label} +${fmt(m.points)}` : "not an answer, +0"}` : "No pin: +0");
    } else if (m.t === "room") {
      MP.room = m;
      MP.me = m.you;
      mpRender();
    }
  }

  function mpRender() {
    const r = MP.room;
    S.mode = "multi";
    if (r.state === "lobby") {
      MP.shown = null;
      return showLobbyRoom();
    }
    if ((r.kind === "people" || r.items?.some((x) => x.kind === "people")) && !P.LIST) {
      loadPeople().then(mpRender, () => toast("Couldn't load the famous people list. Check your connection."));
      return;
    }
    // a person's reveal stays up until you press Next, even if the room has moved on
    if (MP.hold) return mpBoard();
    const key = `${r.state}:${r.round}`;
    if (MP.shown !== key) {
      MP.shown = key;
      if (r.state === "round") mpRound();
      else mpOver();
    } else if (r.state === "over" && !$("#mpOver").hidden) mpOver();
    mpBoard();
  }

  // ---------- lobby ----------
  function showLobby(code) {
    S.mode = "multi";
    S.phase = "idle";
    hideAllPanels();
    $("#runInfo").hidden = true;
    $("#zoomCtl").hidden = true;
    $("#lobby").hidden = false;
    if (MP.room && MP.room.state === "lobby") return showLobbyRoom();
    $("#lobbyJoin").hidden = false;
    $("#lobbyRoom").hidden = true;
    $("#mpBack").hidden = false;
    $("#mpBack").textContent = "← Back to home";
    $("#mpStatus").textContent = "";
    $("#mpOffline").hidden = canMulti;
    $("#mpCreate").disabled = $("#mpJoin").disabled = !canMulti;
    $("#mpName").value = (PF && PF.name()) || store.get("name", "");
    drawLobby();
    if (code) $("#mpCode").value = String(code).toUpperCase().slice(0, 4);
    ($("#mpName").value ? $("#mpCode").value ? $("#mpJoin") : $("#mpCreate") : $("#mpName")).focus();
  }

  function showLobbyRoom() {
    const r = MP.room;
    hideAllPanels();
    $("#runInfo").hidden = true;
    $("#zoomCtl").hidden = true;
    $("#lobby").hidden = false;
    $("#lobbyJoin").hidden = true;
    $("#lobbyRoom").hidden = false;
    $("#mpBack").hidden = true;
    $("#mpRoomCode").textContent = r.code;
    const ul = $("#mpPlayers");
    ul.replaceChildren();
    for (const p of r.players) {
      const li = el("li", p.connected ? "" : "off");
      const sw = el("span", "swatch");
      sw.style.background = mpColor(p.id);
      li.append(sw, el("span", null, p.name + (p.id === MP.me ? " (you)" : "")));
      const tags = [p.id === r.host ? "host" : "", p.connected ? "" : "offline"].filter(Boolean).join(" · ");
      if (tags) li.append(el("span", "tag", tags));
      ul.append(li);
    }
    const isHost = r.host === MP.me;
    renderRoomSettings($("#roomSettings"), r.settings, isHost, (st) => {
      mpSend({ t: "settings", settings: st });
    }, (r.settings.cats || []).length === 1);
    if ((r.settings.cats || []).includes("people")) loadPeople().catch(() => {});
    $("#mpStart").hidden = !isHost;
    $("#mpWaitHost").hidden = isHost;
    $("#mpStart").textContent = r.players.length < 2 ? "Start (waiting for friends? you can play solo)" : `Start game · ${r.players.length} players`;
    // in a friends room the game starts by itself once everyone is here
    const ph = window.PartyHook;
    if (isHost && ph && AVDLE_CATS[ph.g] && window.Party) window.Party.autoStart(ph.g, r.players.filter((p) => p.connected).length, () => mpSend({ t: "start" }));
  }

  function mpName() {
    const n = $("#mpName").value.trim().slice(0, 20) || "Explorer";
    store.set("name", n);
    if (PF && $("#mpName").value.trim()) PF.setName(n);
    return n;
  }
  // ---------- Play with friends: pick games, set them up, then create (or join any code) ----------
  // Every room is a friends room (js/party.js): the same screen with the code, Copy link and Edit options,
  // whether it plays one quiz game, several one after another, or one party game.
  // Quiz games can be ticked together; a party game (Imposter, Ludo, Bingo) is played on its own.
  const LOBBY_GAMES = [
    ["maple", "🍁", "Maple", "Pin the country", "#d8402c"],
    ["lifle", "★", "Lifle", "Who lived here?", "#5b3fb0"],
    ["warpath", "⚔", "Warpath", "Guess the year, fight", "#07080c"],
    ["kbc", "₹", "Crorepati", "KBC-style quiz", "#0d1550"],
    ["cricketle", "🏏", "Cricketle", "Cricket trivia", "#3f8a2a"],
    ["footble", "⚽", "Footble", "Football trivia", "#1e9b52"],
    ["imposter", "🤫", "Imposter", "Find the bluffer · 3+", "#7a2a6a", true],
    ["ludo", "🎲", "Ludo", "Up to 4 players", "#d0402c", true],
    ["bingo", "🅱", "Bingo", "Everyone gets a card", "#e08a1e", true],
  ];
  const GROUP = new Set(LOBBY_GAMES.filter((x) => x[5]).map((x) => x[0]));
  const LOBBY_LEDE = {
    maple: "Everyone pins a country for the same prompts. Rarer right answers score more.",
    lifle: "Everyone sees the same birth and death pins. Name the person.",
    dates: "Everyone gets the same moments in history. The closer your year, the more you score.",
    warpath: "Same moments, same enemies. The closer your year, the harder you hit.",
    kbc: "Anyone with the code can join. Same 17 questions for everyone; if you're out, watch the others or leave.",
    cricketle: "Everyone bats the same balls: same questions, same order. Most runs wins.",
    footble: "Everyone gets the same chances: same questions, same order. Most points wins.",
    imposter: "Everyone's phone gets the secret word, except the imposter's, which gets a hint word. Give clues, then vote.",
    ludo: "Up to 4 friends, each on their own phone. The computer can play the empty colours.",
    bingo: "Everyone gets their own card, no two the same. First to finish a line and call Bingo wins.",
  };
  const AVDLE_CATS = { maple: ["places"], lifle: ["people"], dates: ["years"] };
  const GAME_NAME = { ...Object.fromEntries(LOBBY_GAMES.map((x) => [x[0], x[2]])), dates: "Dates" };
  // the friends room page hosts the same picker: { list, games, sets, onChange, last }
  let ROOMPICK = null;
  const lobbyPicked = () => {
    if (ROOMPICK) return ROOMPICK.list;
    const l = store.get("lobbyGames", [store.get("lobbyGame", "maple")]).filter((g) => GAME_NAME[g] && g !== "dates");
    const g = l.find((x) => GROUP.has(x));
    return g ? [g] : l.length ? l : ["maple"];
  };
  const setPicked = (l) => {
    store.set("lobbyGames", l);
    if (ROOMPICK) ROOMPICK.list = l;
  };
  // one line per game for the room screen: what the host picked
  function lobbyNote(g) {
    const T = (t) => (t ? `${t} s a question` : "no clock");
    if (AVDLE_CATS[g]) {
      const s = lobbySettings(g);
      return `${s.rounds} questions · ${T(s.timer)}`;
    }
    if (g === "warpath") {
      const s = { rounds: 7, level: 2, timer: 30, ...store.get("wpRoom", {}) };
      return `${s.rounds} moments · ${window.Warpath ? window.Warpath.LEVEL_NAMES[s.level] : ""} · ${T(s.timer)}`;
    }
    if (g === "kbc") {
      const s = kbcRoom();
      if (s.game === "custom") return `Custom: ${s.n} questions · ${T(s.t)}${s.mode === "tough" ? " · tough" : ""}`;
      return s.mode === "tough" ? "Tough questions" : "17 questions, easy to hard, like the show";
    }
    if (g === "imposter") {
      const s = imposterRoom();
      return `${s.imposters > 1 ? `${s.imposters} imposters` : "1 imposter"} · ${s.time ? `${Math.floor(s.time / 60)}:${String(s.time % 60).padStart(2, "0")} to talk` : "no clock"} · ${s.hint ? "hint word for the imposter" : "no hint"} · ${s.cats.length} categories`;
    }
    if (g === "ludo") return store.get("ludoRoom", { cpu: true }).cpu ? "Computer plays empty colours" : "Only people";
    if (g === "bingo") {
      const s = bingoRoom();
      return s.mode === "turns" ? "Take turns cutting numbers · 5 lines wins" : s.caller === "master" ? "Host is the Bingo master" : `Automatic caller · a ball every ${s.speed} s`;
    }
    const api = window.SportsQuiz && window.SportsQuiz.games[g];
    try {
      const su = api.setup();
      return su.fields.map((f) => {
        const o = f.options && f.options.find((y) => y[0] === su.settings[f.key]);
        return o ? o[1] : `${su.settings[f.key]} ${f.label.toLowerCase()}`;
      }).join(" · ");
    } catch {
      return "";
    }
  }
  const imposterRoom = () => {
    const W = window.IMPOSTER_WORDS || {};
    const s = { imposters: 1, hint: true, time: 120, cats: ["indians", "bollywood", "food", "movies"], ...store.get("imposterRoom", {}) };
    if (!(s.imposters >= 1)) s.imposters = 1; // older saves had 0 = auto
    s.cats = s.cats.filter((k) => W[k]);
    if (!s.cats.length) s.cats = Object.keys(W).slice(0, 4);
    return s;
  };
  const kbcRoom = () => ({ mode: "normal", game: "show", n: 10, t: 30, ...store.get("kbcRoom", {}) });
  const bingoRoom = () => ({ mode: "classic", caller: "auto", speed: 5, ...store.get("bingoRoom", {}) });
  function lobbySettings(g) {
    const st = roomDefaults();
    st.cats = (AVDLE_CATS[g] || ["places"]).slice();
    return st;
  }
  // a row of choices; options are [value, label, note?]
  function lobbySeg(box, title, opts, value, onPick) {
    const g = el("div", "set-group");
    g.append(el("p", "set-label", title));
    const seg = el("div", "seg" + (opts.some((o) => o[2]) ? " seg-wide" : ""));
    for (const [v, label, desc] of opts) {
      const b = el("button", "seg-btn" + (v === value ? " on" : ""));
      b.type = "button";
      b.setAttribute("aria-pressed", String(v === value));
      b.append(el("span", "seg-name", label));
      if (desc) b.append(el("span", "seg-desc", desc));
      b.addEventListener("click", () => v !== value && onPick(v));
      seg.append(b);
    }
    g.append(seg);
    box.append(g);
  }
  // one game's own settings
  function gameSettings(box, g) {
    if (AVDLE_CATS[g]) {
      renderRoomSettings(box, lobbySettings(g), true, (st) => {
        const { cats, ...rest } = st;
        store.set("roomSettings", { ...store.get("roomSettings", {}), ...rest });
        drawLobby();
      }, true);
    } else if (g === "warpath") {
      const W = window.Warpath;
      const s = { rounds: 7, level: 2, timer: 30, ...store.get("wpRoom", {}) };
      const set = (k) => (v) => {
        store.set("wpRoom", { ...s, [k]: v });
        drawLobby();
      };
      const RO = [5, 7, 10, 15, 20].map((n) => [n, String(n)]);
      lobbySeg(box, "Number of questions", RO, s.rounds, set("rounds"));
      customBox(box.lastChild.querySelector(".seg"), s.rounds, RO, 1, 50, "Number of questions", set("rounds"));
      lobbySeg(box, "Difficulty", [1, 2, 3, 4, 5].map((v) => [v, W ? W.LEVEL_NAMES[v] : String(v)]), s.level, set("level"));
      lobbySeg(box, "Time per moment", TIMER_OPTS, s.timer, set("timer"));
      customBox(box.lastChild.querySelector(".seg"), s.timer, TIMER_OPTS, 5, 300, "Seconds per moment", set("timer"));
    } else if (g === "imposter") {
      const s = imposterRoom();
      const W = window.IMPOSTER_WORDS || {};
      const put = (patch) => {
        store.set("imposterRoom", { ...s, ...patch });
        drawLobby();
      };
      const IO = [[1, "1"], [2, "2", "5+ players"], [3, "3", "7+ players"]];
      lobbySeg(box, "Imposters", IO, s.imposters, (v) => put({ imposters: v }));
      customBox(box.lastChild.querySelector(".seg"), s.imposters, IO, 1, 10, "Number of imposters", (v) => put({ imposters: v }));
      const TO = [[0, "No clock"], [60, "1 min"], [120, "2 min"], [180, "3 min"], [300, "5 min"]];
      lobbySeg(box, "Talking time · seconds for custom", TO, s.time, (v) => put({ time: v }));
      customBox(box.lastChild.querySelector(".seg"), s.time, TO, 10, 3600, "Talking time in seconds", (v) => put({ time: v }));
      lobbySeg(box, "Hint for the imposter", [[true, "Hint word", "A word close to the secret"], [false, "No hint", "Harder for the imposter"]], s.hint, (v) => put({ hint: v }));
      const w = el("div", "set-group");
      w.append(el("p", "set-label", `Words from · ${s.cats.length} of ${Object.keys(W).length}`));
      const chips = el("div", "lobby-chips");
      for (const [k, c] of Object.entries(W)) {
        const on = s.cats.includes(k);
        const b = el("button", "lobby-chip" + (on ? " on" : ""), c.label);
        b.type = "button";
        b.setAttribute("aria-pressed", String(on));
        b.addEventListener("click", () => {
          const next = on ? s.cats.filter((x) => x !== k) : [...s.cats, k];
          if (next.length) put({ cats: next });
        });
        chips.append(b);
      }
      w.append(chips);
      box.append(w);
    } else if (g === "ludo") {
      const s = { cpu: true, ...store.get("ludoRoom", {}) };
      lobbySeg(box, "Empty colours", [[true, "Computer plays them", "Always a 4-player board"], [false, "Leave them empty", "Only the people in the room"]], s.cpu, (v) => {
        store.set("ludoRoom", { ...s, cpu: v });
        drawLobby();
      });
    } else if (g === "bingo") {
      const s = bingoRoom();
      const put = (patch) => {
        store.set("bingoRoom", { ...s, ...patch });
        drawLobby();
      };
      lobbySeg(box, "How the numbers are called", [
        ["auto", "Automatic caller", "A ball every few seconds; everyone plays"],
        ["master", "Bingo master", "The host calls the numbers and doesn't play"],
        ["turns", "Take turns", "Each player cuts a number for everyone; 5 lines wins"],
      ], s.mode === "turns" ? "turns" : s.caller, (v) => put(v === "turns" ? { mode: "turns" } : { mode: "classic", caller: v }));
      if (s.mode !== "turns" && s.caller === "auto") lobbySeg(box, "A new ball every", [[3, "3 s"], [5, "5 s"], [8, "8 s"]], s.speed, (v) => put({ speed: v }));
    } else if (g === "kbc") {
      const s = kbcRoom();
      const put = (patch) => {
        store.set("kbcRoom", { ...s, ...patch });
        drawLobby();
      };
      lobbySeg(box, "Game", [["show", "Like the show", "17 questions, the show's clock"], ["custom", "Custom game", "Your number of questions and clock"]], s.game, (v) => put({ game: v }));
      lobbySeg(box, "Questions", [["normal", "Normal", "Easy to hard"], ["tough", "Tough", "Hard from the start"]], s.mode, (v) => put({ mode: v }));
      if (s.game === "custom") {
        const NO = [5, 10, 15].map((n) => [n, String(n)]);
        lobbySeg(box, "Number of questions · from a random rung of the ladder, up to 17", NO, s.n, (v) => put({ n: v }));
        customBox(box.lastChild.querySelector(".seg"), s.n, NO, 1, 17, "Number of questions", (v) => put({ n: v }));
        lobbySeg(box, "Time per question", TIMER_OPTS, s.t, (v) => put({ t: v }));
        customBox(box.lastChild.querySelector(".seg"), s.t, TIMER_OPTS, 5, 300, "Seconds per question", (v) => put({ t: v }));
      }
    } else {
      const api = window.SportsQuiz && window.SportsQuiz.games[g];
      if (!api || !api.setup) return;
      const su = api.setup();
      const s = su.settings;
      for (const f of su.fields) {
        const pick = (v) => {
          su.save({ [f.key]: v });
          drawLobby();
        };
        if (f.type === "select" && f.options.length > 5) {
          const w = el("div", "set-group");
          w.append(el("p", "set-label", f.label));
          const sel = document.createElement("select");
          sel.className = "lobby-select";
          for (const [v, label, note] of f.options) {
            const o = document.createElement("option");
            o.value = v;
            o.textContent = note ? `${label} · ${note}` : label;
            if (v === s[f.key]) o.selected = true;
            sel.append(o);
          }
          sel.addEventListener("change", () => su.save({ [f.key]: sel.value }));
          w.append(sel);
          box.append(w);
        } else if (f.type === "select") lobbySeg(box, f.label, f.options.map(([v, l]) => [v, l]), s[f.key], pick);
        else {
          const v = +s[f.key];
          const opts = (f.presets || []).map(([n, l]) => [n, l]);
          lobbySeg(box, `${f.label}${f.note ? ` · ${f.note(v)}` : ""}`, opts, v, pick);
          // or any number
          const own = el("input", "lobby-num");
          own.type = "number";
          own.min = f.min;
          own.max = f.max;
          own.placeholder = "Custom";
          own.setAttribute("aria-label", f.label + ": custom");
          if (!opts.some((o) => o[0] === v)) own.value = v;
          own.addEventListener("change", () => {
            const n = Math.max(f.min, Math.min(f.max, Math.round(+own.value || 0)));
            if (n) pick(n);
          });
          box.lastChild.querySelector(".seg").append(own);
        }
      }
    }
  }
  function drawLobby() {
    const picked = lobbyPicked();
    const list = ROOMPICK ? ROOMPICK.games : $("#lobbyGames");
    list.replaceChildren();
    for (const grp of [false, true]) {
      list.append(el("p", "lg-group", grp ? "Party games · one at a time" : "Quiz games · tick one or more"));
      for (const [id, icon, name, sub, color, group] of LOBBY_GAMES) {
        if (!!group !== grp) continue;
        const on = picked.includes(id);
        const b = el("button", "lg" + (on ? " on" : "") + (group ? " lg-solo" : ""));
        b.type = "button";
        b.setAttribute("role", group ? "radio" : "checkbox");
        b.setAttribute("aria-checked", String(on));
        const i = el("i", null, icon);
        i.style.setProperty("--lg", color);
        const n = on && picked.length > 1 ? el("em", "lg-n", String(picked.indexOf(id) + 1)) : null;
        b.append(i, el("b", null, name), el("small", null, sub));
        if (n) b.append(n);
        b.addEventListener("click", () => {
          // a party game replaces everything; quiz games tick on and off (played in the order ticked)
          let next;
          if (group) next = [id];
          else if (on) next = picked.filter((g) => g !== id);
          else next = [...picked.filter((g) => !GROUP.has(g)), id];
          if (!next.length) return;
          setPicked(next);
          drawLobby();
        });
        list.append(b);
      }
    }
    const many = picked.length > 1;
    const lede = many
      ? `${picked.map((g) => GAME_NAME[g]).join(", then ")}: one room, one game after another. The winner of each game gets the most points.`
      : LOBBY_LEDE[picked[0]];
    if (!ROOMPICK) $("#lobbyLede").textContent = lede;
    const box = ROOMPICK ? ROOMPICK.sets : $("#createSettings");
    box.replaceChildren();
    for (const g of picked) {
      const sec = el("section", "lobby-sec");
      const head = el("h4", "lobby-sec-h");
      const meta = LOBBY_GAMES.find((x) => x[0] === g);
      const ic = el("i", null, meta[1]);
      ic.style.setProperty("--lg", meta[4]);
      head.append(ic, el("span", null, many ? `${picked.indexOf(g) + 1}. ${meta[2]}` : `${meta[2]} settings`));
      const body = el("div", "lobby-sec-body");
      sec.append(head, body);
      gameSettings(body, g);
      box.append(sec);
    }
    // in a room: everyone sees what the host picked, as soon as it changes
    if (ROOMPICK) {
      box.prepend(el("p", "lobby-note", lede));
      const notes = picked.map(lobbyNote);
      const key = JSON.stringify([picked, notes]);
      if (key !== ROOMPICK.last) {
        ROOMPICK.last = key;
        ROOMPICK.onChange(picked.slice(), notes);
      }
    }
  }

  // ---------- opening and closing each game's room (used here and by game night) ----------
  const myName = () => (PF && PF.name()) || store.get("name", "") || "Explorer";
  function openGameRoom(g, code) {
    const auto = code ? "join" : "create";
    if (AVDLE_CATS[g]) {
      if (!canMulti) return toast("Rooms need the Avdle server.");
      if (MP.creds) mpLeave(true);
      showLobby();
      const name = myName();
      $("#mpStatus").textContent = code ? "Joining…" : "Creating room…";
      return mpConnect(() => mpSend(code ? { t: "join", code, name } : { t: "create", name, settings: lobbySettings(g) }));
    }
    if (g === "warpath") return openWarpath({ room: true, settings: store.get("wpRoom", {}), code, auto });
    if (g === "kbc") {
      if (!window.KBC) return;
      const s = kbcRoom();
      return code ? window.KBC.open({ join: code, auto: true }) : window.KBC.open({ mode: s.mode, party: true, custom: s.game === "custom" ? { n: s.n, t: s.t } : null });
    }
    if (g === "imposter") {
      if (!window.Imposter) return;
      const s = imposterRoom();
      return window.Imposter.open(code ? { room: code, auto: true } : { create: true, settings: s });
    }
    if (g === "ludo") return window.Ludo && window.Ludo.openRoom(code || null, store.get("ludoRoom", { cpu: true }));
    if (g === "bingo") return window.Bingo && window.Bingo.openRoom(code || null, bingoRoom());
    const api = window.SportsQuiz && window.SportsQuiz.games[g];
    if (api) api.open({ room: code || true, auto });
  }
  function exitGameRoom(g) {
    if (g === "imposter") return window.Imposter && window.Imposter.close();
    if (g === "ludo") return window.Ludo && window.Ludo.close(true);
    if (g === "bingo") return window.Bingo && window.Bingo.close(true);
    if (AVDLE_CATS[g]) {
      if (MP.creds) mpLeave(true);
      return showHome();
    }
    if (g === "warpath") return window.WarpathUI && window.WarpathUI.exit();
    if (g === "kbc") return window.KBC && window.KBC.close(true);
    const api = window.SportsQuiz && window.SportsQuiz.games[g];
    if (api && api.exit) api.exit();
  }
  // the friends room page: the host picks games and options there (js/party.js gives the boxes)
  function roomPicker(games, sets, list, onChange) {
    const l = list.filter((g) => GAME_NAME[g] && g !== "dates");
    ROOMPICK = { list: l.length ? l : ["maple"], games, sets, onChange, last: JSON.stringify([list, null]) };
    drawLobby();
  }
  // Play with friends with one game ticked (from inside Ludo, Bingo or Imposter)
  window.openFriends = (g) => {
    if (g && GAME_NAME[g]) store.set("lobbyGames", [g]);
    navigate(() => showLobby());
  };
  window.PartyGames = {
    // the fewest people each game can start with
    min: (g) => (g === "imposter" ? 3 : g === "kbc" || g === "cricketle" || g === "footble" ? 2 : g === "bingo" ? (bingoRoom().mode === "turns" || bingoRoom().caller === "master" ? 2 : 1) : g === "ludo" ? (store.get("ludoRoom", { cpu: true }).cpu ? 1 : 2) : 1),
    open: openGameRoom, exit: exitGameRoom, picker: roomPicker, pickerDone: () => (ROOMPICK = null), home: () => showHome(),
    name: (g) => GAME_NAME[g], icon: (g) => (LOBBY_GAMES.find((x) => x[0] === g) || [, "📅"])[1],
  };

  // which game a code belongs to: ask both room servers
  function probe(path, code) {
    return new Promise((res) => {
      let ws;
      const done = (v) => {
        clearTimeout(t);
        try {
          ws.close();
        } catch {}
        res(v);
      };
      const t = setTimeout(() => done(null), 4000);
      try {
        ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`);
      } catch {
        return done(null);
      }
      ws.onopen = () => ws.send(JSON.stringify({ t: "probe", code }));
      ws.onmessage = (e) => {
        try {
          const m = JSON.parse(e.data);
          if (m.t === "probe") done(m.game || null);
        } catch {}
      };
      ws.onerror = () => done(null);
    });
  }
  $("#mpCreate").addEventListener("click", () => {
    if (!canMulti) return toast("Rooms need the Avdle server.");
    mpName();
    const picked = lobbyPicked();
    $("#mpStatus").textContent = "Making your room…";
    window.Party && window.Party.create(picked, picked.map(lobbyNote));
  });
  $("#mpJoin").addEventListener("click", () => {
    mpName();
    joinAny($("#mpCode").value);
  });
  // join any room by its code (the Join box, and the Join a room card on home)
  async function joinAny(raw) {
    const code = String(raw || "").trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) return toast("Room codes are 4 letters.");
    if (!canMulti) return toast("Rooms need the Avdle server.");
    $("#mpStatus").textContent = "Finding the room…";
    const [k, a] = await Promise.all([probe("/ws-kbc", code), probe("/ws", code)]);
    $("#mpStatus").textContent = "";
    if (k === "party") return window.Party && window.Party.join(code);
    if (k === "imposter") return window.Imposter && window.Imposter.open({ room: code, auto: true });
    if (k === "ludo") return window.Ludo && window.Ludo.openRoom(code);
    if (k === "bingo") return window.Bingo && window.Bingo.openRoom(code);
    if (k) return openGameRoom(k, code);
    if (a === "warpath") return openGameRoom("warpath", code);
    if (a) return openGameRoom("maple", code); // a map room: its own settings say what it plays
    toast("No room with that code. Check it and try again.");
  }
  // the Join a room card: no username yet? ask for one first, on the Play with friends screen
  $("#joinTileForm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const code = $("#joinTileCode").value.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) {
      $("#joinTileCode").focus();
      return toast("Type the 4-letter code your friend sent.");
    }
    if (!(PF && PF.name())) return navigate(() => showLobby(code));
    joinAny(code);
  });
  $("#joinTileCode").addEventListener("input", (e) => (e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "")));
  $("#joinTileMake").addEventListener("click", () => navigate(() => showLobby()));
  $("#mpCode").addEventListener("keydown", (ev) => ev.key === "Enter" && $("#mpJoin").click());
  $("#mpName").addEventListener("keydown", (ev) => ev.key === "Enter" && ($("#mpCode").value ? $("#mpJoin") : $("#mpCreate")).click());
  $("#mpStart").addEventListener("click", () => mpSend({ t: "start" }));
  // Room rules: what kind of questions, how famous the people are, and the clock.
  const ROOM_DEFAULTS = { rounds: 5, cats: ["places"], level: "rising", yearLevel: 2, timer: 0 };
  const LEGACY_MODE = { places: 0, people: 100, mix: 50 };
  const roomDefaults = () => {
    const saved = store.get("roomSettings", {});
    const st = { ...ROOM_DEFAULTS, ...saved };
    if (!Array.isArray(saved.cats)) {
      const pct = saved.people != null ? saved.people : saved.mode in LEGACY_MODE ? LEGACY_MODE[saved.mode] : 0;
      st.cats = pct <= 0 ? ["places"] : pct >= 100 ? ["people"] : ["places", "people"];
    }
    delete st.mode;
    delete st.people;
    return st;
  };
  const ROUNDS_OPTS = [3, 5, 8, 10, 15, 20].map((n) => [n, String(n)]);
  const LEVEL_OPTS = [
    ["rising", "Rising", "Starts easy, ends hard"],
    ["veryeasy", "Very easy", "Only the most famous"],
    ["easy", "Easy", "Household names"],
    ["medium", "Medium", "Famous, but think"],
    ["hard", "Hard", "Deep cuts for experts"],
  ];
  const TIMER_OPTS = [0, 20, 30, 45, 60, 90].map((t) => [t, t ? `${t} s` : "No clock"]);
  // a "Custom" number box at the end of a row of choices (questions 1-50, seconds 5-300)
  function customBox(seg, value, presets, min, max, label, onPick, disabled) {
    const own = el("input", "lobby-num");
    own.type = "number";
    own.min = min;
    own.max = max;
    own.inputMode = "numeric";
    own.placeholder = "Custom";
    own.setAttribute("aria-label", `${label}: your own number`);
    own.disabled = !!disabled;
    if (value && !presets.some((o) => o[0] === value)) {
      own.value = value;
      own.classList.add("on");
    }
    own.addEventListener("change", () => {
      const n = Math.round(+own.value || 0);
      if (!n) return;
      onPick(Math.max(min, Math.min(max, n)));
    });
    seg.append(own);
  }
  function renderRoomSettings(box, st, editable, onChange, fixed) {
    box.replaceChildren();
    const group = (title, opts, key, wide) => {
      const g = el("div", "set-group");
      g.append(el("p", "set-label", title));
      const seg = el("div", "seg" + (wide ? " seg-wide" : ""));
      for (const [v, label, desc] of opts) {
        const b = el("button", "seg-btn" + (st[key] === v ? " on" : ""));
        b.type = "button";
        b.setAttribute("aria-pressed", String(st[key] === v));
        b.append(el("span", "seg-name", label));
        if (desc) b.append(el("span", "seg-desc", desc));
        b.disabled = !editable;
        b.addEventListener("click", () => editable && st[key] !== v && onChange({ ...st, [key]: v }));
        seg.append(b);
      }
      g.append(seg);
      box.append(g);
    };
    const cats = Array.isArray(st.cats) && st.cats.length ? st.cats : ["places"];
    // 1. what to play (only for a mix; Maple, Lifle and Dates rooms are one kind)
    if (!fixed) {
      const g = el("div", "set-group");
      g.append(el("p", "set-label", cats.length > 1 ? `What to play · a random mix of ${cats.length}` : "What to play · tick more than one for a random mix"));
      g.append(catPicker(cats, editable, (next) => onChange({ ...st, cats: next })));
      box.append(g);
    }
    group("Number of questions", ROUNDS_OPTS, "rounds");
    customBox(box.lastChild.querySelector(".seg"), st.rounds, ROUNDS_OPTS, 1, 50, "Number of questions", (n) => onChange({ ...st, rounds: n }), !editable);
    if (cats.includes("people")) group("How famous are the people?", LEVEL_OPTS, "level", true);
    if (cats.includes("years")) group("How hard are the dates?", YEAR_LEVEL_OPTS, "yearLevel", true);
    group("Time per question", TIMER_OPTS, "timer");
    customBox(box.lastChild.querySelector(".seg"), st.timer, TIMER_OPTS, 5, 300, "Seconds per question", (n) => onChange({ ...st, timer: n }), !editable);
    if (!editable) box.append(el("p", "small center", "The host sets the rules."));
  }

  // The room clock. Just before it runs out, whatever you've picked or typed is sent.
  function mpStartTimer(r) {
    stopTimer();
    const t = $("#timer");
    if (r.timeLeft == null) {
      t.hidden = true;
      return;
    }
    S.deadline = Date.now() + r.timeLeft;
    t.hidden = false;
    let sent = false;
    const tick = () => {
      const ms = S.deadline - Date.now();
      const left = Math.max(0, Math.ceil(ms / 1000));
      t.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      t.classList.toggle("low", left <= 5);
      if (ms <= 700 && !sent) {
        sent = true;
        if (S.phase === "pick") {
          if (S.sel) mpDrop();
          else {
            S.phase = "waiting";
            mpWaiting();
          }
        } else if (S.phase === "guess") submitGuess($("#guessInput").value);
        else if (S.phase === "year") {
          // time's up: send your year only if you set one, otherwise it's no answer
          if (S.yearTouched) $("#yearForm").requestSubmit();
          else if (S.onYear) {
            const f = S.onYear;
            S.onYear = null;
            f(null);
          }
        }
      }
      if (ms <= 0) stopTimer();
    };
    tick();
    timerId = setInterval(tick, 200);
  }
  $("#mpCopy").addEventListener("click", async () => {
    const link = `${location.origin}${location.pathname}?room=${MP.room.code}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text: `Play Avdle with me! Room ${MP.room.code}`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast("Invite link copied");
      }
    } catch {
      toast(`Share this link: ${link}`);
    }
  });
  $("#mpLeave").addEventListener("click", () => {
    mpLeave(false);
    showHome();
  });
  $("#mpBack").addEventListener("click", showHome);

  function mpLeave(silent) {
    mpSend({ t: "leave" });
    MP.creds = null;
    MP.room = null;
    MP.shown = null;
    MP.hold = false;
    mpSaveCreds(null);
    clearTimeout(MP.retry);
    if (MP.ws) {
      const ws = MP.ws;
      MP.ws = null;
      setTimeout(() => ws.close(), 100);
    }
    history.replaceState(null, "", location.pathname);
    if (S.mode === "multi") S.mode = null;
    if (!silent) toast("You left the room.");
  }

  // ---------- a round ----------
  // No clock. When everyone has picked, the next prompt appears straight away;
  // each player gets a private toast with their own result. Everything is
  // revealed on the map at the end.
  function mpRound() {
    const r = MP.room;
    if (window.Party) window.Party.began();
    if (r.kind === "people") return mpPersonRound();
    if (r.kind === "year") return mpYearRound();
    const p = E.BY_PROMPT[r.promptId];
    if (!p) return toast("This page is out of date. Please reload.");
    stopTimer();
    $("#timer").hidden = true;
    S.prompts = [p];
    S.idx = 0;
    S.picks = [];
    S.sel = null;
    S.phase = mpMe()?.picked ? "waiting" : "pick";
    paint = { tiers: null, pick: null, pickTier: null };
    hideAllPanels();
    $("#runInfo").hidden = false;
    $("#zoomCtl").hidden = false;
    $("#modeLabel").textContent = modeLabel();
    updateScore();
    $("#promptCount").textContent = `Question ${r.round + 1} of ${r.rounds}`;
    $("#promptFamily").textContent = E.FAMILY_LABEL[p.family] || "";
    $("#promptText").textContent = p.text;
    $("#promptNote").textContent = p.note;
    $("#promptCard").hidden = false;
    $("#dock").hidden = false;
    $("#mpBoard").hidden = false;
    renderPick();
    if (S.phase === "waiting") mpWaiting();
    mpStartTimer(r);
    d3.select(canvas).transition().duration(300).call(zoom.transform, d3.zoomIdentity);
    requestDraw();
  }

  function mpDrop() {
    if (S.phase !== "pick" || !S.sel || !MP.room) return;
    mpSend({ t: "pick", round: MP.room.round, country: S.sel.id, lonlat: S.sel.lonlat });
    S.phase = "waiting";
    mpWaiting();
    requestDraw();
  }

  function mpWaiting() {
    $("#dropBtn").hidden = true;
    const box = $("#pick");
    box.replaceChildren();
    const c = S.sel ? E.BY_ID[S.sel.id] : null;
    const waitingFor = mpPlayers().filter((p) => p.connected && !p.picked && p.id !== MP.me);
    box.append(!S.sel ? "Time's up" : c && settings.names ? `${c.flag} ${c.name} · locked in` : "Locked in");
    box.append(el("span", "sub", waitingFor.length ? ` · waiting for ${waitingFor.map((p) => p.name).join(", ")}…` : " · next question…"));
    // the host can move on if someone has wandered off
    const dock = $("#dock");
    dock.querySelector(".skip-btn")?.remove();
    if (MP.room.host === MP.me && waitingFor.length) {
      const skip = el("button", "btn skip-btn", "Skip");
      skip.title = "Move on without them (they score 0 for this question)";
      skip.addEventListener("click", () => mpSend({ t: "skip", round: MP.room.round }));
      dock.append(skip);
    }
  }

  // live scoreboard: who has picked, scores
  function mpBoard() {
    const r = MP.room;
    if (!r || r.state !== "round") return;
    const box = $("#mpBoard");
    box.replaceChildren();
    // on phones it's a small tab on the left edge: your score; tap for everyone's
    if (!box.dataset.tap) {
      box.dataset.tap = "1";
      box.addEventListener("click", () => box.classList.toggle("open"));
    }
    const sorted = [...r.players].sort((a, b) => b.score - a.score);
    for (const p of sorted) {
      const row = el("div", "row" + (p.id === MP.me ? " me" : "") + (p.connected ? "" : " off"));
      const sw = el("span", "swatch");
      sw.style.background = mpColor(p.id);
      row.append(sw, el("span", null, p.id === MP.me ? "You" : p.name), el("span", "state", p.picked ? "✓" : "…"), el("b", null, fmt(p.score)));
      box.append(row);
    }
    if (S.phase === "waiting") (r.kind === "people" ? mpGuessWaiting() : r.kind === "year" ? mpYearWaiting() : mpWaiting());
    updateScore();
  }

  // everyone's pins for one question (only available once the game is over)
  function mpPinsForRound(i) {
    const round = S.reviewRounds ? S.reviewRounds[i] : i;
    return mpPlayers()
      .map((p) => ({ p, pick: p.history?.[round] }))
      .filter((x) => x.pick && x.pick.lonlat)
      .map((x) => ({ lonlat: x.pick.lonlat, color: mpColor(x.p.id), label: x.p.id === MP.me ? "You" : x.p.name }));
  }

  // ---------- final standings ----------
  function mpOver() {
    const r = MP.room;
    if (!r || r.state !== "over") return;
    S.phase = "idle";
    S.sel = null;
    paint = { tiers: null, pick: null, pickTier: null };
    hideAllPanels();
    $("#runInfo").hidden = true;
    $("#zoomCtl").hidden = true;
    requestDraw();

    const ranked = [...r.players].sort((a, b) => b.score - a.score);
    const top = ranked[0]?.score ?? 0;
    const ph = window.PartyHook;
    if (ph && AVDLE_CATS[ph.g] && ph.onDone && mpMe()) ph.onDone({ value: mpMe().score, label: `${fmt(mpMe().score)} pts` });
    const winners = ranked.filter((p) => p.score === top);
    $("#mpOverWinner").textContent =
      ranked.length < 2 ? `${fmt(top)} pts` : winners.length > 1 ? "It's a tie!" : winners[0].id === MP.me ? "You win! 🏆" : `${winners[0].name} wins! 🏆`;
    const ol = $("#mpStandings");
    ol.replaceChildren();
    for (const p of ranked) {
      const li = el("li", p.connected ? "" : "off");
      const sw = el("span", "swatch");
      sw.style.background = mpColor(p.id);
      const row = (p.history || []).map((h) => (!h ? "⬛" : h.kind === "year" ? window.Warpath.TIERS[h.tier].emoji : h.correct ? TIERS[h.tier].emoji : "⬛")).join("");
      li.append(sw, el("span", null, `${p.id === MP.me ? "You" : p.name}  ${row}`), el("b", null, `${fmt(p.score)} pts`));
      ol.append(li);
    }

    const actions = $("#mpOverActions");
    actions.replaceChildren();
    const btn = (label, primary, fn) => {
      const b = el("button", "btn" + (primary ? " primary" : ""), label);
      b.addEventListener("click", fn);
      actions.append(b);
    };
    const items = r.items || [];
    const mine = mpMe()?.history || [];
    const placeRounds = items.map((x, i) => (x.kind === "places" ? i : -1)).filter((i) => i >= 0);
    const openReview = (round) => {
      S.reviewRounds = placeRounds;
      S.prompts = placeRounds.map((i) => E.BY_PROMPT[items[i].id]);
      S.picks = placeRounds.map((i) => mine[i] || { prompt: items[i].id, country: null, correct: false, tier: null, points: 0 });
      showReview(Math.max(0, placeRounds.indexOf(round)));
    };
    if (placeRounds.length) btn(placeRounds.length === items.length ? "See all answers on the map" : "See the place answers on the map", true, () => openReview(placeRounds[0]));
    if (window.Party && window.Party.inRoom()) btn("Back to the room", !placeRounds.length, () => window.Party.back());
    else {
      if (r.host === MP.me) btn("Rematch", !placeRounds.length, () => mpSend({ t: "start" }));
      btn("Leave room", false, () => {
        mpLeave(false);
        showHome();
      });
      if (r.host !== MP.me) actions.append(el("span", "small", "The host can start a rematch."));
    }

    // per-question recap, each can be opened on the map
    const rounds = $("#mpOverRounds");
    rounds.replaceChildren();
    items.forEach((it, i) => {
      if (it.kind === "year") {
        const WPe = window.Warpath;
        const ev = WPe && WPe.LIST[it.id];
        if (!ev) return;
        const li = el("li");
        li.append(el("p", "ans-prompt", `${i + 1}. ${ev.text}`), el("p", "ans-why", `It happened in ${WPe.yearText(ev.y)}.`));
        for (const pl of ranked) {
          const h = pl.history?.[i];
          const row = el("div", "ans-pick");
          row.append(el("span", null, `${pl.id === MP.me ? "You" : pl.name}: ${h && h.guess != null ? WPe.yearText(h.guess) : "no answer"}`));
          row.append(el("span", "chip " + YEAR_CHIP[h ? h.tier : 5], `${WPe.TIERS[h ? h.tier : 5].what} +${fmt(h ? h.points : 0)}`));
          li.append(row);
        }
        rounds.append(li);
        return;
      }
      if (it.kind === "people") {
        const p = P.BY_ID?.[it.id];
        if (!p) return;
        const rows = ranked.map((pl) => {
          const h = pl.history?.[i];
          return [`${pl.id === MP.me ? "You" : pl.name}: ${h?.guess ? `“${h.guess}”` : "no guess"}${h?.hint ? " (hint)" : ""}`, h];
        });
        rounds.append(personRow(p, i + 1, rows, () => showPersonReveal(p, mine[i] || null, "Back to standings", mpOver)));
        return;
      }
      const p = E.BY_PROMPT[it.id];
      if (!p) return;
      const li = el("li");
      li.append(el("p", "ans-prompt", `${i + 1}. ${p.text}`));
      for (const pl of ranked) {
        const h = pl.history?.[i];
        const c = h?.country ? E.BY_ID[h.country] : null;
        const row = el("div", "ans-pick");
        row.append(el("span", null, `${pl.id === MP.me ? "You" : pl.name}: ${c ? `${c.flag} ${c.name}` : "no pin"}`));
        row.append(el("span", h?.correct ? `chip t${h.tier}` : "chip", h?.correct ? `${TIERS[h.tier].label} +${fmt(h.points)}` : "+0"));
        li.append(row);
      }
      const view = el("button", "link-btn", `View all ${p.answers.length} answers on the map →`);
      view.addEventListener("click", () => openReview(i));
      li.append(view);
      rounds.append(li);
    });
    $("#mpOver").hidden = false;
    $("#mpOver").scrollTop = 0;
  }

  // =====================================================================
  // Who lived here? A famous person's birth and death places are pinned;
  // type their name. Data (data/people.js) is loaded the first time it's needed.
  // =====================================================================
  const P = window.People;
  let peopleJob = null;
  function loadPeople() {
    if (P.LIST) return Promise.resolve();
    if (!peopleJob)
      peopleJob = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "data/people.js?v=6";
        s.onload = () => {
          P.init(window.PEOPLE);
          resolve();
        };
        s.onerror = () => {
          peopleJob = null;
          s.remove();
          reject(new Error("people data"));
        };
        document.head.append(s);
      });
    return peopleJob;
  }

  const placeIn = (e) => {
    const c = e.c ? E.BY_ID[e.c] : null;
    if (!c) return e.place;
    return e.place === c.name ? `${c.flag} ${c.name}` : `${e.place}, ${c.flag} ${c.name}`;
  };
  const short = (s, n = 30) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  function lifePaint(born, died, person) {
    if (!person) return { born: born.at, died: died.at, bornText: `Born ${P.dateText(born)}`, diedText: `Died ${P.dateText(died)}` };
    return {
      born: born.at,
      died: died.at,
      bornText: short(`Born ${P.yearText(born.y)} · ${person.born.place}`),
      diedText: short(`Died ${P.yearText(died.y)} · ${person.died.place}`),
      countries: [person.born.c, person.died.c].filter(Boolean),
    };
  }

  // Pick how famous the people are, then play.
  const PEOPLE_LEVELS = [
    ["veryeasy", "☆", "Very easy", "Only the most famous people in history."],
    ["easy", "★", "Easy", "Household names."],
    ["medium", "★★", "Medium", "Famous, but you'll have to think."],
    ["hard", "★★★", "Hard", "Deep cuts for experts."],
    ["rising", "↗", "Rising", "Starts easy and ends hard."],
  ];
  function choosePeople(infinite) {
    chooseSetup({
      title: "★ Lifle",
      lede: "Two pins and two dates: where someone was born and where they died. Name the person.",
      key: "lenLifle",
      endless: infinite === true,
      levels: PEOPLE_LEVELS,
      level: store.get("peopleLevel", "rising"),
      go: (n, lv) => navigate(() => startPeople(lv, n === 0, n)),
    });
  }
  async function startPeople(level, infinite, n) {
    if (typeof level === "string") store.set("peopleLevel", level);
    level = store.get("peopleLevel", "rising");
    hideAllPanels();
    if (!P.LIST) toast("Loading famous people…");
    try {
      await loadPeople();
    } catch {
      toast("Couldn't load the famous people list. Check your connection.");
      return showHome();
    }
    S.mode = "people";
    S.recorded = false;
    S.runNo = stats.people.runs + 1;
    S.daily = null;
    S.peopleInfinite = infinite === true;
    const count = typeof n === "number" && n > 0 ? n : store.get("lenLifle", 5) || 5;
    S.people = P.draw(Math.random, S.peopleInfinite ? 1 : count, new Set(SEEN_PEOPLE.ids()), level);
    S.picks = [];
    S.idx = 0;
    showPerson();
  }
  function showPerson() {
    const p = S.people[S.idx];
    showPersonClue(P.clue(p), S.peopleInfinite ? `∞ Person ${S.idx + 1}` : `Person ${S.idx + 1} of ${S.people.length}`);
  }

  // The question: two markers and the dates, nothing else.
  function showPersonClue(clue, count) {
    stopTimer();
    S.sel = null;
    S.phase = "guess";
    S.hint = false;
    paint = { tiers: null, pick: null, pickTier: null, life: lifePaint(clue.born, clue.died, null) };
    hideAllPanels();
    $("#runInfo").hidden = false;
    $("#zoomCtl").hidden = false;
    $("#timer").hidden = true;
    $("#modeLabel").textContent = modeLabel();
    updateScore();
    $("#promptCount").textContent = count;
    $("#promptFamily").textContent = "Lifle";
    $("#promptText").textContent = "Who was born at ★ and died at ✝?";
    const note = $("#promptNote");
    note.replaceChildren();
    const line = el("span", "ln-bar");
    line.append(el("i"), el("em", null, `lived to ${P.age(clue)}`));
    note.append(el("span", "ln-b", `★ ${P.dateText(clue.born)}`), line, el("span", "ln-d", `✝ ${P.dateText(clue.died)}`));
    $("#promptCard").classList.add("life");
    $("#promptCard").hidden = false;
    const input = $("#guessInput");
    input.value = "";
    input.disabled = false;
    $("#guessBtn").disabled = false;
    $("#hintBtn").disabled = false;
    $("#passBtn").disabled = false;
    $("#optsBtn").disabled = false;
    $("#optsBtn").hidden = false;
    $("#guessOpts").hidden = true;
    $("#guessOpts").replaceChildren();
    $("#guessExtra").hidden = false;
    $("#guessStatus").hidden = true;
    $("#guessDock").hidden = false;
    if (!matchMedia("(pointer: coarse)").matches) input.focus({ preventScroll: true });
    requestDraw();
    fitLife();
  }

  function showHintText(text) {
    const h = $("#promptHint");
    h.textContent = `Hint: ${text}`;
    h.hidden = false;
  }
  function useHint() {
    if (S.phase !== "guess" || S.hint) return;
    S.hint = true;
    $("#hintBtn").disabled = true;
    if (S.mode === "multi") mpSend({ t: "hint", round: MP.room.round });
    else showHintText(P.hint(S.people[S.idx]));
  }

  // Multiple choice: four names, one of them right. Worth a quarter of the points (a hint is half).
  function showOptions() {
    if (S.phase !== "guess") return;
    S.hint = "options";
    $("#optsBtn").disabled = true;
    $("#hintBtn").disabled = true;
    // in a room the server knows the answer, so it sends the 4 names
    if (S.mode === "multi") return mpSend({ t: "opts", round: MP.room.round });
    showOptionNames(P.choices(S.people[S.idx]));
  }
  function showOptionNames(names) {
    const box = $("#guessOpts");
    box.replaceChildren(
      ...names.map((name) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn guess-opt";
        b.textContent = name;
        b.addEventListener("click", () => {
          box.querySelectorAll("button").forEach((x) => (x.disabled = true));
          submitGuess(name);
        });
        return b;
      })
    );
    box.hidden = false;
  }

  function submitGuess(raw) {
    if (S.phase !== "guess") return;
    $("#guessOpts").hidden = true;
    const text = String(raw || "").trim().slice(0, 60);
    if (S.mode === "multi") {
      mpSend({ t: "guess", round: MP.room.round, text });
      S.myGuess = text;
      S.phase = "waiting";
      mpGuessWaiting();
      return;
    }
    const p = S.people[S.idx];
    const pick = { person: p.id, guess: text, hint: S.hint, ...P.judge(p, text, S.hint) };
    S.picks.push(pick);
    SEEN_PEOPLE.add(p.id);
    updateScore();
    if (S.mode === "mix") {
      S.mixLog.push({ kind: "people", id: p.id, points: pick.points });
      updateScore();
      if (S.surprise) return showPersonReveal(p, pick, "Next surprise 🎲", S.surprise.onNext, ["Back home", S.surprise.onStop]);
      return showPersonReveal(p, pick, "Next question", nextMix, ["Stop", showHome]);
    }
    if (S.daily) store.set("dailyPeople." + S.daily, S.picks);
    if (S.peopleInfinite) {
      updateScore();
      return showPersonReveal(
        p,
        pick,
        "Next person",
        () => {
          const seenNow = new Set([...SEEN_PEOPLE.ids(), ...S.people.map((x) => x.id)]);
          S.people.push(P.draw(Math.random, 1, seenNow, store.get("peopleLevel", "rising"))[0]);
          S.idx++;
          showPerson();
        },
        ["Stop", showHome]
      );
    }
    const last = S.idx === S.people.length - 1;
    showPersonReveal(p, pick, last ? (S.daily ? "Next: the dates ▶" : "See results") : "Next person", () => {
      S.idx++;
      if (S.idx >= S.people.length) S.daily ? startDaily() : showPeopleCamp();
      else showPerson();
    });
  }

  // The answer: photo, name, where and when they were born and died, why they matter.
  function showPersonReveal(p, pick, primaryLabel, onPrimary, secondary) {
    stopTimer();
    S.phase = "person";
    hideAllPanels();
    $("#runInfo").hidden = false;
    $("#zoomCtl").hidden = false;
    $("#modeLabel").textContent = modeLabel();
    updateScore();
    paint = { tiers: null, pick: null, pickTier: null, life: lifePaint(p.born, p.died, p) };

    const sheet = $("#personSheet");
    sheet.replaceChildren();
    const head = el("div", "person-head");
    const photo = el("div", "person-photo");
    const initials = p.name.split(/\s+/).map((w) => w[0]).filter((ch) => /\p{Lu}/u.test(ch)).slice(0, 2).join("");
    const src = P.photo(p, 320);
    if (src) {
      const img = el("img");
      img.alt = p.name;
      img.decoding = "async";
      img.onerror = () => photo.replaceChildren(initials);
      img.src = src;
      photo.append(img);
    } else photo.append(initials);

    const info = el("div", "person-info");
    const top = el("div", "person-top");
    const chip = pick
      ? el("span", pick.correct ? `chip t${pick.tier}` : "chip", pick.correct ? `${P.TIERS[pick.tier].label} +${fmt(pick.points)}${pick.hint === "options" ? " (4 names)" : pick.hint ? " (hint)" : ""}` : pick.guess ? "Not quite · +0" : "Passed · +0")
      : el("span", `chip t${P.tierOf(p)}`, `${P.TIERS[P.tierOf(p)].label} · ${fmt(P.TIERS[P.tierOf(p)].points)} pts`);
    top.append(chip);
    info.append(top, el("h3", "person-name", p.name));
    if (p.desc) info.append(el("p", "person-desc", p.desc.charAt(0).toUpperCase() + p.desc.slice(1)));
    const life = el("dl", "person-life");
    life.append(el("dt", "born", "★ Born"), el("dd", null, `${P.dateText(p.born)} in ${placeIn(p.born)}`));
    life.append(el("dt", "died", "✝ Died"), el("dd", null, `${P.dateText(p.died)} in ${placeIn(p.died)}, aged ${P.age(p)}`));
    info.append(life);
    if (pick) info.append(el("p", "person-guess", pick.guess ? `Your guess: “${pick.guess}”${pick.correct ? " ✓" : ""}` : "You didn't guess."));
    head.append(photo, info);
    sheet.append(head);

    const known = el("div", "person-known");
    known.append(el("h4", null, "Why they're remembered"));
    const para = el("p", null, "Loading from Wikipedia…");
    known.append(para);
    sheet.append(known);
    wikiSummary(p.wiki || p.name).then((w) => {
      if (!w || !w.extract) return para.replaceChildren(p.desc ? `${p.name}: ${p.desc}.` : "Couldn't reach Wikipedia right now.");
      const sentences = w.extract.match(/[^.!?]+[.!?]+(\s|$)/g) || [w.extract];
      let text = "";
      for (const x of sentences) {
        if (text && text.length + x.length > 420) break;
        text += x;
      }
      para.textContent = text.trim();
      if (!src && w.thumbnail?.source) {
        const img = el("img");
        img.alt = p.name;
        img.src = w.thumbnail.source;
        photo.replaceChildren(img);
      }
    });

    const actions = el("div", "sheet-actions");
    const more = el("button", "btn", "Read more");
    more.addEventListener("click", () => openTopic(p.wiki || p.name));
    const next = el("button", "btn primary", primaryLabel);
    next.addEventListener("click", onPrimary);
    if (secondary) {
      const sb = el("button", "btn", secondary[0]);
      sb.addEventListener("click", secondary[1]);
      actions.append(sb);
    }
    actions.append(more, next);
    sheet.append(actions);

    sheet.hidden = false;
    sheet.scrollTop = 0;
    next.focus({ preventScroll: true });
    requestDraw();
    fitLife();
  }

  function showPeopleCamp() {
    if (!S.recorded) {
      S.recorded = true;
      stats.people.runs++;
      stats.people.best = Math.max(stats.people.best, runScore());
      store.set("stats", stats);
      if (PF) PF.record("lifle", runScore(), `${fmt(runScore())} pts`);
    }
    S.phase = "idle";
    paint = { tiers: null, pick: null, pickTier: null };
    hideAllPanels();
    $("#zoomCtl").hidden = true;
    $("#runInfo").hidden = true;
    clearInterval(cdId);
    $("#countdown").textContent = "";
    requestDraw();

    $("#campEyebrow").textContent = `Lifle · game ${S.runNo}`;
    $("#campScore").textContent = `${fmt(runScore())} pts`;
    $("#campEmoji").textContent = S.picks.map((p) => (p.correct ? P.TIERS[p.tier].emoji : "⬛")).join(" ");
    const actions = $("#campActions");
    actions.replaceChildren();
    const btn = (label, primary, fn) => {
      const b = el("button", "btn" + (primary ? " primary" : ""), label);
      b.addEventListener("click", fn);
      actions.append(b);
    };
    btn("Play again", true, startPeople);
    btn("Share", false, async () => {
      const row = S.picks.map((p) => (p.correct ? P.TIERS[p.tier].emoji : "⬛")).join("");
      const url = /^https?:/.test(location.href) ? `\n${location.origin}${location.pathname}` : "";
      const text = `Avdle · Lifle · ${fmt(runScore())} pts\n${row}${url}`;
      try {
        if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
        else {
          await navigator.clipboard.writeText(text);
          toast("Result copied to clipboard");
        }
      } catch {
        toast("Couldn't share from here.");
      }
    });
    btn("Home", false, showHome);
    const list = $("#campList");
    list.replaceChildren();
    S.picks.forEach((pick, i) => {
      const p = P.BY_ID[pick.person];
      list.append(personRow(p, i + 1, [[pick.guess ? `Your guess: “${pick.guess}”` : "No guess", pick]], () =>
        showPersonReveal(p, pick, "Back to results", showPeopleCamp)
      ));
    });
    $("#camp").hidden = false;
    $("#camp").scrollTop = 0;
  }

  // One person in a results list: photo, name, life, and each player's guess.
  function personRow(p, n, rows, onOpen) {
    const li = el("li", "person-li");
    const src = P.photo(p, 160);
    const thumb = el("img", "thumb");
    thumb.alt = "";
    thumb.loading = "lazy";
    if (src) thumb.src = src;
    thumb.onerror = () => (thumb.style.visibility = "hidden");
    li.append(thumb);
    li.append(el("p", "ans-prompt", `${n}. ${p.name}`));
    li.append(el("p", "ans-why", `${P.yearText(p.born.y)}–${P.yearText(p.died.y)} · ${p.desc || ""}`));
    for (const [label, pick] of rows) {
      const row = el("div", "ans-pick");
      row.append(el("span", null, label));
      row.append(el("span", pick?.correct ? `chip t${pick.tier}` : "chip", pick?.correct ? `${P.TIERS[pick.tier].label} +${fmt(pick.points)}` : "+0"));
      li.append(row);
    }
    const view = el("button", "link-btn", "Show on the map →");
    view.addEventListener("click", onOpen);
    li.append(view);
    return li;
  }

  // ---------- Who lived here? in rooms ----------
  function mpPersonRound() {
    const r = MP.room;
    if (!r.clue) return;
    S.mode = "multi";
    showPersonClue(r.clue, `Person ${r.round + 1} of ${r.rounds}`);
    $("#promptCount").textContent = `Question ${r.round + 1} of ${r.rounds}`;
    $("#mpBoard").hidden = false;
    mpStartTimer(r);
    if (mpMe()?.picked) {
      S.phase = "waiting";
      mpGuessWaiting();
    }
  }
  function mpGuessWaiting() {
    $("#guessInput").disabled = true;
    $("#guessBtn").disabled = true;
    $("#guessExtra").hidden = true;
    const st = $("#guessStatus");
    st.replaceChildren();
    const waitingFor = mpPlayers().filter((p) => p.connected && !p.picked && p.id !== MP.me);
    st.append(el("span", null, `${S.myGuess ? `“${S.myGuess}” locked in` : "No guess"} · ${waitingFor.length ? `waiting for ${waitingFor.map((p) => p.name).join(", ")}…` : "revealing…"}`));
    if (MP.room.host === MP.me && waitingFor.length) {
      const skip = el("button", "btn", "Skip");
      skip.title = "Move on without them (they score 0 for this person)";
      skip.addEventListener("click", () => mpSend({ t: "skip", round: MP.room.round }));
      st.append(skip);
    }
    st.hidden = false;
  }
  // Your result for the round that just ended. It stays on screen until you press Next.
  function mpPersonResult(m) {
    MP.hold = true;
    S.myGuess = "";
    const go = () => {
      const p = P.BY_ID[m.person];
      if (!p) return;
      const last = m.round + 1 >= m.rounds;
      const timed = MP.room?.settings?.timer && !last;
      showPersonReveal(p, m, last ? "See standings" : timed ? "Next question (clock running)" : "Next question", () => {
        MP.hold = false;
        MP.shown = null;
        if (MP.room) mpRender();
      });
      $("#mpBoard").hidden = true;
    };
    loadPeople().then(go, () => {
      MP.hold = false;
      toast("Couldn't load the famous people list.");
    });
  }
  // =====================================================================
  // Navigation: menu, Exit, and a check before leaving a game in progress
  // =====================================================================
  function leaveMessage() {
    if (S.mode === "multi" && MP.creds) return ["Leave the room?", "Your friends can keep playing without you."];
    const playing = ["pick", "verdict", "guess", "person", "waiting", "year"].includes(S.phase);
    if (!playing || S.mode === "daily" || S.mode === "practice" || S.mode === "infinite" || S.mode === "mix") return null; // the daily saves itself; infinite has no end to lose
    if (S.mode === "people" && (S.daily || S.peopleInfinite || S.picks.length >= S.people.length)) return null;
    if (S.mode === "unlimited" && S.picks.length >= S.prompts.length) return null;
    return ["Leave this game?", "Your score so far won't be saved."];
  }
  let onConfirm = null;
  function navigate(go) {
    const msg = leaveMessage();
    const run = () => {
      stopTimer();
      if (MP.creds) mpLeave(true);
      go();
    };
    if (!msg) return run();
    $("#confirmTitle").textContent = msg[0];
    $("#confirmText").textContent = msg[1];
    onConfirm = run;
    $("#confirmDlg").showModal();
  }
  $("#confirmDlg").addEventListener("close", () => {
    const f = onConfirm;
    onConfirm = null;
    if ($("#confirmDlg").returnValue === "leave" && f) f();
  });
  const GO = {
    home: showHome,
    daily: startDaily,
    unlimited: startUnlimited,
    people: choosePeople,
    friends: () => showLobby(),
    surprise: () => surprise(1),
    infinite: () => showHowTo("infinite", startInfinite),
    practice: startPractice,
  };
  $("#menuBtn").addEventListener("click", () => $("#menuDlg").showModal());
  $("#menuDlg").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-go]");
    if (ev.target === $("#menuDlg")) return $("#menuDlg").close(); // tap outside
    if (!b) return;
    $("#menuDlg").close();
    const go = b.dataset.go;
    if (go === "help") showHowTo(currentHowTo());
    else if (go === "getapp") $("#getAppBtn").click();
    else if (go === "infinite" || go === "maple") chooseMaple();
    else if (go === "surprise") navigate(() => surprise(1));
    else if (go === "profile") showProfile();
    else if (go === "settings") showSettings();
    else if (go === "people") choosePeople();
    else if (go === "friends") navigate(() => showLobby());
    else if (GO[go]) navigate(GO[go]);
  });
  $("#exitBtn").addEventListener("click", () => navigate(showHome));

  // ---------- dialogs, toast, settings ----------
  let toastId = null;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastId);
    toastId = setTimeout(() => t.classList.remove("show"), 2200);
  }

  const tierTable = $("#tierTable");
  TIERS.forEach((t, i) => {
    const li = el("li");
    li.append(el("span", `chip t${i}`, t.label), el("span", null, `${fmt(t.points)} pts`));
    tierTable.append(li);
  });
  const wrongLi = el("li");
  wrongLi.append(el("span", "chip", "Off the map"), el("span", null, "0 pts"));
  tierTable.append(wrongLi);

  function applyTheme() {
    document.documentElement.dataset.theme = settings.night ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = settings.night ? "#0e0f12" : "#f4f2ed";
    $("#themeBtn").setAttribute("aria-label", settings.night ? "Switch to light mode" : "Switch to dark mode");
    readTheme();
    requestDraw();
  }

  // ? opens how to play; pressing it again closes it
  $("#helpBtn").addEventListener("click", () => ($("#howto").hidden ? showHowTo(currentHowTo()) : ($("#howto").hidden = true)));
  $("#themeBtn").addEventListener("click", () => {
    settings.night = !settings.night;
    store.set("theme", settings.night ? "dark" : "light");
    applyTheme();
  });

  // =====================================================================
  // Your profile: a username for every room, and your best in each game
  // =====================================================================
  const PF = window.Profile;
  // no username yet: a little person, not a "?" (the ? button is How to play)
  const PERSON = '<svg class="me-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 19.5c1.2-3.6 4-5.4 7.2-5.4s6 1.8 7.2 5.4"/></svg>';
  const paintInitial = (box, n) => {
    const v = n && n.trim();
    if (v) box.textContent = [...v][0].toUpperCase();
    else box.innerHTML = PERSON;
  };
  function paintMe() {
    const n = PF ? PF.name() : "";
    paintInitial($("#meInitial"), n);
    $("#profileBtn").classList.toggle("set", !!n);
    $("#profileBtn").title = n ? `${n}: your profile` : "Your profile";
    $("#homeKicker").textContent = n ? `Hi, ${n}` : "Pick a game";
  }
  function showProfile() {
    const dlg = $("#profileDlg");
    const inp = $("#profName");
    inp.value = PF ? PF.name() : "";
    paintInitial($("#profAv"), inp.value);
    const ul = $("#profBests");
    ul.replaceChildren();
    let games = 0, total = 0, bests = 0;
    for (const [g, label, icon] of PF ? PF.GAMES : []) {
      const b = PF.get(g);
      const n = PF.played(g);
      total += n;
      if (n) games++;
      if (b) bests++;
      const li = el("div", "pt-row" + (b ? "" : " none"));
      li.setAttribute("role", "row");
      const gname = el("span", "pt-game");
      gname.append(el("i", null, icon), el("span", null, label));
      li.append(gname, el("b", "pt-best", b ? b.label : "–"), el("span", "pt-n", n ? fmt(n) : "–"), el("span", "pt-at", b && b.at ? new Date(b.at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "–"));
      ul.append(li);
    }
    const stats = $("#profStats");
    stats.replaceChildren();
    for (const [v, k] of [[total, "played"], [`${games}/7`, "games tried"], [bests, "bests"]]) {
      const s = el("div", "ps");
      s.append(el("b", null, typeof v === "number" ? fmt(v) : v), el("span", null, k));
      stats.append(s);
    }
    dlg.showModal();
    if (!inp.value) setTimeout(() => inp.focus(), 50);
  }
  $("#profName").addEventListener("input", (e) => paintInitial($("#profAv"), e.target.value));

  // =====================================================================
  // Settings: mute every game (the same switch the games' speaker buttons use), and Surprise me's games
  // =====================================================================
  const SOUND_KEY = "longshot.settings";
  const soundOn = () => {
    try {
      return JSON.parse(localStorage.getItem(SOUND_KEY) || "{}").sound === true;
    } catch {
      return false;
    }
  };
  function setSound(on) {
    try {
      const o = JSON.parse(localStorage.getItem(SOUND_KEY) || "{}");
      o.sound = !!on;
      localStorage.setItem(SOUND_KEY, JSON.stringify(o));
    } catch {}
    if (!on && window.KBCSound && window.KBCSound.setOn) window.KBCSound.setOn(false);
    if (!on && window.speechSynthesis) speechSynthesis.cancel();
  }
  function showSettings(focusSurprise) {
    $("#setMute").checked = !soundOn();
    drawSurpriseGames();
    $("#settingsDlg").showModal();
    if (focusSurprise) $("#setSurprise").scrollIntoView({ block: "nearest" });
  }
  function drawSurpriseGames() {
    const box = $("#setGames");
    box.replaceChildren();
    const on = surpriseGames();
    for (const g of SURPRISE) {
      const meta = LOBBY_GAMES.find((x) => x[0] === g);
      const lab = el("label", "set-game" + (on.includes(g) ? " on" : ""));
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = on.includes(g);
      cb.addEventListener("change", () => {
        const next = cb.checked ? [...surpriseGames(), g] : surpriseGames().filter((x) => x !== g);
        if (!next.length) {
          cb.checked = true;
          return toast("Keep at least one game.");
        }
        store.set("surpriseGames", SURPRISE.filter((x) => next.includes(x)));
        drawSurpriseGames();
      });
      const ic = el("i", null, meta ? meta[1] : "");
      if (meta) ic.style.setProperty("--lg", meta[4]);
      lab.append(cb, ic, el("span", null, GAME_NAME[g]));
      box.append(lab);
    }
  }
  $("#setMute").addEventListener("change", (e) => setSound(!e.target.checked));
  // for the search (js/search.js): go home, open Settings, the profile, how to play
  window.AvdleUI = {
    home: () => new Promise((res) => navigate(() => (showHome(), res()))),
    onHome: () => !$("#home").hidden,
    settings: (surprise) => showSettings(surprise),
    profile: () => showProfile(),
    help: () => showHowTo(currentHowTo()),
    friends: () => navigate(() => showLobby()),
  };
  $("#surpriseSet").addEventListener("click", () => showSettings(true));
  $("#profileDlg").addEventListener("close", () => {
    if (!PF) return;
    PF.setName($("#profName").value);
    if ($("#profName").value.trim()) store.set("name", PF.name());
  });
  $("#profileBtn").addEventListener("click", showProfile);
  if (PF) PF.onChange(paintMe);

  $("#homeBtn").addEventListener("click", () => navigate(showHome));
  $("#playDaily").addEventListener("click", startDaily);
  // =====================================================================
  // Dates: guess the year a moment happened (judged by the Warpath engine)
  // =====================================================================
  const WP = () => window.Warpath;
  const YEAR_CHIP = ["t4", "t3", "t2", "t1", "", ""]; // exact .. way off, no answer
  const YSTOPS = [[0, -3499], [120, -499], [250, 500], [420, 1500], [580, 1800], [700, 1900], [1000, 2026]];
  const yLerp = (a, b, t) => a + (b - a) * t;
  const yPosToAst = (p) => {
    for (let i = 1; i < YSTOPS.length; i++) if (p <= YSTOPS[i][0]) return Math.round(yLerp(YSTOPS[i - 1][1], YSTOPS[i][1], (p - YSTOPS[i - 1][0]) / (YSTOPS[i][0] - YSTOPS[i - 1][0])));
    return 2026;
  };
  const yAstToPos = (a) => {
    for (let i = 1; i < YSTOPS.length; i++) if (a <= YSTOPS[i][1]) return yLerp(YSTOPS[i - 1][0], YSTOPS[i][0], (a - YSTOPS[i - 1][1]) / (YSTOPS[i][1] - YSTOPS[i - 1][1]));
    return 1000;
  };
  S.yearAst = 1500;
  const yClamp = (a) => Math.max(WP().ast(WP().MIN_YEAR), Math.min(WP().ast(WP().MAX_YEAR), a));
  function yearRender(fromInput) {
    const y = WP().fromAst(S.yearAst);
    const bc = y < 0;
    if (!fromInput) $("#yearInput").value = String(Math.abs(y));
    $("#yearEraShow").textContent = bc ? "BC" : "AD";
    $("#yearEraShow").classList.toggle("bc", bc);
    $("#yearBC").classList.toggle("on", bc);
    $("#yearAD").classList.toggle("on", !bc);
    $("#yearBC").setAttribute("aria-checked", String(bc));
    $("#yearAD").setAttribute("aria-checked", String(!bc));
    $("#yearRange").value = String(Math.round(yAstToPos(S.yearAst)));
  }
  // nothing is sent until you've set a year yourself
  function yearTouch() {
    if (S.yearTouched) return;
    S.yearTouched = true;
    $("#yearGo").disabled = false;
    $("#yearGo").textContent = "Lock in this year";
  }
  const yearSet = (a) => {
    S.yearAst = yClamp(a);
    yearTouch();
    yearRender();
  };
  for (const b of document.querySelectorAll(".year-step")) b.addEventListener("click", () => yearSet(S.yearAst + Number(b.dataset.step)));
  $("#yearBC").addEventListener("click", () => {
    const y = WP().fromAst(S.yearAst);
    if (y > 0) yearSet(WP().ast(-y));
    else yearTouch();
  });
  $("#yearAD").addEventListener("click", () => {
    const y = WP().fromAst(S.yearAst);
    if (y < 0) yearSet(WP().ast(-y));
    else yearTouch();
  });
  $("#yearRange").addEventListener("input", () => {
    S.yearAst = yClamp(yPosToAst(Number($("#yearRange").value)));
    yearTouch();
    yearRender();
  });
  $("#yearInput").addEventListener("input", () => {
    const inp = $("#yearInput");
    inp.value = inp.value.replace(/\D/g, "").slice(0, 4);
    const v = Number(inp.value);
    if (!v) return;
    yearTouch();
    const bc = WP().fromAst(S.yearAst) < 0;
    S.yearAst = yClamp(WP().ast(bc ? -v : v));
    yearRender(true);
  });
  $("#yearInput").addEventListener("focus", () => $("#yearInput").select());
  $("#yearForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (S.phase !== "year" || !S.onYear || !S.yearTouched) return;
    const f = S.onYear;
    S.onYear = null;
    f(WP().fromAst(S.yearAst));
  });
  function showYearQuestion(clue, countLabel, onLock) {
    $("#promptCard").classList.remove("life");
    stopTimer();
    S.sel = null;
    S.phase = "year";
    S.onYear = onLock;
    paint = { tiers: null, pick: null, pickTier: null };
    S.keepDots = true;
    hideAllPanels();
    S.keepDots = false;
    $("#runInfo").hidden = false;
    $("#zoomCtl").hidden = true;
    $("#modeLabel").textContent = modeLabel();
    updateScore();
    const mult = WP().MULT[clue.fame] || 1;
    $("#promptCount").textContent = countLabel;
    $("#promptFamily").textContent = `📅 ${WP().CATS[clue.cat] || "Dates"}`;
    $("#promptText").textContent = clue.text;
    $("#promptNote").textContent = mult > 1 ? `In what year did this happen? A harder one: worth ×${mult}.` : "In what year did this happen?";
    $("#promptCard").hidden = false;
    $("#yearDock").hidden = false;
    $("#yearStatus").hidden = true;
    for (const n of $("#yearForm").querySelectorAll("input, button")) n.disabled = false;
    S.yearTouched = false;
    $("#yearGo").disabled = true;
    $("#yearGo").textContent = "Set a year first ↑";
    S.yearAst = 1500;
    yearRender();
    const where = dotWorld(true, clue);
    if (where) $("#promptNote").textContent += ` · ${where.empire}: a ${where.foe} blocks the road.`;
    if (matchMedia("(pointer: fine)").matches) setTimeout(() => $("#yearInput").focus(), 60);
    requestDraw();
  }
  function showYearResult(ev, res, primaryLabel, onPrimary, secondary) {
    const W2 = WP();
    S.phase = "verdict";
    S.keepDots = true;
    hideAllPanels();
    S.keepDots = false;
    $("#runInfo").hidden = false;
    updateScore();
    const chip = $("#verdictChip");
    chip.className = "chip " + YEAR_CHIP[res.tier];
    chip.textContent = W2.TIERS[res.tier].what;
    $("#verdictPoints").textContent = `+${fmt(res.points)}`;
    $("#verdictTitle").textContent = `It happened in ${W2.yearText(ev.y)}`;
    const half = res.half || W2.halfAt(ev.y);
    const off =
      res.off == null
        ? ""
        : res.off === 0
          ? " Spot on: 1,000."
          : ` That's ${fmt(res.off)} year${res.off === 1 ? "" : "s"} off: ${fmt(res.base != null ? res.base : res.points)} of 1,000 (half points at ${fmt(half)} years off)${res.mult > 1 ? `, ×${res.mult} for a harder moment` : ""}.`;
    const fact = W2.factText(ev);
    $("#verdictWhy").textContent = `${ev.text}. You said ${res.guess != null ? W2.yearText(res.guess) : "nothing"}.${off}${fact ? " " + fact : ""}`;
    const actions = $("#sheetActions");
    actions.replaceChildren();
    if (secondary) {
      const b = el("button", "btn", secondary[0]);
      b.addEventListener("click", secondary[1]);
      actions.append(b);
    }
    const next = el("button", "btn primary", primaryLabel);
    next.addEventListener("click", onPrimary);
    actions.append(next);
    $("#sheet").hidden = false;
    next.focus({ preventScroll: true });
    // the battle plays out in the dot world behind the card: the closer the year, the bigger the win
    window.WarpathUI?.backdropFight?.(res.tier);
    requestDraw();
  }
  // rooms
  function mpYearRound() {
    const r = MP.room;
    if (!r.clue) return;
    S.mode = "multi";
    S.myYear = null;
    showYearQuestion(r.clue, `Question ${r.round + 1} of ${r.rounds}`, (y) => {
      mpSend({ t: "year", round: r.round, year: y });
      S.myYear = y;
      S.phase = "waiting";
      mpYearWaiting();
    });
    $("#mpBoard").hidden = false;
    mpStartTimer(r);
    if (mpMe()?.picked) {
      S.phase = "waiting";
      mpYearWaiting();
    }
  }
  function mpYearWaiting() {
    for (const n of $("#yearForm").querySelectorAll("input, button")) n.disabled = true;
    const st = $("#yearStatus");
    st.replaceChildren();
    const waitingFor = mpPlayers().filter((p) => p.connected && !p.picked && p.id !== MP.me);
    st.append(el("span", null, `${S.myYear != null ? `${WP().yearText(S.myYear)} locked in` : "No answer"} · ${waitingFor.length ? `waiting for ${waitingFor.map((p) => p.name).join(", ")}…` : "revealing…"}`));
    if (MP.room.host === MP.me && waitingFor.length) {
      const skip = el("button", "btn", "Skip");
      skip.title = "Move on without them (they score 0 for this question)";
      skip.addEventListener("click", () => mpSend({ t: "skip", round: MP.room.round }));
      st.append(skip);
    }
    st.hidden = false;
  }
  function mpYearResult(m) {
    const ev = WP() && WP().LIST[m.event];
    if (!ev) return;
    MP.hold = true;
    const last = m.round + 1 >= m.rounds;
    const timed = MP.room?.settings?.timer && !last;
    showYearResult(ev, m, last ? "See standings" : timed ? "Next question (clock running)" : "Next question", () => {
      MP.hold = false;
      MP.shown = null;
      if (MP.room) mpRender();
    });
    $("#mpBoard").hidden = true;
  }

  // =====================================================================
  // Infinite mix: random questions from the kinds you pick
  // =====================================================================
  const MIX_KINDS = [
    ["places", "🌍", "Countries", "Pin a country that fits"],
    ["people", "★", "Famous people", "Who was born and died here?"],
    ["years", "📅", "Dates", "Guess the year it happened"],
  ];
  const YEAR_LEVEL_OPTS = [1, 2, 3, 4, 5].map((v) => [v, ["", "Recruit", "Soldier", "Centurion", "Champion", "Legend"][v], ["", "Household names", "Mostly famous", "Takes some history", "History buffs", "Deep cuts"][v]]);
  // tick one or more kinds of question
  function catPicker(cats, editable, onChange) {
    const grid = el("div", "cat-grid");
    for (const [k, icon, name, desc] of MIX_KINDS) {
      const on = cats.includes(k);
      const b = el("button", "cat-opt" + (on ? " on" : ""));
      b.type = "button";
      b.disabled = !editable;
      b.setAttribute("aria-pressed", String(on));
      b.append(el("i", null, icon), el("b", null, name), el("span", null, desc), el("em", null, on ? "✓" : "+"));
      b.addEventListener("click", () => {
        if (!editable) return;
        const next = on ? cats.filter((c) => c !== k) : [...cats, k];
        if (next.length) onChange(MIX_KINDS.map((x) => x[0]).filter((x) => next.includes(x)));
        else toast("Pick at least one.");
      });
      grid.append(b);
    }
    return grid;
  }
  function chooseInfinite() {
    const dlg = $("#chooseDlg");
    $("#chooseTitle").textContent = "∞ Infinite mode";
    const list = $("#chooseList");
    let cats = store.get("mixCats", ["places"]).filter((c) => MIX_KINDS.some((x) => x[0] === c));
    if (!cats.length) cats = ["places"];
    const draw = () => {
      list.replaceChildren();
      list.append(el("p", "small", cats.length > 1 ? `A random mix of ${cats.length} kinds, one question after another, forever.` : "Tick more than one for a random mix. It never ends."));
      list.append(
        catPicker(cats, true, (next) => {
          cats = next;
          draw();
        })
      );
      const go = el("button", "btn primary wide", cats.length > 1 ? `Play the mix ▶` : `Play ${MIX_KINDS.find((x) => x[0] === cats[0])[2].toLowerCase()} ▶`);
      go.type = "button";
      go.addEventListener("click", () => {
        store.set("mixCats", cats);
        dlg.close();
        if (cats.length === 1 && cats[0] === "places") navigate(() => showHowTo("infinite", startInfinite));
        else if (cats.length === 1 && cats[0] === "people") choosePeople(true);
        else navigate(() => startMix(cats));
      });
      const war = el("button", "choose-opt war");
      war.type = "button";
      war.append(el("i", null, "⚔"), el("b", null, "Warpath march"), el("span", null, "Endless dates with dot-matrix battles across an empire."));
      war.addEventListener("click", () => {
        dlg.close();
        openWarpath({ infinite: true });
      });
      list.append(go, el("p", "small center choose-or", "or"), war);
    };
    draw();
    dlg.showModal();
  }
  // Maple: a game of five prompts, or endless
  function chooseMaple() {
    chooseSetup({
      title: "🍁 Maple",
      lede: "Pin a country that fits the prompt. The less obvious your answer, the more it scores.",
      key: "lenMaple",
      go: (n) => navigate(() => (n ? showHowTo("countries", () => startUnlimited(n)) : showHowTo("infinite", startInfinite))),
    });
  }

  // One sheet to set a game up: how hard (if the game has levels) and how many questions:
  // 5, 10, 20, any number you type, or endless (0). Remembers what you picked last time.
  function chooseSetup(o) {
    const dlg = $("#chooseDlg");
    $("#chooseTitle").textContent = o.title;
    const list = $("#chooseList");
    let n = o.endless ? 0 : store.get(o.key, 5);
    if (typeof n !== "number" || n < 0) n = 5;
    let lv = o.level;
    const draw = () => {
      list.replaceChildren();
      if (o.lede) list.append(el("p", "setup-lede", o.lede));
      if (o.levels) {
        const f = el("div", "setup-field");
        f.append(el("div", "setup-label", "How famous?"));
        const row = el("div", "setup-seg setup-levels");
        for (const [v, icon, name, desc] of o.levels) {
          const b = el("button", "setup-chip" + (v === lv ? " on" : ""));
          b.type = "button";
          b.title = desc;
          b.setAttribute("aria-pressed", String(v === lv));
          b.append(el("b", null, name), el("small", null, icon));
          b.addEventListener("click", () => {
            lv = v;
            draw();
          });
          row.append(b);
        }
        f.append(row, el("p", "setup-hint", o.levels.find((x) => x[0] === lv)[3]));
        list.append(f);
      }
      const f = el("div", "setup-field");
      f.append(el("div", "setup-label", "How many questions?"));
      const row = el("div", "setup-seg");
      const presets = [5, 10, 20];
      for (const v of presets) {
        const b = el("button", "setup-chip" + (v === n ? " on" : ""), String(v));
        b.type = "button";
        b.setAttribute("aria-pressed", String(v === n));
        b.addEventListener("click", () => {
          n = v;
          draw();
        });
        row.append(b);
      }
      // any number: type it in
      const custom = n > 0 && !presets.includes(n);
      const wrap = el("label", "setup-chip setup-custom" + (custom ? " on" : ""));
      const inp = document.createElement("input");
      inp.type = "number";
      inp.min = "1";
      inp.max = "100";
      inp.inputMode = "numeric";
      inp.placeholder = "Custom";
      inp.setAttribute("aria-label", "Custom number of questions");
      if (custom) inp.value = String(n);
      inp.addEventListener("input", () => {
        const v = Math.max(1, Math.min(100, Math.round(+inp.value || 0)));
        if (inp.value !== "" && v) {
          n = v;
          row.querySelectorAll(".setup-chip").forEach((c) => c.classList.toggle("on", c === wrap));
          playBtn.textContent = label();
        }
      });
      inp.addEventListener("focus", () => {
        if (!custom && inp.value === "") inp.value = String(n > 0 ? n : 15);
        inp.dispatchEvent(new Event("input"));
      });
      wrap.append(inp);
      row.append(wrap);
      const inf = el("button", "setup-chip setup-inf" + (n === 0 ? " on" : ""), "∞ Endless");
      inf.type = "button";
      inf.setAttribute("aria-pressed", String(n === 0));
      inf.addEventListener("click", () => {
        n = 0;
        draw();
      });
      row.append(inf);
      f.append(row, el("p", "setup-hint", n === 0 ? "One after another, each answer shown straight away. Stop whenever you like." : `${n} question${n === 1 ? "" : "s"}, then every answer and your score.`));
      list.append(f);
      const label = () => (n === 0 ? "Play endless ▶" : `Play ${n} ▶`);
      const playBtn = el("button", "btn primary wide setup-go", label());
      playBtn.type = "button";
      playBtn.addEventListener("click", () => {
        if (n > 0) store.set(o.key, n);
        if (o.levels) store.set("peopleLevel", lv);
        dlg.close();
        o.go(n, lv);
      });
      list.append(playBtn);
    };
    draw();
    dlg.showModal();
  }

  // Surprise me: one question from a random game, in that game's own screen, then the next
  const SURPRISE = ["maple", "lifle", "warpath", "kbc", "cricketle", "footble"];
  // the games picked in Settings (all of them until you choose)
  function surpriseGames() {
    const l = store.get("surpriseGames", null);
    const ok = Array.isArray(l) ? l.filter((g) => SURPRISE.includes(g)) : [];
    return ok.length ? ok : SURPRISE.slice();
  }
  let lastSurprise = null;
  function surprise(n) {
    const ok = (g) =>
      g === "maple" || g === "lifle" || (g === "warpath" && window.WarpathUI) || (g === "kbc" && window.KBC) || (window.SportsQuiz && window.SportsQuiz.games[g]);
    const mine = surpriseGames().filter(ok);
    const pool = mine.length > 1 ? mine.filter((g) => g !== lastSurprise) : mine.length ? mine : SURPRISE.filter(ok);
    const g = pool[Math.floor(Math.random() * pool.length)];
    lastSurprise = g;
    const s = {
      n,
      onNext: () => surprise(n + 1),
      onStop: () => {
        lastSurprise = null;
        showHome();
      },
    };
    if (g === "maple" || g === "lifle") return startMix([g === "maple" ? "places" : "people"], s);
    showHome(); // a clean Avdle behind the game
    if (g === "warpath") return window.WarpathUI.open({ surprise: s });
    if (g === "kbc") return window.KBC.open({ surprise: s });
    window.SportsQuiz.games[g].open({ surprise: s });
  }

  async function startMix(cats, sur) {
    if (cats.includes("people") && !P.LIST) {
      toast("Loading famous people…");
      try {
        await loadPeople();
      } catch {
        toast("Couldn't load the famous people list.");
        cats = cats.filter((c) => c !== "people");
        if (!cats.length) return showHome();
      }
    }
    S.mode = "mix";
    S.cats = cats;
    S.mixLog = [];
    S.surprise = sur || null;
    nextMix();
  }
  function nextMix() {
    const n = S.mixLog.length + 1;
    const qLabel = (kind) => (S.surprise ? `🎲 Surprise · question ${S.surprise.n}` : `∞ Question ${n} · ${kind}`);
    const done = (kind) => new Set(S.mixLog.filter((x) => x.kind === kind).map((x) => x.id));
    // random kind, but not the same one three times running
    let kind = S.cats[Math.floor(Math.random() * S.cats.length)];
    const last2 = S.mixLog.slice(-2).map((x) => x.kind);
    if (S.cats.length > 1 && last2.length === 2 && last2.every((k) => k === kind)) kind = S.cats.find((k) => k !== kind);
    if (kind === "places") {
      const p = E.drawPrompts(Math.random, 1, new Set([...SEEN_MAP.ids(), ...done("places")]))[0];
      S.prompts = [p];
      S.idx = 0;
      S.picks = [];
      hideAllPanels();
      $("#runInfo").hidden = false;
      $("#zoomCtl").hidden = false;
      showPrompt();
      $("#promptCount").textContent = qLabel("🌍 country");
    } else if (kind === "people") {
      const person = P.draw(Math.random, 1, new Set([...SEEN_PEOPLE.ids(), ...done("people")]), store.get("peopleLevel", "rising"))[0];
      S.people = [person];
      S.idx = 0;
      S.picks = [];
      showPersonClue(P.clue(person), qLabel("★ person"));
    } else {
      const ev = WP().draw(Math.random, 1, store.get("yearLevel", 2), done("years"))[0];
      showYearQuestion(WP().clue(ev), qLabel("📅 date"), (y) => {
        const res = { ...WP().judge(ev, y), guess: y };
        S.mixLog.push({ kind: "years", id: ev.id, points: res.points });
        showYearResult(ev, res, "Next question", nextMix, ["Stop", showHome]);
      });
    }
  }

  // =====================================================================
  // Animated "how to play" screens, one per game. The ? button shows the one for the game you're in.
  // =====================================================================
  const HT_ART = {
    read: '<svg class="ht-art" viewBox="0 0 120 80"><g class="ht-scroll"><path d="M22 18h70a8 8 0 0 1 0 16H30"/><path d="M30 34v28a8 8 0 0 0 8 8h62"/><path d="M92 34v28a8 8 0 0 0 8 8 8 8 0 0 0 0-16h-8"/><path class="ht-line l1" d="M42 46h40"/><path class="ht-line l2" d="M42 54h32"/><path class="ht-line l3" d="M42 62h22"/></g></svg>',
    pin: '<svg class="ht-art" viewBox="0 0 120 80"><ellipse cx="60" cy="66" rx="46" ry="9" class="ht-fill"/><path d="M22 64q14-10 26-4t26-2 24 4"/><ellipse class="ht-shadow" cx="60" cy="66" rx="8" ry="2.4"/><g class="ht-pin"><path d="M60 64c-2-7-12-12-12-21a12 12 0 0 1 24 0c0 9-10 14-12 21z" class="ht-pinbody"/><circle cx="60" cy="43" r="4.5" class="ht-pinhole"/></g><g class="ht-ripple"><ellipse cx="60" cy="66" rx="10" ry="3"/></g></svg>',
    tiers: '<div class="ht-tiers"><span class="chip t0">100</span><span class="chip t1">250</span><span class="chip t2">450</span><span class="chip t3">700</span><span class="chip t4">1,000</span></div>',
    people: '<svg class="ht-art" viewBox="0 0 120 80"><path d="M10 60q30-22 60-8t40-6" stroke-dasharray="3 5"/><g class="ht-star"><path d="M26 30l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" class="ht-fill-solid"/></g><g class="ht-cross"><path d="M94 26v24M86 34h16"/></g><path class="ht-arc" d="M30 48Q60 6 94 40"/></svg>',
    type: '<div class="ht-typing"><span class="ht-typed">Gandhi</span><i class="ht-caret"></i></div>',
    hint: '<div class="ht-tiers"><span class="chip t3">700</span><span class="ht-arrow">→ hint →</span><span class="chip t1">350</span></div>',
    globe: '<svg class="ht-art" viewBox="0 0 120 80"><g class="ht-spin"><circle cx="60" cy="40" r="28"/><ellipse cx="60" cy="40" rx="12" ry="28"/><path d="M32 40h56M36 26h48M36 54h48"/></g></svg>',
    infinity: '<svg class="ht-art" viewBox="0 0 120 80"><path class="ht-inf" d="M60 40c-10-14-34-14-34 0s24 14 34 0 34-14 34 0-24 14-34 0z"/></svg>',
    calendar: '<svg class="ht-art" viewBox="0 0 120 80"><g class="ht-pop"><rect x="34" y="16" width="52" height="52" rx="6"/><path d="M34 30h52M46 10v12M74 10v12"/><text x="60" y="58" text-anchor="middle" class="ht-num">11</text></g></svg>',
    room: '<svg class="ht-art" viewBox="0 0 120 80"><g class="ht-pop"><rect x="26" y="22" width="68" height="32" rx="8"/><text x="60" y="44" text-anchor="middle" class="ht-num small">ABCD</text></g><g class="ht-fly"><path d="M96 20l14-6-6 14z"/></g></svg>',
    swords: '<svg class="ht-art" viewBox="0 0 120 80"><g class="ht-clash"><path d="M30 68L80 18M74 14l10 0 0 10M38 56l10 10M26 72l7-7"/><path d="M90 68L40 18M46 14l-10 0 0 10M82 56L72 66M94 72l-7-7"/></g></svg>',
    trophy: '<svg class="ht-art" viewBox="0 0 120 80"><g class="ht-pop"><path d="M44 14h32v14c0 12-7 20-16 20s-16-8-16-20z" class="ht-fill"/><path d="M44 18H34c0 10 6 14 12 14M76 18h10c0 10-6 14-12 14M60 48v10M48 66h24l-3-8H51z"/></g><path class="ht-spark s1" d="M24 20l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z"/><path class="ht-spark s2" d="M98 44l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z"/></svg>',
  };
  const HOWTO = {
    countries: {
      eyebrow: "How to play",
      title: "Maple: pin the country",
      steps: [
        ["read", "Read the prompt", "“Pin a country the Danube flows through.”"],
        ["pin", "Drop your pin", "Any right answer scores. Tap, zoom, and lock it in."],
        ["tiers", "Go for the long shot", "Obvious answers earn 100. The ones nobody thinks of earn 1,000."],
      ],
      extra: true,
    },
    infinite: {
      eyebrow: "∞ Maple · endless",
      title: "Pin the country, forever",
      steps: [
        ["read", "Read the prompt", "“Pin a country the Danube flows through.”"],
        ["pin", "Drop your pin", "Every answer shows on the map straight away, so you learn as you go."],
        ["infinity", "It never ends", "Tap Next prompt for another, as long as you like. Stop whenever you want."],
      ],
      extra: true,
    },
    people: {
      eyebrow: "How to play",
      title: "Lifle",
      steps: [
        ["people", "Two markers", "★ is where a famous person was born, ✝ where they died, with the dates."],
        ["type", "Type their name", "The surname is enough and small typos are fine. A famous shared surname needs the first name too."],
        ["hint", "A hint halves the points", "4 names to pick from leaves a quarter. Less famous people score more, from 100 up to 1,000."],
      ],
    },
    daily: {
      eyebrow: "Today's Avdle",
      title: "Eleven questions, same for everyone",
      steps: [
        ["globe", "5 countries", "Pin a country that fits each prompt. The rarer the answer, the more it scores."],
        ["people", "3 famous people", "Name who was born at ★ and died at ✝."],
        ["calendar", "3 dates", "Guess the year of three moments in history, Warpath style."],
      ],
      foot: "Your answers save as you go, so you can stop and come back. A new Avdle starts every midnight.",
    },
    friends: {
      eyebrow: "Play with friends",
      title: "One room, same questions",
      steps: [
        ["room", "Make a room", "Tick what to play: countries, famous people, dates, or several for a random mix. Set the length and the clock, then share the 4-letter code or the link."],
        ["pin", "Everyone answers", "You all get the same questions. Each of you sees only your own result until the end."],
        ["trophy", "Standings", "The final table shows everyone's answers. The host can change the rules or start a rematch."],
      ],
    },
    dates: {
      eyebrow: "How to play",
      title: "Dates: guess the year",
      steps: [
        ["read", "Read the moment", "“Vasco da Gama reaches Calicut by sea.” From 3500 BC to today."],
        ["calendar", "Set the year", "Drag the slider, tap −10/−1/+1/+10, or type it. Tap AD to switch to BC."],
        ["tiers", "Closer scores more", "Exact year 1,000, then close, near, rough. Older moments allow more years off, and hard ones score up to ×2."],
      ],
    },
    warpath: {
      eyebrow: "How to play",
      title: "Warpath",
      steps: [
        ["swords", "Pick an empire", "13 empires, from Ashoka's Maurya to Napoleon's France, each with its real enemies."],
        ["calendar", "Guess the year to fight", "Every moment in history is a battle. The closer your year, the bigger the win."],
        ["trophy", "Build the wonder", "Exact years, or close calls on hard moments, raise the empire's great monument."],
      ],
    },
  };
  function currentHowTo() {
    if (!$("#home").hidden) return "countries";
    if (S.mode === "multi") return "friends";
    if (S.mode === "daily" || (S.mode === "people" && S.daily)) return "daily";
    if (S.mode === "people") return "people";
    if (S.mode === "infinite" || S.mode === "mix") return S.phase === "year" ? "dates" : "infinite";
    if (S.phase === "year") return "dates";
    return "countries";
  }
  const HOWTO_TABS = [
    ["countries", "🍁 Maple"],
    ["daily", "📆 Today's Avdle"],
    ["people", "★ Lifle"],
    ["dates", "📅 Dates"],
    ["infinite", "∞ Endless"],
    ["friends", "⚑ Friends"],
    ["warpath", "⚔ Warpath"],
  ];
  function showHowTo(kind, onStart) {
    const h = HOWTO[kind] || HOWTO.countries;
    if (onStart && store.get("howtoSkip." + kind, false)) return onStart();
    const box = $("#howtoPanel");
    box.replaceChildren();
    if (!onStart) {
      // tabs: learn any game from here
      const tabs = el("div", "ht-tabs");
      tabs.setAttribute("role", "tablist");
      for (const [k, label] of HOWTO_TABS) {
        const t = el("button", "ht-tab" + (k === kind ? " on" : ""), label);
        t.type = "button";
        t.setAttribute("role", "tab");
        t.setAttribute("aria-selected", String(k === kind));
        t.addEventListener("click", () => k !== kind && showHowTo(k));
        tabs.append(t);
      }
      box.append(tabs);
      setTimeout(() => tabs.querySelector(".on")?.scrollIntoView({ inline: "center", block: "nearest" }), 0);
    }
    box.append(el("p", "eyebrow ht-eyebrow", h.eyebrow), el("h2", "title small-title ht-title", h.title));
    const steps = el("ol", "ht-steps");
    h.steps.forEach(([art, title, text], i) => {
      const li = el("li", "ht-step");
      li.style.setProperty("--d", `${0.15 + i * 0.22}s`);
      const pic = el("div", "ht-pic");
      pic.innerHTML = HT_ART[art] || "";
      const words = el("div", "ht-words");
      words.append(el("b", null, `0${i + 1}`), el("strong", null, title), el("span", null, text));
      li.append(pic, words);
      steps.append(li);
    });
    box.append(steps);
    if (h.foot) box.append(el("p", "small center ht-foot", h.foot));
    if (h.extra) {
      const topics = $("#topics").textContent;
      if (topics) box.append(el("p", "topics ht-foot", topics));
      const stats = $("#statsRow");
      if (stats.children.length) {
        const row = el("div", "stats-row ht-foot");
        for (const c of stats.children) row.append(c.cloneNode(true));
        box.append(row);
      }
    }
    const acts = el("div", "camp-actions ht-actions");
    const close = () => ($("#howto").hidden = true);
    if (onStart) {
      // a plain on/off button (saved the moment you tap it)
      const skip = el("button", "ht-skip");
      skip.type = "button";
      const paintSkip = () => {
        const on = store.get("howtoSkip." + kind, false);
        skip.classList.toggle("on", on);
        skip.setAttribute("aria-pressed", String(on));
        skip.replaceChildren(el("span", "ht-box", on ? "✓" : ""), el("span", null, "Don't show this again"));
      };
      skip.addEventListener("click", () => {
        store.set("howtoSkip." + kind, !store.get("howtoSkip." + kind, false));
        paintSkip();
      });
      paintSkip();
      const go = el("button", "btn primary", "Let's go ▶");
      go.addEventListener("click", () => {
        close();
        onStart();
      });
      acts.append(go);
      box.append(acts, skip);
      setTimeout(() => go.focus(), 50);
    } else {
      const ok = el("button", "btn primary", "Got it");
      ok.addEventListener("click", close);
      acts.append(ok);
      box.append(acts);
      setTimeout(() => ok.focus(), 50);
    }
    const ov = $("#howto");
    ov.hidden = false;
    // restart the animations each time it opens
    box.classList.remove("ht-play");
    void box.offsetWidth;
    box.classList.add("ht-play");
    ov.onclick = (e) => e.target === ov && !onStart && close();
  }

  // "Which game?" chooser (Infinite mode and Play with friends both offer Longshot or Warpath)
  function choose(title, options) {
    const dlg = $("#chooseDlg");
    $("#chooseTitle").textContent = title;
    const list = $("#chooseList");
    list.replaceChildren();
    for (const o of options) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "choose-opt" + (o.war ? " war" : "");
      const ico = document.createElement("i");
      ico.textContent = o.icon;
      const name = document.createElement("b");
      name.textContent = o.name;
      const desc = document.createElement("span");
      desc.textContent = o.desc;
      b.append(ico, name, desc);
      b.addEventListener("click", () => {
        dlg.close();
        o.go();
      });
      list.append(b);
    }
    dlg.showModal();
  }
  const openWarpath = (opts) => window.WarpathUI && window.WarpathUI.open(opts);
  $("#playMaple").addEventListener("click", chooseMaple);
  $("#playSurprise").addEventListener("click", () => navigate(() => surprise(1)));
  $("#dropBtn").addEventListener("click", () => (S.mode === "multi" ? mpDrop() : drop()));
  $("#playFriends").addEventListener("click", () => navigate(() => showLobby()));
  $("#playPeople").addEventListener("click", choosePeople);
  $("#guessForm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    submitGuess($("#guessInput").value);
  });
  $("#passBtn").addEventListener("click", () => submitGuess(""));
  $("#hintBtn").addEventListener("click", useHint);
  $("#optsBtn").addEventListener("click", showOptions);

  let resizeId = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeId);
    resizeId = setTimeout(layout, 150);
  });

  applyTheme();
  layout();
  showHome();
  // invite link (?room=CODE): rejoin if this tab was already in it, else open the join screen
  const inviteCode = new URLSearchParams(location.search).get("room");
  if (inviteCode && canMulti) {
    const saved = mpLoadCreds();
    if (saved && saved.code === inviteCode.toUpperCase()) {
      MP.creds = saved;
      showLobby();
      $("#mpStatus").textContent = "Reconnecting…";
      mpConnect(() => mpSend({ t: "rejoin", ...MP.creds }));
    } else showLobby(inviteCode);
  }
  if (!store.get("welcomed", false) && !inviteCode) {
    store.set("welcomed", true);
    showHowTo("countries");
  }
})();
