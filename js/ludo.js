// Ludo: the classic board for 4 colours, played with one die (as in Ludo King).
//   - on one device: any colour can be a person or the computer, so 1 to 4 people can play
//   - with friends: a room of up to 4 phones (made from Play with friends); the server rolls the die and
//     the computer can play the empty colours
// The rules are in js/ludo-rules.js (shared with the server). Each colour has its own corner panel; the die
// sits in the panel of whoever's turn it is. Every roll and move is an event the screen animates, the same
// way for both kinds of game.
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
  const LR = window.LudoRules;
  if (!root || !LR) return;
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
  const STARS = new Set([8, 21, 34, 47]);
  const LAST = LR.LAST; // progress: -1 yard, 0..50 round the board, 51..55 home column, 56 home
  const absOf = LR.absOf;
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
      <span class="lu-meta" data-meta></span>
      <span class="lu-turn" data-turn></span>
      <button class="lu-x" type="button" data-testparty title="Test the winner's dance (temporary)">🐼 Test</button>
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
  cube.addEventListener("click", () => tapDie());

  // =====================================================================
  // State: S is the game itself (one device only; online it lives on the server), G is what the screen
  // shows. Events go through a queue: each is animated, then G becomes the state after it.
  // =====================================================================
  let S = null, G = null, pos = null, toks = null;
  let queue = [], animating = false, timer = 0;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const ON = { ws: null, code: null, me: null, host: null, players: [], creds: null, leaving: false, cpu: true, sent: false, err: "" };
  const online = () => !!ON.code;
  const isHost = () => ON.me != null && ON.me === ON.host;
  const canOnline = /^https?:$/.test(location.protocol);
  const myName = () => (window.Profile && window.Profile.name()) || "";

  // whose turn the person holding this screen can play
  function mine(ci) {
    const p = G && G.players[ci];
    if (!p || !p.on || p.cpu) return false;
    return online() ? p.id === ON.me : true;
  }
  const canRoll = () => G && !G.over && !G.rolled && !animating && mine(G.turn) && !(online() && ON.sent);

  function buildTokens() {
    board.querySelectorAll(".lu-tok").forEach((t) => t.remove());
    toks = G.players.map((p) =>
      p.on
        ? p.tok.map((_, k) => {
            const t = el("button", "lu-tok c-" + COLORS[p.ci].id);
            t.type = "button";
            t.innerHTML = PAWN;
            t.setAttribute("aria-label", `${COLORS[p.ci].name} token ${k + 1}`);
            t.addEventListener("click", () => tapToken(p.ci, k));
            board.append(t);
            return t;
          })
        : null
    );
    pos = G.players.map((p) => p.tok.slice());
  }

  // ---------- setup (one device) ----------
  function showSetup() {
    stopLocal();
    S = G = null;
    board.querySelectorAll(".lu-tok").forEach((t) => t.remove());
    $("[data-turn]").textContent = "";
    root.classList.add("setup");
    COLORS.forEach((_, ci) => panelEl(ci).replaceChildren());
    const seats = store.get("seats", ["you", "cpu", "cpu", "cpu"]);
    const names = store.get("names", ["", "", "", ""]);
    const me = myName() || "You";
    const box = el("div", "lu-modal-box lu-setup");
    // two ways to play
    const modes = el("div", "lu-modes");
    const here = el("button", "lu-mode on");
    here.type = "button";
    here.append(el("b", null, "📱 On this device"), el("small", null, "Pass it round, or play the computer"));
    const friends = el("button", "lu-mode");
    friends.type = "button";
    friends.append(el("b", null, "🌐 Play with friends"), el("small", null, canOnline ? "Up to 4 phones in a room" : "Needs the Avdle server"));
    friends.disabled = !canOnline;
    friends.addEventListener("click", () => {
      close(true);
      if (window.openFriends) window.openFriends("ludo");
    });
    modes.append(here, friends);
    box.append(modes, el("h2", "lu-h", "Who's playing?"), el("p", "lu-p", "Each colour can be a person or the computer. Turn colours off for a smaller game."));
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
      const n = seats.filter((x) => x !== "off").length;
      go.disabled = n < 2 || !seats.includes("you");
      go.textContent = n < 2 ? "Pick at least 2 colours" : !seats.includes("you") ? "Add at least one person" : `Start · ${n} players`;
    };
    go.addEventListener("click", () => {
      store.set("seats", seats);
      store.set("names", names);
      modal.hidden = true;
      startLocal(seats, names, me);
    });
    box.append(list, go);
    draw();
    modal.replaceChildren(box);
    modal.hidden = false;
  }

  const PAWN = `<svg viewBox="0 0 40 52" aria-hidden="true"><ellipse cx="20" cy="48" rx="14" ry="3.5" class="sh"/><path class="body" d="M20 3a9 9 0 0 1 5.6 16c4.4 2.6 7.4 8.6 8.4 16.5.4 3.3 2.5 5 2.5 7.3 0 2.8-7.5 4.7-16.5 4.7S3.5 45.6 3.5 42.8c0-2.3 2.1-4 2.5-7.3 1-7.9 4-13.9 8.4-16.5A9 9 0 0 1 20 3z"/><ellipse class="shine" cx="15.5" cy="10" rx="3.2" ry="4.2"/></svg>`;

  function startLocal(seats, names, me) {
    root.classList.remove("setup");
    S = LR.create(COLORS.map((col, ci) => ({ on: seats[ci] !== "off", cpu: seats[ci] === "cpu", name: seats[ci] === "cpu" ? "Computer" : (names[ci] || "").trim() || (ci === 0 ? me : col.name) })));
    G = clone(S);
    buildTokens();
    place();
    showFace(1, false);
    drawPanels();
    localNext(null);
  }
  function stopLocal() {
    clearTimeout(timer);
    queue = [];
  }
  // the computer and the one-choice moves, on one device
  function localNext(ev) {
    clearTimeout(timer);
    if (!S || online()) return;
    if (S.over) return void (timer = setTimeout(showEnd, 700));
    const cur = S.players[S.turn];
    const pause = ev && ev.kind === "roll" && (ev.three || ev.none) ? 1000 : 0;
    if (cur.cpu) {
      timer = setTimeout(() => {
        if (!S || S.over) return;
        if (!S.rolled) localRoll();
        else {
          const only = LR.onlyChoice(S);
          localMove(only != null ? only : LR.cpuPick(S));
        }
      }, pause + (S.rolled ? 420 : 700));
    } else if (S.rolled) {
      const only = LR.onlyChoice(S);
      if (only != null) timer = setTimeout(() => localMove(only), 300);
    }
  }
  function localRoll() {
    const ev = LR.roll(S, 1 + Math.floor(Math.random() * 6));
    play(ev, clone(S));
  }
  function localMove(k) {
    const ev = LR.move(S, k);
    if (ev) play(ev, clone(S));
  }

  // ---------- the event queue ----------
  function play(ev, st) {
    queue.push([ev, st]);
    pump();
  }
  async function pump() {
    if (animating) return;
    animating = true;
    let last = null;
    while (queue.length) {
      const [ev, st] = queue.shift();
      try {
        await animate(ev);
      } catch (e) {
        console.warn(e);
      }
      if (!st) break;
      G = st;
      if (!toks || !pos) buildTokens();
      pos = G.players.map((p) => p.tok.slice());
      place();
      highlight();
      last = ev;
      drawPanels();
    }
    animating = false;
    drawPanels();
    highlight();
    if (online()) {
      if (G && G.over) setTimeout(showEnd, 900);
    } else localNext(last);
  }
  async function animate(ev) {
    if (!ev || !G) return;
    if (ev.kind === "roll") {
      cube.classList.remove("ready");
      cube.classList.add("rolling");
      showFace(ev.d, !reduced());
      await wait(reduced() ? 120 : 720);
      cube.classList.remove("rolling");
      if (ev.three || ev.none) {
        G.note = ev.three ? `Three 6s in a row: ${G.players[ev.ci].name}'s turn is over.` : `No move for ${G.players[ev.ci].name} this time.`;
        drawPanels();
      }
      return;
    }
    if (ev.kind !== "move") return;
    const t = toks[ev.ci] && toks[ev.ci][ev.k];
    if (!t) return;
    highlight([]);
    const step = reduced() ? 40 : 190;
    if (ev.from < 0) {
      pos[ev.ci][ev.k] = 0;
      place();
      await hop(t, step + 60);
    } else {
      for (let p = ev.from + 1; p <= ev.to; p++) {
        pos[ev.ci][ev.k] = p;
        place();
        await hop(t, step);
      }
    }
    t.classList.add("land");
    setTimeout(() => t.classList.remove("land"), 300);
    for (const h of ev.hits) await sendHome(h.ci, h.k, h.from);
    if (ev.home) {
      t.classList.add("cheer");
      setTimeout(() => t.classList.remove("cheer"), 900);
      await wait(reduced() ? 0 : 400);
    }
    // the winner: a full celebration
    if (ev.place === 1) await celebrate(G.players[ev.ci]);
  }

  // ---------- the winner's party: a dancing panda wearing a Ludo crown with their initial ----------
  function fanfare() {
    try {
      if (JSON.parse(localStorage.getItem("longshot.settings") || "{}").sound !== true) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      const a = (fanfare.ac = fanfare.ac || new AC());
      if (a.state !== "running") a.resume();
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => {
        const t = a.currentTime + i * 0.14, o = a.createOscillator(), g = a.createGain();
        o.type = "triangle";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + (i === 5 ? 0.6 : 0.2));
        o.connect(g).connect(a.destination);
        o.start(t);
        o.stop(t + 0.65);
      });
    } catch {}
  }
  function celebrate(p) {
    return new Promise((res) => {
      const col = COLORS[p.ci];
      const box = el("div", "lu-party c-" + col.id);
      box.setAttribute("role", "status");
      const conf = el("div", "lu-party-conf");
      for (let i = 0; i < 60; i++) {
        const c = el("i");
        c.style.setProperty("--x", Math.random().toFixed(3));
        c.style.setProperty("--d", (Math.random() * 2).toFixed(2) + "s");
        c.style.setProperty("--h", ["#e0403a", "#2fa055", "#f2c230", "#2d6fd6", "#ffffff"][i % 5]);
        c.style.setProperty("--r", Math.round(Math.random() * 360) + "deg");
        conf.append(c);
      }
      const letter = [...String(p.name || col.name).trim()][0]?.toUpperCase() || "★";
      const panda = el("div", "lu-panda");
      panda.innerHTML = `
        <div class="pd-crown"><svg viewBox="0 0 100 72" aria-hidden="true"><path class="cr" d="M6 66 12 16 32 40 50 4 68 40 88 16 94 66Z"/><rect class="cr-band" x="6" y="56" width="88" height="12" rx="3"/><circle class="gem" cx="12" cy="14" r="5"/><circle class="gem" cx="50" cy="4" r="5"/><circle class="gem" cx="88" cy="14" r="5"/></svg><b></b></div>
        <div class="pd-head"><i class="ear l"></i><i class="ear r"></i><i class="patch l"><i></i></i><i class="patch r"><i></i></i><i class="nose"></i><i class="mouth"></i><i class="blush l"></i><i class="blush r"></i></div>
        <div class="pd-body"><i class="arm l"></i><i class="arm r"></i><i class="belly"></i><i class="leg l"></i><i class="leg r"></i></div>`;
      panda.querySelector(".pd-crown b").textContent = letter;
      const text = el("div", "lu-party-text");
      text.append(el("p", "lu-party-eyebrow", "Winner"), el("h2", "lu-party-name", `${p.name} wins!`), el("p", "lu-party-tap", "Tap to continue"));
      box.append(conf, panda, text);
      root.append(box);
      fanfare();
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        box.classList.add("out");
        setTimeout(() => box.remove(), 350);
        res();
      };
      box.addEventListener("click", finish);
      setTimeout(finish, reduced() ? 1800 : 5200);
    });
  }

  // ---------- drawing ----------
  function place(only) {
    if (!G || !pos) return;
    // tokens sharing a square stand side by side, a little smaller
    const groups = {};
    G.players.forEach((p) => p.on && toks[p.ci] && pos[p.ci].forEach((at, k) => {
      const [r, c] = spot(p.ci, at, k);
      const key = at < 0 ? `y${p.ci}${k}` : at === LAST ? `f${p.ci}` : `${r},${c}`;
      (groups[key] = groups[key] || []).push([p, k, r, c]);
    }));
    for (const g of Object.values(groups)) {
      const n = g.length;
      g.forEach(([p, k, r, c], j) => {
        const t = toks[p.ci][k];
        if (only && only !== t) return;
        const off = n > 1 ? (j - (n - 1) / 2) * (n > 2 ? 0.26 : 0.32) : 0;
        t.style.left = `${((c + off) / 15) * 100}%`;
        t.style.top = `${((r - (n > 1 ? Math.abs(off) * 0.25 : 0)) / 15) * 100}%`;
        t.style.setProperty("--s", n > 1 ? (n > 2 ? 0.66 : 0.78) : 1);
        t.style.zIndex = String(Math.round(r * 10) + j + 10);
        t.classList.toggle("home", pos[p.ci][k] === LAST);
      });
    }
  }
  function drawPanels() {
    if (!G) return;
    COLORS.forEach((col, ci) => {
      const p = G.players[ci];
      const box = panelEl(ci);
      box.className = "lu-panel c-" + col.id + (p.on ? "" : " off") + (p.on && ci === G.turn && !G.over ? " now" : "") + (p.place ? " done" : "") + (online() && p.id === ON.me ? " me" : "");
      box.replaceChildren();
      if (!p.on) return;
      const av = el("span", "lu-av");
      av.innerHTML = PAWN;
      const who = el("span", "lu-who");
      const homeN = p.tok.filter((x) => x === LAST).length;
      const you = online() && p.id === ON.me ? " (you)" : "";
      who.append(el("b", null, p.name + you), el("small", null, p.place ? (p.place === 1 ? "👑 Winner" : `Finished ${LR.ordinal(p.place)}`) : `${homeN}/4 home${p.cpu ? " · computer" : ""}`));
      const slot = el("span", "lu-die-slot");
      if (ci === G.turn && !G.over) {
        slot.append(cube);
        cube.classList.toggle("ready", canRoll());
        cube.disabled = !canRoll();
      }
      if (ci === 1 || ci === 2) box.append(slot, who, av);
      else box.append(av, who, slot);
    });
    const cur = G.players[G.turn];
    const t = $("[data-turn]");
    const many = G.rolled && LR.movable(G, G.turn).length > 1;
    let text;
    if (G.over) text = "Game over";
    else if (G.note) text = G.note;
    else if (mine(G.turn)) text = G.rolled ? (many ? "Tap a glowing token" : "") : online() ? "Your turn: tap the die" : `${cur.name}: tap the die`;
    else text = cur.cpu ? `${cur.name} (${COLORS[cur.ci].name}) is thinking…` : `${cur.name}'s turn…`;
    t.textContent = text;
    t.className = "lu-turn c-" + COLORS[cur.ci].id;
    if (online()) $("[data-meta]").textContent = `Room ${ON.code}`;
  }
  function highlight(ms) {
    if (!G || !toks) return;
    const can = ms || (G.rolled && !animating && mine(G.turn) && !(online() && ON.sent) ? LR.movable(G, G.turn) : []);
    G.players.forEach((p) => p.on && toks[p.ci] && toks[p.ci].forEach((t, k) => t.classList.toggle("can", p.ci === G.turn && can.includes(k))));
  }

  // ---------- what a tap does ----------
  function tapDie() {
    if (!canRoll()) return;
    if (online()) {
      ON.sent = true;
      cube.classList.remove("ready");
      return send({ t: "lroll" });
    }
    localRoll();
  }
  function tapToken(ci, k) {
    if (!G || animating || !G.rolled || ci !== G.turn || !mine(ci)) return;
    if (!LR.movable(G, ci).includes(k)) return;
    if (online()) {
      if (ON.sent) return;
      ON.sent = true;
      highlight([]);
      return send({ t: "lmove", k });
    }
    clearTimeout(timer);
    localMove(k);
  }
  // one hop: the token rises, glides to the next square and lands
  async function hop(t, ms) {
    t.classList.remove("hop");
    void t.offsetWidth;
    t.style.setProperty("--hop", ms + "ms");
    t.classList.add("hop");
    await wait(ms);
  }
  // a knocked-out token slides back the way it came, fast, then drops into its yard
  async function sendHome(ci, k, from) {
    const t = toks[ci] && toks[ci][k];
    if (!t) return;
    t.classList.add("hit");
    const fast = reduced() ? 0 : 28;
    pos[ci][k] = from;
    while (fast && pos[ci][k] > 0) {
      pos[ci][k]--;
      place(t);
      await wait(fast);
    }
    pos[ci][k] = -1;
    place();
    await wait(260);
    t.classList.remove("hit");
  }

  // =====================================================================
  // Online: a room of up to 4 (made from Play with friends, or joined with a code)
  // =====================================================================
  function connect(first) {
    if (ON.ws) {
      try {
        ON.ws.close();
      } catch {}
    }
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws-kbc`);
    ON.ws = ws;
    ON.leaving = false;
    ws.onopen = () => first && first();
    ws.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      onMsg(m);
    };
    ws.onclose = () => {
      if (ON.ws === ws) ON.ws = null;
      if (!ON.leaving && ON.creds && !root.hidden) setTimeout(() => !ON.ws && ON.creds && connect(() => send({ t: "rejoin", code: ON.creds.code, token: ON.creds.token })), 1500);
    };
  }
  const send = (m) => ON.ws && ON.ws.readyState === 1 && ON.ws.send(JSON.stringify(m));
  function onMsg(m) {
    if (m.t === "error") {
      ON.sent = false;
      ON.err = m.msg;
      if (!ON.code) {
        ON.creds = null;
        return roomError(m.msg);
      }
      const e = modal.querySelector(".lu-err");
      if (e) e.textContent = m.msg;
      return drawPanels();
    }
    if (m.t === "joined") {
      Object.assign(ON, { code: m.code, me: m.id, host: m.host, players: m.players || [], creds: { code: m.code, token: m.token } });
      const ph = window.PartyHook;
      if (ph && ph.g === "ludo" && ph.onCode) ph.onCode(m.code);
      return;
    }
    if (m.t === "players") {
      ON.players = m.players || [];
      ON.host = m.host;
      if (!G) roomLobby();
      else drawPanels();
      return;
    }
    if (m.t === "lstate") {
      ON.sent = false;
      if (!m.st) {
        // back to the room
        stopLocal();
        G = null;
        toks = pos = null;
        board.querySelectorAll(".lu-tok").forEach((t) => t.remove());
        return roomLobby();
      }
      if (!m.ev || m.ev.kind === "start" || !G) {
        if (window.Party) window.Party.began("ludo");
        queue = [];
        modal.hidden = true;
        root.classList.remove("setup");
        G = m.st;
        buildTokens();
        place();
        drawPanels();
        highlight();
        if (G.over) showEnd();
        return;
      }
      play(m.ev, m.st);
    }
  }
  function roomError(msg) {
    const box = el("div", "lu-modal-box");
    box.append(el("h2", "lu-h", "Couldn't open the room"), el("p", "lu-p", msg));
    const row = el("div", "lu-row");
    const back = el("button", "lu-btn", "Back");
    back.type = "button";
    back.addEventListener("click", () => close(true));
    row.append(back);
    box.append(row);
    modal.replaceChildren(box);
    modal.hidden = false;
  }
  // the room before a game: who's in and which colour they'll get
  function roomLobby() {
    if (!online() || G) return;
    root.classList.add("setup");
    COLORS.forEach((_, ci) => panelEl(ci).replaceChildren());
    $("[data-turn]").textContent = "";
    $("[data-meta]").textContent = `Room ${ON.code}`;
    const here = ON.players.filter((p) => p.online).slice(0, 4);
    const cols = LR.colourSeats(here.length);
    const box = el("div", "lu-modal-box lu-setup");
    box.append(el("p", "lu-eyebrow", `Room ${ON.code} · ${ON.players.length} of 4`), el("h2", "lu-h", "Ludo with friends"));
    const list = el("div", "lu-seats");
    here.forEach((p, i) => {
      const row = el("div", "lu-seat lu-seat-online c-" + COLORS[cols[i]].id);
      const pawn = el("span", "lu-seat-pawn");
      pawn.innerHTML = PAWN;
      row.append(pawn, el("b", null, `${p.name}${p.id === ON.me ? " (you)" : ""}${p.id === ON.host ? " · host" : ""}`), el("small", null, COLORS[cols[i]].name));
      list.append(row);
    });
    box.append(list);
    const err = el("p", "lu-err", ON.err || "");
    ON.err = "";
    const row = el("div", "lu-row");
    const leave = el("button", "lu-btn", "Leave");
    leave.type = "button";
    leave.addEventListener("click", () => close(true));
    row.append(leave);
    if (isHost()) {
      const cpu = !!ON.cpu;
      box.append(el("p", "lu-p", cpu ? "The computer plays any empty colours." : "Only the people here play."));
      const go = el("button", "lu-btn primary", here.length < 2 && !cpu ? "Waiting for a friend…" : `Start · ${here.length} ${here.length === 1 ? "person" : "people"}`);
      go.type = "button";
      go.disabled = here.length < 2 && !cpu;
      const start = () => send({ t: "lstart", cpu });
      go.addEventListener("click", start);
      row.append(go);
      if (window.Party) window.Party.autoStart("ludo", here.length, start, cpu ? 1 : 2);
    } else box.append(el("p", "lu-p", "Waiting for the host to start…"));
    box.append(err, row);
    modal.replaceChildren(box);
    modal.hidden = false;
  }
  function leaveRoom() {
    if (!ON.code && !ON.ws) return;
    ON.leaving = true;
    send({ t: "leave" });
    const ws = ON.ws;
    setTimeout(() => ws && ws.close(), 100);
    Object.assign(ON, { ws: null, code: null, me: null, host: null, players: [], creds: null, sent: false });
  }

  // ---------- end, help ----------
  function showEnd() {
    if (!G) return;
    const order = G.players.filter((p) => p.on).sort((a, b) => (a.place || 9) - (b.place || 9));
    const box = el("div", "lu-modal-box lu-endbox");
    const crown = el("div", "lu-crown c-" + COLORS[order[0].ci].id);
    crown.innerHTML = PAWN;
    box.append(crown, el("p", "lu-eyebrow", "Game over"), el("h2", "lu-h", `${order[0].name} wins!`));
    const ol = el("ol", "lu-end");
    for (const p of order) {
      const li = el("li", "c-" + COLORS[p.ci].id);
      li.append(el("i", "lu-dot"), el("span", null, `${p.name}${p.cpu ? " (computer)" : ""}`), el("b", null, p.place ? LR.ordinal(p.place) : "–"));
      ol.append(li);
    }
    const row = el("div", "lu-row");
    const home = el("button", "lu-btn", online() ? "Leave" : "Back to Avdle");
    home.type = "button";
    home.addEventListener("click", () => close(true));
    row.append(home);
    if (!online()) {
      const again = el("button", "lu-btn primary", "Play again");
      again.type = "button";
      again.addEventListener("click", showSetup);
      row.append(again);
    } else if (window.Party && window.Party.inRoom("ludo")) {
      home.hidden = true;
      const back = el("button", "lu-btn primary", "Back to the room");
      back.type = "button";
      back.addEventListener("click", () => window.Party.back());
      row.append(back);
    } else if (isHost()) {
      const again = el("button", "lu-btn primary", "Play again");
      again.type = "button";
      again.addEventListener("click", () => send({ t: "lstart", cpu: !!ON.cpu }));
      row.append(again);
    } else box.append(el("p", "lu-p", "The host can start another game."));
    box.append(ol, row);
    modal.replaceChildren(box);
    modal.hidden = false;
    // a friends room keeps score: first place scores most
    const ph = window.PartyHook;
    const me = online() && G.players.find((p) => p.id === ON.me);
    if (ph && ph.g === "ludo" && ph.onDone && me) ph.onDone({ value: 5 - (me.place || 4), label: LR.ordinal(me.place || 4) });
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
      "With friends: everyone plays on their own phone (up to 4). If someone goes quiet for 30 seconds, the computer moves for them.",
    ].forEach((t) => ul.append(el("li", null, t)));
    const ok = el("button", "lu-btn primary", "Got it");
    ok.type = "button";
    ok.addEventListener("click", help);
    box.append(ul, ok);
    modal.replaceChildren(box);
    modal.hidden = false;
  }
  $("[data-help]").addEventListener("click", help);
  // TEMPORARY: try the winner's dance without finishing a game (remove once it's approved)
  $("[data-testparty]").addEventListener("click", () => {
    const ci = Math.floor(Math.random() * 4);
    celebrate({ ci, name: myName() || COLORS[ci].name });
  });

  // ---------- leaving mid-game: ask in the game's own style ----------
  function askLeave() {
    return new Promise((res) => {
      const prev = { nodes: [...modal.childNodes], hidden: modal.hidden };
      const box = el("div", "lu-modal-box");
      box.append(el("h2", "lu-h", online() ? "Leave the room?" : "Leave this game?"), el("p", "lu-p", online() ? "The computer will play your colour." : "This game of Ludo will be lost."));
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
    if (online()) return G ? drawPanels() : roomLobby();
    $("[data-meta]").textContent = "";
    if (!G || G.over) showSetup();
    else drawPanels();
  }
  // a room from Play with friends: make it (code null) or join it
  function openRoom(code, opts = {}) {
    if (online()) leaveRoom();
    stopLocal();
    S = G = null;
    toks = pos = null;
    board.querySelectorAll(".lu-tok").forEach((t) => t.remove());
    ON.cpu = opts.cpu !== false;
    root.hidden = false;
    document.body.classList.add("lu-open");
    root.classList.add("setup");
    const box = el("div", "lu-modal-box");
    box.append(el("p", "lu-p", code ? "Joining the room…" : "Making the room…"), el("p", "lu-err"));
    modal.replaceChildren(box);
    modal.hidden = false;
    const name = myName() || "Player";
    connect(() => send(code ? { t: "join", code, game: "ludo", name } : { t: "create", kind: "party", game: "ludo", name }));
  }
  async function close(force) {
    const playing = online() ? G && !G.over : G && !G.over && G.players.some((p) => p.tok.some((x) => x >= 0));
    if (!force && playing && !(await askLeave())) return;
    stopLocal();
    if (online()) leaveRoom();
    S = G = null;
    toks = pos = null;
    modal.hidden = true;
    root.hidden = true;
    document.body.classList.remove("lu-open");
  }
  $("[data-exit]").addEventListener("click", () => close(false));
  document.addEventListener("keydown", (e) => {
    if (root.hidden) return;
    if (e.key === "Escape") return close(false);
    if ((e.key === " " || e.key === "Enter") && canRoll() && modal.hidden) {
      e.preventDefault();
      tapDie();
    }
  });
  for (const b of document.querySelectorAll("[data-ludo]"))
    b.addEventListener("click", () => {
      b.closest("dialog")?.close();
      open();
    });
  window.Ludo = { open, openRoom, close };
})();
