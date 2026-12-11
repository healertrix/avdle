// Ludo: the classic board for 4 colours on one device, played with one die (as in Ludo King).
// Any colour can be a person or the computer, so 1 to 4 people can play and the computer fills the
// empty seats. Each colour has its own corner panel; the die sits in the panel of whoever's turn it is.
// Rules (the usual ones):
//   - roll a 6 to bring a token out onto your start square
//   - a 6 gives another roll; three 6s in a row and your turn ends
//   - land on another colour's token (not on a ★ or a start square) to send it back to its yard,
//     and roll again
//   - 51 squares round the board, then 5 up your own home column; you need the exact number to get home
//   - getting a token home earns another roll; first with all four home wins, the rest play on for places
(() => {
  "use strict";
  const root = document.getElementById("ludo");
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- the board: 15 × 15 squares ----------
  const TRACK = []; // the 52 squares round the board, clockwise from red's start square
  const push = (r, c) => TRACK.push([r, c]);
  for (let c = 1; c <= 5; c++) push(6, c);
  for (let r = 5; r >= 0; r--) push(r, 6);
  push(0, 7), push(0, 8);
  for (let r = 1; r <= 5; r++) push(r, 8);
  for (let c = 9; c <= 14; c++) push(6, c);
  push(7, 14), push(8, 14);
  for (let c = 13; c >= 9; c--) push(8, c);
  for (let r = 9; r <= 14; r++) push(r, 8);
  push(14, 7), push(14, 6);
  for (let r = 13; r >= 9; r--) push(r, 6);
  for (let c = 5; c >= 0; c--) push(8, c);
  push(7, 0), push(6, 0);
  const COLORS = [
    { id: "red", name: "Red", start: 0, home: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], base: [[2, 2], [2, 4], [4, 2], [4, 4]], arrow: "→" },
    { id: "green", name: "Green", start: 13, home: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], base: [[2, 11], [2, 13], [4, 11], [4, 13]], arrow: "↓" },
    { id: "yellow", name: "Yellow", start: 26, home: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], base: [[11, 11], [11, 13], [13, 11], [13, 13]], arrow: "←" },
    { id: "blue", name: "Blue", start: 39, home: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], base: [[11, 2], [11, 4], [13, 2], [13, 4]], arrow: "↑" },
  ];
  // finished tokens gather in their colour's triangle in the middle
  const FINISH = [[7.5, 6.6], [6.6, 7.5], [7.5, 8.4], [8.4, 7.5]];
  const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
  const STARS = new Set([8, 21, 34, 47]);
  const LAST = 56; // progress: -1 yard, 0..50 round the board, 51..55 home column, 56 home
  const absOf = (ci, p) => (COLORS[ci].start + p) % 52;
  // centre of a token's square, in board squares (0..15)
  function spot(ci, p, k) {
    if (p < 0) return COLORS[ci].base[k];
    if (p === LAST) return FINISH[ci];
    const [r, c] = p <= 50 ? TRACK[absOf(ci, p)] : COLORS[ci].home[p - 51];
    return [r + 0.5, c + 0.5];
  }

  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem("ludo." + k);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("ludo." + k, JSON.stringify(v));
      } catch {}
    },
  };

  // ---------- the screen ----------
  root.innerHTML = `
    <header class="lu-top">
      <span class="lu-brand"><i class="lu-logo"><b></b><b></b><b></b><b></b></i>Ludo</span>
      <span class="lu-turn" data-turn></span>
      <button class="lu-x" type="button" data-help aria-label="How to play">?</button>
      <button class="lu-x" type="button" data-exit>✕ <span>Exit</span></button>
    </header>
    <div class="lu-main" data-main>
      <div class="lu-table">
        <div class="lu-panels top"><div class="lu-panel" data-p="0"></div><div class="lu-panel" data-p="1"></div></div>
        <div class="lu-board" data-board></div>
        <div class="lu-panels bottom"><div class="lu-panel" data-p="3"></div><div class="lu-panel" data-p="2"></div></div>
      </div>
    </div>
    <div class="lu-modal" data-modal hidden></div>`;
  const board = $("[data-board]");
  const modal = $("[data-modal]");
  const panelEl = (ci) => $(`[data-p="${ci}"]`);

  (function drawBoard() {
    const kind = {};
    TRACK.forEach(([r, c], i) => (kind[r + "," + c] = { i }));
    COLORS.forEach((col, ci) => {
      col.home.forEach(([r, c]) => (kind[r + "," + c] = { home: ci }));
      kind[TRACK[col.start].join(",")] = { i: col.start, start: ci };
    });
    for (let r = 0; r < 15; r++)
      for (let c = 0; c < 15; c++) {
        const k = kind[r + "," + c];
        if (!k) continue;
        const d = el("div", "lu-sq");
        d.style.gridRow = r + 1;
        d.style.gridColumn = c + 1;
        if (k.home != null) d.classList.add("tint", "c-" + COLORS[k.home].id);
        if (k.start != null) {
          d.classList.add("tint", "c-" + COLORS[k.start].id, "start");
          d.dataset.arrow = COLORS[k.start].arrow;
        }
        if (k.i != null && STARS.has(k.i)) d.classList.add("star");
        board.append(d);
      }
    // the four yards, each with four white rings for its tokens
    [["red", 1, 1], ["green", 1, 10], ["yellow", 10, 10], ["blue", 10, 1]].forEach(([id, r, c]) => {
      const y = el("div", "lu-yard c-" + id);
      y.style.gridRow = `${r} / span 6`;
      y.style.gridColumn = `${c} / span 6`;
      const inner = el("div", "lu-yard-in");
      for (let k = 0; k < 4; k++) inner.append(el("i"));
      y.append(inner);
      board.append(y);
    });
    // the middle: four triangles pointing at each colour's home column
    const mid = el("div", "lu-mid");
    mid.style.gridRow = "7 / span 3";
    mid.style.gridColumn = "7 / span 3";
    mid.innerHTML = `<svg viewBox="0 0 3 3" preserveAspectRatio="none" aria-hidden="true">
      <polygon points="0,0 1.5,1.5 0,3" fill="#e0403a"/><polygon points="0,0 3,0 1.5,1.5" fill="#2fa055"/>
      <polygon points="3,0 3,3 1.5,1.5" fill="#f2c230"/><polygon points="0,3 1.5,1.5 3,3" fill="#2d6fd6"/></svg>`;
    board.append(mid);
  })();

  // ---------- the die: a 3D cube ----------
  // faces: front 1, right 2, top 3, bottom 4, left 5, back 6; the angles that bring each to the front
  const FACE_ROT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const cube = el("button", "lu-die");
  cube.type = "button";
  cube.setAttribute("aria-label", "Roll the die");
  const cubeIn = el("span", "lu-cube");
  ["front", "right", "top", "bottom", "left", "back"].forEach((side, i) => {
    const f = el("span", "lu-cf " + side);
    for (let j = 0; j < 9; j++) f.append(el("i", PIPS[i + 1].includes(j) ? "on" : ""));
    cubeIn.append(f);
  });
  cube.append(cubeIn, el("span", "lu-die-shadow"));
  let rot = [0, 0];
  function showFace(n, spin) {
    const [x, y] = FACE_ROT[n];
    // always tumble forwards: add whole turns on top of where the cube already is
    const turns = spin ? 2 + Math.floor(Math.random() * 2) : 0;
    const bx = Math.ceil(rot[0] / 360) * 360 + turns * 360, by = Math.ceil(rot[1] / 360) * 360 + turns * 360;
    rot = [bx + x, by + y];
    cubeIn.style.transform = `rotateX(${rot[0]}deg) rotateY(${rot[1]}deg)`;
  }
  cube.addEventListener("click", () => {
    const cur = G && G.players[G.turn];
    if (cur && !cur.cpu) roll();
  });

  // ---------- setup ----------
  let G = null;
  function showSetup() {
    G = null;
    board.querySelectorAll(".lu-tok").forEach((t) => t.remove());
    $("[data-turn]").textContent = "";
    root.classList.add("setup");
    COLORS.forEach((_, ci) => panelEl(ci).replaceChildren());
    const seats = store.get("seats", ["you", "cpu", "cpu", "cpu"]);
    const names = store.get("names", ["", "", "", ""]);
    const me = (window.Profile && window.Profile.name()) || "You";
    const box = el("div", "lu-modal-box lu-setup");
    box.append(el("p", "lu-eyebrow", "New game"), el("h2", "lu-h", "Who's playing?"), el("p", "lu-p", "Each colour can be a person or the computer. Turn colours off for a smaller game."));
    const list = el("div", "lu-seats");
    const go = el("button", "lu-btn primary");
    go.type = "button";
    const draw = () => {
      list.replaceChildren();
      COLORS.forEach((col, ci) => {
        const row = el("div", "lu-seat c-" + col.id + (seats[ci] === "off" ? " off" : ""));
        const pawn = el("span", "lu-seat-pawn");
        pawn.innerHTML = PAWN;
        const seg = el("div", "lu-seg");
        for (const [v, label] of [["you", "Person"], ["cpu", "Computer"], ["off", "Off"]]) {
          const b = el("button", seats[ci] === v ? "on" : "", label);
          b.type = "button";
          b.addEventListener("click", () => {
            seats[ci] = v;
            draw();
          });
          seg.append(b);
        }
        const name = el("input", "lu-name");
        name.maxLength = 14;
        name.placeholder = seats[ci] === "cpu" ? "Computer" : seats[ci] === "off" ? "Not playing" : ci === 0 ? me : `${col.name} player`;
        name.value = seats[ci] === "you" ? names[ci] || (ci === 0 && me !== "You" ? me : "") : "";
        name.disabled = seats[ci] !== "you";
        name.addEventListener("input", () => (names[ci] = name.value));
        row.append(pawn, seg, name);
        list.append(row);
      });
      const n = seats.filter((s) => s !== "off").length;
      go.disabled = n < 2 || !seats.includes("you");
      go.textContent = n < 2 ? "Pick at least 2 colours" : !seats.includes("you") ? "Add at least one person" : `Start · ${n} players`;
    };
    go.addEventListener("click", () => {
      store.set("seats", seats);
      store.set("names", names);
      modal.hidden = true;
      start(seats, names, me);
    });
    box.append(list, go);
    draw();
    modal.replaceChildren(box);
    modal.hidden = false;
  }

  const PAWN = `<svg viewBox="0 0 40 52" aria-hidden="true"><ellipse cx="20" cy="48" rx="14" ry="3.5" class="sh"/><path class="body" d="M20 3a9 9 0 0 1 5.6 16c4.4 2.6 7.4 8.6 8.4 16.5.4 3.3 2.5 5 2.5 7.3 0 2.8-7.5 4.7-16.5 4.7S3.5 45.6 3.5 42.8c0-2.3 2.1-4 2.5-7.3 1-7.9 4-13.9 8.4-16.5A9 9 0 0 1 20 3z"/><ellipse class="shine" cx="15.5" cy="10" rx="3.2" ry="4.2"/></svg>`;

  function start(seats, names, me) {
    root.classList.remove("setup");
    G = {
      players: COLORS.map((col, ci) => ({
        ci,
        on: seats[ci] !== "off",
        cpu: seats[ci] === "cpu",
        name: seats[ci] === "cpu" ? "Computer" : (names[ci] || "").trim() || (ci === 0 ? me : col.name),
        tok: [-1, -1, -1, -1],
        place: 0,
      })),
      turn: 0,
      dice: 1,
      sixes: 0,
      rolled: false,
      busy: false,
      places: 0,
      over: false,
      note: "",
    };
    G.turn = G.players.findIndex((p) => p.on);
    board.querySelectorAll(".lu-tok").forEach((t) => t.remove());
    G.players.forEach((p) => {
      if (!p.on) return;
      p.el = p.tok.map((_, k) => {
        const t = el("button", "lu-tok c-" + COLORS[p.ci].id);
        t.type = "button";
        t.innerHTML = PAWN;
        t.setAttribute("aria-label", `${COLORS[p.ci].name} token ${k + 1}`);
        t.addEventListener("click", () => pickToken(p.ci, k));
        board.append(t);
        return t;
      });
    });
    place();
    showFace(1, false);
    nextTurn();
  }

  // ---------- drawing ----------
  function place(only) {
    // tokens sharing a square stand side by side, a little smaller
    const groups = {};
    G.players.forEach((p) => p.on && p.tok.forEach((pos, k) => {
      const [r, c] = spot(p.ci, pos, k);
      const key = pos < 0 ? `y${p.ci}${k}` : pos === LAST ? `f${p.ci}` : `${r},${c}`;
      (groups[key] = groups[key] || []).push([p, k, r, c]);
    }));
    for (const g of Object.values(groups)) {
      const n = g.length;
      g.forEach(([p, k, r, c], j) => {
        if (only && only !== p.el[k]) return;
        const t = p.el[k];
        const off = n > 1 ? (j - (n - 1) / 2) * (n > 2 ? 0.26 : 0.32) : 0;
        t.style.left = `${((c + off) / 15) * 100}%`;
        t.style.top = `${((r - (n > 1 ? Math.abs(off) * 0.25 : 0)) / 15) * 100}%`;
        t.style.setProperty("--s", n > 1 ? (n > 2 ? 0.66 : 0.78) : 1);
        t.style.zIndex = String(Math.round(r * 10) + j + 10);
        t.classList.toggle("home", p.tok[k] === LAST);
      });
    }
  }
  function drawPanels() {
    COLORS.forEach((col, ci) => {
      const p = G.players[ci];
      const box = panelEl(ci);
      box.className = "lu-panel c-" + col.id + (p.on ? "" : " off") + (p.on && ci === G.turn && !G.over ? " now" : "") + (p.place ? " done" : "");
      box.replaceChildren();
      if (!p.on) return;
      const av = el("span", "lu-av");
      av.innerHTML = PAWN;
      const who = el("span", "lu-who");
      const homeN = p.tok.filter((x) => x === LAST).length;
      who.append(el("b", null, p.name), el("small", null, p.place ? (p.place === 1 ? "👑 Winner" : `Finished ${ordinal(p.place)}`) : `${homeN}/4 home${p.cpu ? " · computer" : ""}`));
      const slot = el("span", "lu-die-slot");
      if (ci === G.turn && !G.over) {
        slot.append(cube);
        cube.classList.toggle("ready", !p.cpu && !G.rolled && !G.busy);
        cube.disabled = p.cpu || G.rolled || G.busy;
      }
      // the corner on the board's side holds the die
      if (ci === 1 || ci === 2) box.append(slot, who, av);
      else box.append(av, who, slot);
    });
    const cur = G.players[G.turn];
    const t = $("[data-turn]");
    t.textContent = G.over ? "Game over" : G.note || (cur.cpu ? `${cur.name} (${COLORS[cur.ci].name}) is thinking…` : G.rolled ? (movable(G.turn).length > 1 ? "Tap a glowing token" : "") : `${cur.name}: tap the die`);
    t.className = "lu-turn c-" + COLORS[cur.ci].id;
  }
  const ordinal = (n) => `${n}${["", "st", "nd", "rd"][n] || "th"}`;

  // ---------- moves ----------
  function targetOf(ci, k, d) {
    const p = G.players[ci].tok[k];
    if (p === LAST) return null;
    if (p < 0) return d === 6 ? 0 : null;
    return p + d <= LAST ? p + d : null;
  }
  const movable = (ci) => [0, 1, 2, 3].filter((k) => targetOf(ci, k, G.dice) != null);

  async function roll() {
    if (!G || G.busy || G.rolled || G.over) return;
    G.busy = true;
    G.note = "";
    cube.classList.remove("ready");
    cube.disabled = true;
    G.dice = 1 + Math.floor(Math.random() * 6);
    cube.classList.add("rolling");
    showFace(G.dice, !reduced());
    await wait(reduced() ? 120 : 720);
    cube.classList.remove("rolling");
    G.rolled = true;
    G.busy = false;
    const cur = G.players[G.turn];
    G.sixes = G.dice === 6 ? G.sixes + 1 : 0;
    if (G.sixes === 3) {
      G.note = `Three 6s in a row: ${cur.name}'s turn is over.`;
      drawPanels();
      await wait(1100);
      return endTurn(false);
    }
    const ms = movable(G.turn);
    highlight(ms);
    drawPanels();
    if (!ms.length) {
      G.note = cur.cpu ? "" : "No move this time.";
      drawPanels();
      await wait(cur.cpu ? 600 : 900);
      return endTurn(G.dice === 6);
    }
    if (cur.cpu) {
      await wait(420);
      return move(G.turn, cpuPick(G.turn, ms));
    }
    // only one choice (or all the same): move it
    if (ms.length === 1 || new Set(ms.map((k) => G.players[G.turn].tok[k])).size === 1) {
      await wait(300);
      return move(G.turn, ms[0]);
    }
  }
  function highlight(ms) {
    G.players.forEach((p) => p.on && p.el.forEach((t, k) => t.classList.toggle("can", p.ci === G.turn && ms.includes(k) && !p.cpu)));
  }
  function pickToken(ci, k) {
    if (!G || G.busy || !G.rolled || ci !== G.turn || G.players[ci].cpu) return;
    if (!movable(ci).includes(k)) return;
    move(ci, k);
  }
  // one hop: the token rises, glides to the next square and lands
  async function hop(t, ms) {
    t.classList.remove("hop");
    void t.offsetWidth;
    t.style.setProperty("--hop", ms + "ms");
    t.classList.add("hop");
    await wait(ms);
  }
  async function move(ci, k) {
    G.busy = true;
    highlight([]);
    drawPanels();
    const p = G.players[ci];
    const t = p.el[k];
    const to = targetOf(ci, k, G.dice);
    const step = reduced() ? 40 : 190;
    if (p.tok[k] < 0) {
      p.tok[k] = 0;
      place();
      await hop(t, step + 60);
    } else {
      while (p.tok[k] < to) {
        p.tok[k]++;
        place();
        await hop(t, step);
      }
    }
    t.classList.add("land");
    setTimeout(() => t.classList.remove("land"), 300);
    let again = G.dice === 6;
    // knock out anyone standing there
    if (to <= 50 && !SAFE.has(absOf(ci, to))) {
      const a = absOf(ci, to);
      for (const o of G.players) {
        if (!o.on || o.ci === ci) continue;
        for (let j = 0; j < 4; j++) {
          const q = o.tok[j];
          if (q >= 0 && q <= 50 && absOf(o.ci, q) === a) {
            again = true;
            G.note = `${p.name} knocked out ${o.name}'s token!`;
            await sendHome(o, j);
          }
        }
      }
    }
    if (to === LAST) {
      again = true;
      t.classList.add("cheer");
      setTimeout(() => t.classList.remove("cheer"), 900);
      G.note = `${p.name} got a token home!`;
      if (p.tok.every((x) => x === LAST)) {
        p.place = ++G.places;
        G.note = p.place === 1 ? `${p.name} wins! 👑` : `${p.name} finishes ${ordinal(p.place)}.`;
        again = false;
        const left = G.players.filter((x) => x.on && !x.place);
        if (left.length <= 1) {
          if (left[0]) left[0].place = ++G.places;
          G.over = true;
          G.busy = false;
          drawPanels();
          await wait(700);
          return showEnd();
        }
      }
    }
    G.busy = false;
    endTurn(again);
  }
  // a knocked-out token slides back the way it came, fast, then drops into its yard
  async function sendHome(o, j) {
    const t = o.el[j];
    t.classList.add("hit");
    const fast = reduced() ? 0 : 28;
    while (fast && o.tok[j] > 0) {
      o.tok[j]--;
      place(t);
      await wait(fast);
    }
    o.tok[j] = -1;
    place();
    await wait(260);
    t.classList.remove("hit");
  }
  async function endTurn(again) {
    if (!G || G.over) return;
    G.rolled = false;
    if (!again || G.players[G.turn].place) {
      G.sixes = 0;
      let n = G.turn;
      do n = (n + 1) % 4;
      while (!G.players[n].on || G.players[n].place);
      G.turn = n;
    }
    nextTurn();
  }
  async function nextTurn() {
    if (!G || G.over) return;
    drawPanels();
    const cur = G.players[G.turn];
    if (cur.cpu) {
      await wait(700);
      if (G && !G.over && G.players[G.turn] === cur && !G.rolled) roll();
    }
  }

  // ---------- the computer ----------
  // a decent player: get home, knock out, get out of the yard, stay safe, push the leader
  function danger(ci, p) {
    if (p < 0 || p > 50) return false;
    const a = absOf(ci, p);
    if (SAFE.has(a)) return false;
    for (const o of G.players) {
      if (!o.on || o.ci === ci) continue;
      for (const q of o.tok) {
        if (q < 0 || q > 50) continue;
        const gap = (a - absOf(o.ci, q) + 52) % 52;
        if (gap >= 1 && gap <= 6 && q + gap <= 50) return true;
      }
    }
    return false;
  }
  function cpuPick(ci, ms) {
    let best = ms[0], bestScore = -Infinity;
    for (const k of ms) {
      const from = G.players[ci].tok[k];
      const to = targetOf(ci, k, G.dice);
      let s = to / 10;
      if (to === LAST) s += 100;
      if (from < 0) s += 60;
      if (to > 50 && from <= 50) s += 30;
      if (to <= 50) {
        const a = absOf(ci, to);
        if (SAFE.has(a)) s += 20;
        else for (const o of G.players) if (o.on && o.ci !== ci && o.tok.some((q) => q >= 0 && q <= 50 && absOf(o.ci, q) === a)) s += 80;
      }
      if (danger(ci, from) && !danger(ci, to)) s += 40;
      if (danger(ci, to)) s -= 45;
      s += Math.random() * 3;
      if (s > bestScore) (bestScore = s), (best = k);
    }
    return best;
  }

  // ---------- end, help ----------
  function showEnd() {
    const order = G.players.filter((p) => p.on).sort((a, b) => a.place - b.place);
    const box = el("div", "lu-modal-box lu-endbox");
    const crown = el("div", "lu-crown c-" + COLORS[order[0].ci].id);
    crown.innerHTML = PAWN;
    box.append(crown, el("p", "lu-eyebrow", "Game over"), el("h2", "lu-h", `${order[0].name} wins!`));
    const ol = el("ol", "lu-end");
    for (const p of order) {
      const li = el("li", "c-" + COLORS[p.ci].id);
      li.append(el("i", "lu-dot"), el("span", null, `${p.name}${p.cpu ? " (computer)" : ""}`), el("b", null, ordinal(p.place)));
      ol.append(li);
    }
    const row = el("div", "lu-row");
    const home = el("button", "lu-btn", "Back to Avdle");
    home.type = "button";
    home.addEventListener("click", () => close(true));
    const again = el("button", "lu-btn primary", "Play again");
    again.type = "button";
    again.addEventListener("click", showSetup);
    row.append(home, again);
    box.append(ol, row);
    modal.replaceChildren(box);
    modal.hidden = false;
  }
  let helpPrev = null;
  function help() {
    if (helpPrev) {
      modal.replaceChildren(...helpPrev.nodes);
      modal.hidden = helpPrev.hidden;
      helpPrev = null;
      return;
    }
    helpPrev = { nodes: [...modal.childNodes], hidden: modal.hidden };
    const box = el("div", "lu-modal-box");
    box.append(el("p", "lu-eyebrow", "How to play"), el("h2", "lu-h", "Ludo"));
    const ul = el("ul", "lu-rules");
    [
      "Roll a 6 to bring a token out onto your start square.",
      "A 6 gives you another roll. Three 6s in a row and your turn ends.",
      "Land on another colour's token to send it back to its yard, and roll again. Tokens on a ★ or a start square are safe.",
      "Go once round the board, then up your own coloured column. You need the exact number to get home.",
      "Getting a token home earns another roll. First with all four home wins; the rest play on for places.",
    ].forEach((t) => ul.append(el("li", null, t)));
    const ok = el("button", "lu-btn primary", "Got it");
    ok.type = "button";
    ok.addEventListener("click", help);
    box.append(ul, ok);
    modal.replaceChildren(box);
    modal.hidden = false;
  }
  $("[data-help]").addEventListener("click", help);

  // ---------- leaving mid-game: ask in the game's own style ----------
  function askLeave() {
    return new Promise((res) => {
      const prev = { nodes: [...modal.childNodes], hidden: modal.hidden };
      const box = el("div", "lu-modal-box");
      box.append(el("h2", "lu-h", "Leave this game?"), el("p", "lu-p", "This game of Ludo will be lost."));
      const row = el("div", "lu-row");
      const done = (v) => {
        modal.replaceChildren(...prev.nodes);
        modal.hidden = prev.hidden;
        res(v);
      };
      const stay = el("button", "lu-btn", "Keep playing");
      stay.type = "button";
      stay.addEventListener("click", () => done(false));
      const go = el("button", "lu-btn primary", "Leave");
      go.type = "button";
      go.addEventListener("click", () => done(true));
      row.append(stay, go);
      box.append(row);
      modal.replaceChildren(box);
      modal.hidden = false;
      stay.focus();
    });
  }

  // ---------- open / close ----------
  function open() {
    root.hidden = false;
    document.body.classList.add("lu-open");
    helpPrev = null;
    if (!G || G.over) showSetup();
    else drawPanels();
  }
  async function close(force) {
    if (!force && G && !G.over && G.players.some((p) => p.tok.some((x) => x >= 0)) && !(await askLeave())) return;
    G = null;
    modal.hidden = true;
    root.hidden = true;
    document.body.classList.remove("lu-open");
  }
  $("[data-exit]").addEventListener("click", () => close(false));
  document.addEventListener("keydown", (e) => {
    if (root.hidden) return;
    if (e.key === "Escape") return close(false);
    if ((e.key === " " || e.key === "Enter") && G && !G.rolled && !G.busy && !G.players[G.turn].cpu && modal.hidden) {
      e.preventDefault();
      roll();
    }
  });
  for (const b of document.querySelectorAll("[data-ludo]"))
    b.addEventListener("click", () => {
      b.closest("dialog")?.close();
      open();
    });
  window.Ludo = { open, close };
})();
