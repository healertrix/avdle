// Bingo: everyone gets their own card (no two the same) and races to finish a line.
// Three ways to call the numbers (the rules are in js/bingo-rules.js, shared with the server):
//   - automatic caller: a new ball every few seconds; everyone plays a 75-ball card (B I N G O, free middle)
//   - Bingo master: the host calls the numbers and doesn't play a card
//   - take turns: everyone's card holds 1 to 25; each player in turn cuts a number and it's cut for all;
//     every finished line crosses off a letter of B-I-N-G-O, and the first to five lines wins
// In a classic game you mark the numbers yourself (or switch on auto-mark) and press BINGO! when a line is
// done; the server checks it. The winner's name goes up on every screen.
// Rooms are made from Play with friends; on your own you can practise against the automatic caller.
(() => {
  "use strict";
  const root = document.getElementById("bingo");
  const BR = window.BingoRules;
  if (!root || !BR) return;
  const $ = (s) => root.querySelector(s);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem("bingo." + k);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("bingo." + k, JSON.stringify(v));
      } catch {}
    },
  };
  const canOnline = /^https?:$/.test(location.protocol);
  const myName = () => (window.Profile && window.Profile.name()) || "";
  const button = (label, cls, fn) => {
    const b = el("button", "bg-btn " + (cls || ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  };

  // ---------- sound: the caller's voice and a pop, only when sound is on (Settings, or the speaker) ----------
  const SKEY = "longshot.settings";
  const soundOn = () => {
    try {
      return JSON.parse(localStorage.getItem(SKEY) || "{}").sound === true;
    } catch {
      return false;
    }
  };
  function setSound(v) {
    try {
      const s = JSON.parse(localStorage.getItem(SKEY) || "{}");
      s.sound = !!v;
      localStorage.setItem(SKEY, JSON.stringify(s));
    } catch {}
    paintSound();
    if (!v && window.speechSynthesis) speechSynthesis.cancel();
  }
  let ac = null;
  function pop() {
    if (!soundOn()) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ac = ac || new AC();
      if (ac.state !== "running") ac.resume();
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(880, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 0.32);
    } catch {}
  }
  function say(text) {
    if (!soundOn() || !window.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.95;
      speechSynthesis.speak(u);
    } catch {}
  }
  const spoken = (n, mode) => (mode === "turns" ? String(n) : `${BR.letterOf(n)}, ${n}`);

  root.innerHTML = `
    <header class="bg-top">
      <span class="bg-brand"><b>B</b><b>I</b><b>N</b><b>G</b><b>O</b></span>
      <span class="bg-meta" data-meta></span>
      <button class="bg-x" type="button" data-snd aria-label="Sound"></button>
      <button class="bg-x" type="button" data-help aria-label="How to play">?</button>
      <button class="bg-x" type="button" data-exit>✕ <span>Exit</span></button>
    </header>
    <main class="bg-stage" data-stage></main>
    <div class="bg-win" data-win hidden></div>`;
  const stage = $("[data-stage]");
  const winEl = $("[data-win]");
  const meta = (t) => ($("[data-meta]").textContent = t || "");
  const sndBtn = $("[data-snd]");
  function paintSound() {
    const on = soundOn();
    sndBtn.innerHTML = on
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
    sndBtn.setAttribute("aria-label", on ? "Sound on (tap to mute)" : "Sound off (tap to hear the caller)");
    sndBtn.title = on ? "Mute" : "Sound on";
  }
  sndBtn.addEventListener("click", () => setSound(!soundOn()));
  paintSound();
  const setStage = (...n) => {
    stage.replaceChildren(...n);
  };

  // =====================================================================
  // The game on screen. V is what's shown, from the server (online) or from this browser (practice):
  //   { mode, caller, speed, called, master, turn, turnEnds, winners, over, players, round }, card, marks
  // =====================================================================
  let V = null, card = null, marks = new Set(), lastSeen = 0;
  let auto = store.get("auto", false);
  let tick = 0;
  const isMaster = () => V && V.caller === "master" && N.code && V.master === N.me;
  const myTurn = () => V && V.caller === "turns" && !V.over && V.turn != null && V.turn === (N.code ? N.me : "me");
  const BALL_COL = { B: "#2f6fd8", I: "#e0403a", N: "#8a8f99", G: "#2fa055", O: "#f0a020" };
  function ball(n, cls) {
    const b = el("span", "bg-ball " + (cls || ""));
    if (n == null) {
      b.classList.add("empty");
      b.append(el("b", null, "–"));
      return b;
    }
    const L = V && V.mode === "turns" ? null : BR.letterOf(n);
    b.style.setProperty("--b", L ? BALL_COL[L] : "#7a4fd8");
    if (L) b.append(el("small", null, L));
    b.append(el("b", null, String(n)));
    return b;
  }

  function render() {
    if (!V) return;
    clearInterval(tick);
    const called = new Set(V.called);
    const last = V.called[V.called.length - 1];
    const fresh = V.called.length > lastSeen;
    if (fresh && last != null) {
      pop();
      say(spoken(last, V.mode));
    }
    lastSeen = V.called.length;
    if (auto && card && V.mode === "classic") for (const n of card) if (called.has(n)) marks.add(n);
    meta(N.code ? `Room ${N.code}` : "Practice");

    const wrap = el("div", "bg-play" + (isMaster() ? " master" : ""));

    // the ball: the one just called, and the ones before
    const top = el("section", "bg-caller");
    const big = ball(last, "big" + (fresh ? " drop" : ""));
    const info = el("div", "bg-caller-info");
    const max = BR.MAX[V.mode === "turns" ? "turns" : "classic"];
    info.append(el("p", "bg-count", last == null ? "Get ready…" : `${V.mode === "turns" ? "Number" : "Ball"} ${V.called.length} of ${max}`));
    const strip = el("div", "bg-strip");
    for (const n of V.called.slice(-6, -1).reverse()) strip.append(ball(n, "small"));
    info.append(strip);
    const status = el("p", "bg-status");
    info.append(status);
    top.append(big, info);
    wrap.append(top);

    const paintStatus = () => {
      if (V.over) return (status.textContent = "");
      if (V.caller === "auto") {
        status.textContent = "A new ball every " + V.speed + " seconds";
      } else if (V.caller === "master") {
        const m = (V.players.find((p) => p.id === V.master) || {}).name;
        status.textContent = isMaster() ? "You're the Bingo master: call the numbers" : `${N.hostName || m || "The host"} is calling the numbers`;
      } else {
        const who = V.players.find((p) => p.id === V.turn);
        const left = Math.max(0, Math.ceil(((V.turnEnds || 0) - Date.now()) / 1000));
        status.textContent = myTurn() ? `Your turn: tap a number to cut it for everyone${left ? ` · ${left}s` : ""}` : `${who ? who.name : "Someone"} is cutting a number${left ? ` · ${left}s` : ""}`;
        status.classList.toggle("you", myTurn());
      }
    };
    paintStatus();
    if (V.caller === "turns" && !V.over) tick = setInterval(paintStatus, 1000);

    // the master's button, or my card
    if (isMaster()) {
      const call = button(V.called.length >= 75 ? "All 75 called" : "Call the next number", "primary huge", () => send({ t: "bcall" }));
      call.disabled = V.over || V.called.length >= 75;
      wrap.append(call);
    }
    if (card) {
      const sheet = el("section", "bg-card" + (V.mode === "turns" ? " turns" : ""));
      const lines = BR.lines(card, V.mode === "turns" ? called : new Set([...marks].filter((n) => called.has(n))));
      const head = el("div", "bg-card-head");
      [..."BINGO"].forEach((L, i) => {
        const h = el("b", V.mode === "turns" && i < lines.length ? "lit" : "", L);
        if (V.mode !== "turns") h.style.setProperty("--b", BALL_COL[L]);
        head.append(h);
      });
      sheet.append(head);
      const grid = el("div", "bg-grid");
      const inLine = new Set(lines.flat());
      card.forEach((n, i) => {
        const c = el("button", "bg-cell");
        c.type = "button";
        if (n === 0) {
          c.classList.add("free", "on");
          c.append(el("span", null, "FREE"));
        } else {
          c.append(el("span", null, String(n)));
          const on = V.mode === "turns" ? called.has(n) : marks.has(n);
          c.classList.toggle("on", on);
          if (n === last && on && fresh) c.classList.add("just");
          if (V.mode === "turns" && myTurn() && !called.has(n)) c.classList.add("pick");
        }
        if (inLine.has(i)) c.classList.add("line");
        c.addEventListener("click", () => tapCell(n, c));
        grid.append(c);
      });
      sheet.append(grid);
      wrap.append(sheet);
      if (V.mode === "classic") {
        const acts = el("div", "bg-acts");
        const claim = button("BINGO!", "claim", () => doClaim());
        claim.disabled = V.over;
        if (lines.length) claim.classList.add("ready");
        const am = el("label", "bg-auto");
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = auto;
        cb.addEventListener("change", () => {
          auto = cb.checked;
          store.set("auto", auto);
          render();
        });
        am.append(cb, " Auto-mark");
        acts.append(am, claim);
        wrap.append(acts);
      } else wrap.append(el("p", "bg-hint", `${lines.length} of 5 lines · each line crosses off a letter`));
    }

    // who's playing
    if (V.players.length > 1 || N.code) {
      const ul = el("ul", "bg-players");
      for (const p of V.players) {
        const li = el("li", (p.id === V.turn ? "turn " : "") + (p.online === false ? "off" : ""));
        li.append(el("span", null, `${p.name}${p.id === (N.code ? N.me : "me") ? " (you)" : ""}`));
        if (V.mode === "turns") li.append(el("em", null, "BINGO".slice(0, p.lines || 0) || "·"));
        ul.append(li);
      }
      wrap.append(ul);
    }

    // every number called so far (75-ball games)
    if (V.mode === "classic") {
      const d = el("details", "bg-board");
      d.open = isMaster() || store.get("boardOpen", false);
      d.addEventListener("toggle", () => !isMaster() && store.set("boardOpen", d.open));
      d.append(el("summary", null, `All called numbers · ${V.called.length}`));
      const b = el("div", "bg-board-grid");
      for (let col = 0; col < 5; col++) {
        const row = el("div", "bg-board-row");
        const L = "BINGO"[col];
        const lb = el("b", null, L);
        lb.style.setProperty("--b", BALL_COL[L]);
        row.append(lb);
        for (let k = 1; k <= 15; k++) {
          const n = col * 15 + k;
          row.append(el("i", called.has(n) ? (n === last ? "on last" : "on") : "", String(n)));
        }
        b.append(row);
      }
      d.append(b);
      wrap.append(d);
    }
    setStage(wrap);
    if (V.over && V.winners.length) showWin();
    else winEl.hidden = true;
  }
  function tapCell(n, c) {
    if (!V || V.over || n === 0) return;
    if (V.mode === "turns") {
      if (!myTurn() || V.called.includes(n)) return;
      if (N.code) {
        c.classList.add("on");
        return send({ t: "bcall", n });
      }
      return;
    }
    // classic: mark a called number (or unmark it)
    if (!V.called.includes(n)) {
      c.classList.remove("nope");
      void c.offsetWidth;
      c.classList.add("nope");
      return;
    }
    if (marks.has(n)) marks.delete(n);
    else marks.add(n);
    c.classList.toggle("on", marks.has(n));
    const claim = stage.querySelector(".claim");
    const lines = BR.lines(card, new Set([...marks].filter((x) => V.called.includes(x))));
    if (claim) claim.classList.toggle("ready", lines.length > 0);
    stage.querySelectorAll(".bg-cell").forEach((x, i) => x.classList.toggle("line", lines.flat().includes(i)));
  }
  function doClaim() {
    if (!V || V.over) return;
    if (N.code) return send({ t: "bclaim" });
    // practice: check it here
    if (BR.hasBingo(card, V.called, "classic")) {
      clearTimeout(P.timer);
      V.over = true;
      V.winners = [{ id: "me", name: myName() || "You" }];
      render();
    } else notYet();
  }
  function notYet() {
    const c = stage.querySelector(".claim");
    if (c) {
      c.classList.remove("shake");
      void c.offsetWidth;
      c.classList.add("shake");
      c.textContent = "Not yet!";
      setTimeout(() => c.isConnected && (c.textContent = "BINGO!"), 1400);
    }
  }

  // ---------- the winner, on every screen ----------
  let shownWin = "";
  function showWin() {
    const key = `${V.round}:${V.winners.map((w) => w.id).join(",")}`;
    const me = N.code ? N.me : "me";
    const iWon = V.winners.some((w) => w.id === me);
    if (shownWin !== key) {
      shownWin = key;
      say(iWon ? "Bingo! You win!" : `Bingo! ${V.winners.map((w) => w.name).join(" and ")} wins!`);
      const ph = window.PartyHook;
      if (N.code && ph && ph.g === "bingo" && ph.onDone) ph.onDone({ value: iWon ? 1 : 0, label: iWon ? "Bingo!" : "–" });
    }
    winEl.replaceChildren();
    const box = el("div", "bg-win-box");
    const conf = el("div", "bg-conf");
    for (let i = 0; i < 40; i++) {
      const c = el("i");
      c.style.setProperty("--x", Math.random().toFixed(3));
      c.style.setProperty("--d", (Math.random() * 1.6).toFixed(2) + "s");
      c.style.setProperty("--h", Math.floor(Math.random() * 360));
      conf.append(c);
    }
    const word = el("div", "bg-win-word");
    [..."BINGO!"].forEach((L, i) => {
      const b = el("b", null, L);
      b.style.setProperty("--i", i);
      if (BALL_COL[L]) b.style.setProperty("--b", BALL_COL[L]);
      word.append(b);
    });
    const names = V.winners.map((w) => (w.id === me ? "You" : w.name));
    box.append(word, el("h2", "bg-win-name", iWon && names.length === 1 ? "You win!" : `${names.join(" & ")} ${names.length > 1 ? "share it!" : "wins!"}`));
    box.append(el("p", "bg-win-sub", `after ${V.called.length} ${V.mode === "turns" ? "numbers" : "balls"}`));
    const row = el("div", "bg-row");
    if (N.code) {
      if (N.me === N.host) row.append(button("Back to the room", "", () => send({ t: "blobby" })), button("Play again", "primary", () => startOnline()));
      else row.append(el("p", "bg-wait", "The host can start another game."));
    } else row.append(button("Back", "", showStart), button("Play again", "primary", practice));
    row.append(button("See the card", "ghost", () => (winEl.hidden = true)));
    box.append(row);
    winEl.append(conf, box);
    winEl.hidden = false;
  }

  // =====================================================================
  // Start screen and practice
  // =====================================================================
  function showStart() {
    clearTimeout(P.timer);
    clearInterval(tick);
    V = card = null;
    winEl.hidden = true;
    meta("");
    const c = el("div", "bg-start");
    const hero = el("div", "bg-hero");
    const balls = el("div", "bg-hero-balls");
    for (const n of [7, 22, 41, 53, 68]) {
      V = { mode: "classic" };
      balls.append(ball(n, "hero"));
    }
    V = null;
    hero.append(balls, el("h2", "bg-h", "Bingo"), el("p", "bg-p", "Everyone gets a different card. Mark the numbers as they're called; finish a line first and shout Bingo!"));
    const modes = el("div", "bg-modes");
    const f = el("button", "bg-mode primary");
    f.type = "button";
    f.append(el("i", null, "🌐"), el("b", null, "Play with friends"), el("small", null, canOnline ? "A room with an automatic caller, a Bingo master, or turns" : "Needs the Avdle server"));
    f.disabled = !canOnline;
    f.addEventListener("click", () => {
      close(true);
      if (window.openFriends) window.openFriends("bingo");
    });
    const s = el("button", "bg-mode");
    s.type = "button";
    s.append(el("i", null, "🎱"), el("b", null, "Practice on your own"), el("small", null, "A ball every 4 seconds. How fast can you get a line?"));
    s.addEventListener("click", practice);
    modes.append(f, s);
    c.append(hero, modes);
    setStage(c);
  }
  const P = { timer: 0 };
  function practice() {
    clearTimeout(P.timer);
    winEl.hidden = true;
    shownWin = "";
    card = BR.makeCard("classic");
    marks = new Set();
    lastSeen = 0;
    V = { mode: "classic", caller: "auto", speed: 4, called: [], master: null, turn: null, winners: [], over: false, players: [{ id: "me", name: myName() || "You" }], round: Date.now() };
    render();
    const next = () => {
      if (!V || V.over || N.code) return;
      const n = BR.draw(V.called, "classic");
      if (n == null) return;
      V.called.push(n);
      render();
      P.timer = setTimeout(next, V.speed * 1000);
    };
    P.timer = setTimeout(next, 1500);
  }

  // =====================================================================
  // Online: a room made from Play with friends
  // =====================================================================
  const N = { ws: null, code: null, me: null, host: null, hostName: "", players: [], creds: null, leaving: false, opts: null };
  function connect(first) {
    if (N.ws) {
      try {
        N.ws.close();
      } catch {}
    }
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws-kbc`);
    N.ws = ws;
    N.leaving = false;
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
      if (N.ws === ws) N.ws = null;
      if (!N.leaving && N.creds && !root.hidden) setTimeout(() => !N.ws && N.creds && connect(() => send({ t: "rejoin", code: N.creds.code, token: N.creds.token })), 1500);
    };
  }
  const send = (m) => N.ws && N.ws.readyState === 1 && N.ws.send(JSON.stringify(m));
  function onMsg(m) {
    if (m.t === "error") {
      const e = stage.querySelector(".bg-err");
      if (e) e.textContent = m.msg;
      if (!N.code) N.creds = null;
      return;
    }
    if (m.t === "joined") {
      Object.assign(N, { code: m.code, me: m.id, host: m.host, players: m.players || [], creds: { code: m.code, token: m.token } });
      const ph = window.PartyHook;
      if (ph && ph.g === "bingo" && ph.onCode) ph.onCode(m.code);
      return;
    }
    if (m.t === "players") {
      N.players = m.players || [];
      N.host = m.host;
      N.hostName = (N.players.find((p) => p.id === N.host) || {}).name;
      if (!V) roomLobby();
      return;
    }
    if (m.t === "bnot") return notYet();
    if (m.t === "bstate") {
      if (!m.g) {
        V = card = null;
        winEl.hidden = true;
        return roomLobby();
      }
      const newRound = !V || V.round !== m.g.round;
      if (newRound) {
        marks = new Set();
        lastSeen = Math.max(0, m.g.called.length - 1);
        shownWin = "";
      }
      V = m.g;
      V.turnEnds = Date.now() + (V.turnIn || 0); // the server's clock may differ from this one
      card = m.card;
      render();
    }
  }
  function roomLobby() {
    if (!N.code || V) return;
    meta(`Room ${N.code}`);
    const c = el("div", "bg-start bg-lobby");
    c.append(el("p", "bg-eyebrow", `Room ${N.code}`), el("h2", "bg-h small", "Bingo with friends"));
    const o = N.opts || { mode: "classic", caller: "auto", speed: 5 };
    const how = o.mode === "turns" ? "Take turns: each player cuts a number for everyone. Five lines wins." : o.caller === "master" ? "The host is the Bingo master and calls the numbers." : `Automatic caller: a ball every ${o.speed} seconds. First line wins.`;
    const ul = el("ul", "bg-players lobby");
    for (const p of N.players) ul.append(el("li", p.online ? "" : "off", `${p.name}${p.id === N.me ? " (you)" : ""}${p.id === N.host ? " · host" : ""}`));
    c.append(ul);
    const err = el("p", "bg-err");
    if (N.me === N.host) {
      c.append(el("p", "bg-p", how));
      const n = N.players.filter((p) => p.online).length;
      const min = o.mode === "turns" || o.caller === "master" ? 2 : 1;
      const go = button(n < min ? "Waiting for friends…" : `Deal the cards · ${n} ${n === 1 ? "player" : "players"}`, "primary", startOnline);
      go.disabled = n < min;
      c.append(go);
      if (window.Party) window.Party.autoStart("bingo", n, startOnline, min);
    } else c.append(el("p", "bg-p", "Waiting for the host to deal the cards…"));
    c.append(err, button("Leave", "ghost", () => close(true)));
    setStage(c);
  }
  function startOnline() {
    const o = N.opts || { mode: "classic", caller: "auto", speed: 5 };
    send({ t: "bstart", mode: o.mode, caller: o.caller, speed: o.speed });
  }
  function leaveRoom() {
    if (!N.code && !N.ws) return;
    N.leaving = true;
    send({ t: "leave" });
    const ws = N.ws;
    setTimeout(() => ws && ws.close(), 100);
    Object.assign(N, { ws: null, code: null, me: null, host: null, players: [], creds: null });
  }

  // ---------- help, open, close ----------
  let helpPrev = null;
  function help() {
    if (helpPrev) {
      stage.replaceChildren(...helpPrev);
      helpPrev = null;
      return;
    }
    helpPrev = [...stage.childNodes];
    const c = el("div", "bg-start");
    c.append(el("h2", "bg-h small", "How to play"));
    const ul = el("ol", "bg-rules");
    [
      "Everyone gets their own card. No two cards are the same.",
      "Classic (75 balls): the card has B 1–15, I 16–30, N 31–45 (with a FREE middle square), G 46–60 and O 61–75. When a number on your card is called, tap it to mark it, or switch on Auto-mark.",
      "Finish a line (across, down or corner to corner) and press BINGO! The game checks every number on your line was really called. First to call a good Bingo wins; two Bingos on the same ball share the win.",
      "Bingo master: the host calls the numbers and doesn't play a card.",
      "Take turns: everyone's card has 1 to 25 in a different order. On your turn, tap a number to cut it for everyone. Every finished line crosses off a letter of B-I-N-G-O; the first to five lines wins.",
    ].forEach((t) => ul.append(el("li", null, t)));
    c.append(ul, button("Got it", "primary", help));
    stage.replaceChildren(c);
  }
  $("[data-help]").addEventListener("click", help);
  function open() {
    root.hidden = false;
    document.body.classList.add("bg-open");
    helpPrev = null;
    if (N.code) return V ? render() : roomLobby();
    showStart();
  }
  function openRoom(code, opts) {
    if (N.code) leaveRoom();
    clearTimeout(P.timer);
    V = card = null;
    N.opts = opts || null;
    root.hidden = false;
    document.body.classList.add("bg-open");
    winEl.hidden = true;
    const c = el("div", "bg-start");
    c.append(el("p", "bg-p", code ? "Joining the room…" : "Making the room…"), el("p", "bg-err"));
    setStage(c);
    const name = myName() || "Player";
    connect(() => send(code ? { t: "join", code, game: "bingo", name } : { t: "create", kind: "party", game: "bingo", name }));
  }
  function close() {
    clearTimeout(P.timer);
    clearInterval(tick);
    if (N.code) leaveRoom();
    if (window.speechSynthesis) speechSynthesis.cancel();
    V = card = null;
    winEl.hidden = true;
    root.hidden = true;
    document.body.classList.remove("bg-open");
  }
  $("[data-exit]").addEventListener("click", () => close());
  document.addEventListener("keydown", (e) => !root.hidden && e.key === "Escape" && close());
  for (const b of document.querySelectorAll("[data-bingo]"))
    b.addEventListener("click", () => {
      b.closest("dialog")?.close();
      open();
    });
  window.Bingo = { open, openRoom, close };
})();
