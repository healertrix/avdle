// Friends room: every Play with friends room starts here, whatever you picked (one game, several, or one
// party game). The room lives on the relay (/ws-kbc, game "party"): it keeps the list of games, which one is
// on now and the code of that game's own room, and everyone's score in each game.
// One screen for all of it: the code, Copy link, Edit options (the host), who's in, and Start.
// For each game the host's browser makes that game's room (with the options picked) and shares the code;
// everyone else is taken into it, and the game starts by itself once everyone has arrived.
// Several games: points per game are last place 1, one more for each place higher; most points wins.
(() => {
  "use strict";
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const PG = () => window.PartyGames;
  const nameOf = (g) => (PG() ? PG().name(g) : g);
  const iconOf = (g) => (PG() ? PG().icon(g) : "");
  const myName = () => (window.Profile && window.Profile.name()) || "Player";
  const HUES = ["#e8765f", "#5b8def", "#3fae6a", "#9b74e8", "#e0a33a", "#e05a8a", "#38a8b8", "#8a9a3a"];
  const hue = (s) => HUES[[...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];

  const P = { ws: null, code: null, me: null, host: null, players: [], list: [], notes: [], stage: { i: -1, code: null }, creds: null, opened: -1, joined: -1, sent: {}, leaving: false };
  const isHost = () => P.me != null && P.me === P.host;

  // ---------- the friends-having-fun backdrop (also behind the Play with friends screen) ----------
  function funBg() {
    const b = el("div", "fun-bg");
    b.setAttribute("aria-hidden", "true");
    b.innerHTML = `
      <i class="fun-glow g1"></i><i class="fun-glow g2"></i><i class="fun-glow g3"></i>
      <span class="fun-conf">${"<i></i>".repeat(18)}</span>
      <span class="fun-ball b1">B 7</span><span class="fun-ball b2">N 42</span><span class="fun-ball b3">O 68</span>
      <span class="fun-card c1">?</span><span class="fun-card c2">★</span>
      <span class="fun-row">
        <span class="fun-pal p1"><i class="arm l"></i><i class="arm r"></i><i class="face"><i></i><i></i><b></b></i><em class="say">6!</em></span>
        <span class="fun-pal p2"><i class="arm l"></i><i class="arm r"></i><i class="face"><i></i><i></i><b></b></i><em class="say">Bingo!</em></span>
        <span class="fun-pal p3"><i class="arm l"></i><i class="arm r"></i><i class="face"><i></i><i></i><b></b></i><em class="say">sus…</em></span>
        <span class="fun-pal p4"><i class="arm l"></i><i class="arm r"></i><i class="face"><i></i><i></i><b></b></i><em class="say">haha</em></span>
        <span class="fun-pal p5"><i class="arm l"></i><i class="arm r"></i><i class="face"><i></i><i></i><b></b></i><em class="say">₹1 Cr!</em></span>
      </span>
      <span class="fun-die"><span class="fun-die-in">${"<i></i>".repeat(6)}</span></span>`;
    return b;
  }
  window.FunBg = funBg;
  const lobbyEl = document.getElementById("lobby");
  if (lobbyEl) lobbyEl.prepend(funBg());

  // ---------- the overlay and the pill ----------
  const ov = el("section", "party-ov");
  ov.hidden = true;
  ov.setAttribute("role", "dialog");
  ov.setAttribute("aria-label", "Friends room");
  const card = el("div", "party-card");
  ov.append(funBg(), card);
  const pill = el("button", "party-pill");
  pill.type = "button";
  pill.hidden = true;
  pill.addEventListener("click", () => show());
  document.body.append(ov, pill);
  ov.addEventListener("click", (e) => (e.target === ov || e.target.classList.contains("fun-bg")) && inGame() && hide());

  const inGame = () => P.stage.i >= 0 && P.stage.i < P.list.length;
  function show() {
    render();
    ov.hidden = false;
  }
  function hide() {
    ov.hidden = true;
  }

  // points for one game: ties share a place
  function pointsFor(i) {
    const rows = P.players.filter((p) => p.scores && p.scores[i]).map((p) => ({ id: p.id, v: p.scores[i].v }));
    rows.sort((a, b) => b.v - a.v);
    const out = {};
    for (const r of rows) out[r.id] = rows.length - rows.findIndex((x) => x.v === r.v);
    return out;
  }
  function totals() {
    const pts = P.list.map((_, i) => pointsFor(i));
    return P.players
      .map((p) => ({ p, per: pts.map((x) => x[p.id] || 0), total: pts.reduce((s, x) => s + (x[p.id] || 0), 0) }))
      .sort((a, b) => b.total - a.total);
  }
  const btn = (label, cls, fn) => {
    const b = el("button", "btn " + (cls || ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  };
  function copyLink(b) {
    const link = `${location.origin}${location.pathname}?party=${P.code}`;
    const done = (t) => {
      b.textContent = t;
      setTimeout(() => (b.textContent = "Copy link"), 1800);
    };
    if (navigator.share && matchMedia("(pointer: coarse)").matches)
      return navigator.share({ title: "Join my room", text: `Join my room on Avdle: ${P.code}`, url: link }).catch(() => {});
    navigator.clipboard.writeText(link).then(() => done("Copied ✓"), () => done(link));
  }

  function render() {
    card.replaceChildren();
    const i = P.stage.i;
    const over = i >= P.list.length;
    const many = P.list.length > 1;
    const lobby = i < 0;

    // the room: code, copy link, edit options
    const head = el("div", "pr-head");
    const code = el("div", "pr-code");
    code.append(el("small", null, "Room code"), el("b", null, P.code || "…"));
    const acts = el("div", "pr-head-acts");
    const copy = btn("Copy link", "", () => copyLink(copy));
    acts.append(copy);
    if (isHost() && !inGame()) acts.append(btn("Edit options", "", editOptions));
    if (inGame()) {
      const x = btn("✕", "pr-x", hide);
      x.title = "Back to the game";
      x.setAttribute("aria-label", "Back to the game");
      acts.append(x);
    }
    head.append(code, acts);
    card.append(head);

    // what we're playing
    const title = lobby ? (many ? `${P.list.length} games, one after another` : `${nameOf(P.list[0])}`) : over ? (many ? "Final standings" : "That's the game!") : many ? `Game ${i + 1} of ${P.list.length}: ${nameOf(P.list[i])}` : `Playing ${nameOf(P.list[0])}`;
    card.append(el("h3", "party-title", title));
    const games = el("ul", "pr-games");
    P.list.forEach((g, k) => {
      const li = el("li", !lobby && (k < i || over) ? "done" : k === i ? "now" : "");
      li.append(el("i", null, iconOf(g)));
      const t = el("span");
      t.append(el("b", null, nameOf(g)));
      if (P.notes[k]) t.append(el("small", null, P.notes[k]));
      li.append(t);
      games.append(li);
    });
    card.append(games);

    // who's in, or the scoreboard
    if (many && !lobby) {
      const tb = el("div", "party-table");
      const hr = el("div", "pt-row pt-head");
      hr.append(el("span", null, "Player"), ...P.list.map((g) => el("span", null, iconOf(g))), el("span", null, "Total"));
      hr.style.setProperty("--n", P.list.length);
      tb.append(hr);
      for (const { p, per, total } of totals()) {
        const row = el("div", "pt-row" + (p.id === P.me ? " me" : "") + (p.online ? "" : " off"));
        row.style.setProperty("--n", P.list.length);
        row.append(el("span", "pt-game", `${p.name}${p.id === P.host ? " · host" : ""}${p.online ? "" : " · away"}`));
        per.forEach((v, k) => {
          const s = p.scores && p.scores[k];
          const c = el("span", "pt-pts", s ? String(v) : k < i || over ? "–" : k === i ? "…" : "");
          if (s) c.title = s.l;
          row.append(c);
        });
        row.append(el("b", "pt-best", String(total)));
        tb.append(row);
      }
      card.append(tb);
    } else {
      const ul = el("ul", "pr-people");
      for (const p of P.players) {
        const li = el("li", p.online ? "" : "off");
        const av = el("span", "pr-av", [...String(p.name || "?").trim()][0]?.toUpperCase() || "•");
        av.style.setProperty("--c", hue(p.name));
        li.append(av, el("span", null, `${p.name}${p.id === P.me ? " (you)" : ""}`));
        if (p.id === P.host) li.append(el("em", null, "host"));
        else if (!p.online) li.append(el("em", null, "away"));
        ul.append(li);
      }
      if (lobby && P.players.length < 2) {
        const li = el("li", "wait");
        li.append(el("span", "pr-av dots", "…"), el("span", null, "Waiting for friends: share the code or the link"));
        ul.append(li);
      }
      card.append(el("p", "pr-label", `Players · ${P.players.length}${P.list[0] === "ludo" ? " of 4" : ""}`), ul);
    }

    // what happens next
    const row = el("div", "party-acts");
    row.append(btn("Leave", "", leaveNight));
    if (isHost()) {
      if (lobby) row.append(btn(many ? `Start · ${nameOf(P.list[0])} first` : `Start ${nameOf(P.list[0])}`, "primary", () => stage(0)));
      else if (!over) {
        if (many) row.append(btn(i + 1 < P.list.length ? `Next game: ${nameOf(P.list[i + 1])} →` : "Finish", "primary", () => stage(i + 1)));
        row.append(btn("Back to the room", "", () => send({ t: "reset" })));
      } else row.append(btn("Play again", "primary", () => send({ t: "reset" })));
    } else row.append(el("span", "party-wait", lobby ? "The host starts the game." : over ? "The host can start another." : "The host moves everyone on."));
    card.append(row);
    if (lobby) card.append(el("p", "party-note", "Friends join with the code (Play with friends → Join) or the link. The game starts for everyone together."));
    else if (inGame() && many) card.append(el("p", "party-note", "Your score comes back here when your match ends."));
  }
  function paintPill() {
    pill.hidden = !P.code || !inGame() || !ov.hidden;
    if (pill.hidden) return;
    const i = P.stage.i;
    const mine = P.players.find((p) => p.id === P.me);
    const done = mine && mine.scores && mine.scores[i];
    pill.classList.toggle("done", !!done);
    pill.replaceChildren(el("i", null, "🎉"), el("span", null, `Room ${P.code}${P.list.length > 1 ? ` · game ${i + 1}/${P.list.length}` : ""}`), el("b", null, done ? "Scores ▸" : "Room ▸"));
  }
  new MutationObserver(paintPill).observe(ov, { attributes: true, attributeFilter: ["hidden"] });

  // ---------- the host edits the games and their options ----------
  function editOptions() {
    if (!PG() || !PG().edit) return;
    hide();
    PG().edit(P.list, (list, notes) => {
      if (list) send({ t: "setlist", list, notes });
      show();
    });
  }

  // ---------- moving through the games ----------
  function stage(i) {
    send({ t: "stage", i });
  }
  function closeOpened() {
    if (P.opened < 0) return;
    window.PartyHook = null;
    try {
      PG() && PG().exit(P.list[P.opened]);
    } catch (e) {
      console.warn(e);
    }
    P.opened = -1;
    P.joined = -1;
  }
  function onStage() {
    const i = P.stage.i;
    if (P.opened >= 0 && P.opened !== i) closeOpened();
    if (i < 0) {
      P.sent = {};
      show();
      return paintPill();
    }
    if (i >= P.list.length) {
      window.PartyHook = null;
      show();
      return paintPill();
    }
    const g = P.list[i];
    if (P.opened !== i) {
      P.opened = i;
      P.joined = -1;
      window.PartyHook = {
        g,
        onCode(code) {
          if (isHost() && P.stage.i === i && !P.stage.code) send({ t: "stage", i, code });
        },
        onDone(res) {
          if (P.sent[i]) return;
          P.sent[i] = true;
          send({ t: "score", i, value: Math.round(+res.value || 0), label: String(res.label || "") });
          // several games: pop the scoreboard up so you can see where you stand
          if (P.list.length > 1) setTimeout(show, 1800);
        },
      };
      hide();
      if (isHost()) {
        P.joined = i;
        PG() && PG().open(g);
      }
    }
    if (!isHost() && P.stage.code && P.joined !== i) {
      P.joined = i;
      hide();
      PG() && PG().open(g, P.stage.code);
    } else if (!isHost() && !P.stage.code) show();
    paintPill();
  }

  // ---------- the connection ----------
  function connect(first) {
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws-kbc`);
    P.ws = ws;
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
      if (P.ws === ws) P.ws = null;
      if (!P.leaving && P.creds) setTimeout(() => !P.ws && P.creds && connect(() => send({ t: "rejoin", code: P.creds.code, token: P.creds.token })), 1500);
    };
  }
  function send(m) {
    if (P.ws && P.ws.readyState === 1) P.ws.send(JSON.stringify(m));
  }
  function onMsg(m) {
    if (m.t === "error") {
      toast(m.msg);
      if (!P.code) P.creds = null;
      return;
    }
    if (m.t === "joined") {
      Object.assign(P, { code: m.code, me: m.id, host: m.host, players: m.players || [], list: m.list || [], notes: m.notes || [], creds: { code: m.code, token: m.token } });
      history.replaceState(null, "", `${location.pathname}?party=${m.code}`);
      const fresh = !P.stage || P.stage.i !== (m.stage && m.stage.i);
      P.stage = m.stage || { i: -1, code: null };
      const lb = document.getElementById("lobby");
      if (lb) lb.hidden = true;
      if (P.stage.i < 0) show();
      else if (fresh || P.opened !== P.stage.i) onStage();
      return render();
    }
    if (m.t === "players") {
      P.players = m.players || [];
      P.host = m.host;
      if (!ov.hidden) render();
      paintPill();
      if (P.onPlayers) P.onPlayers();
      return;
    }
    if (m.t === "stage") {
      P.stage = m.stage;
      onStage();
      if (!ov.hidden) render();
      return;
    }
    if (m.t === "plist") {
      closeOpened();
      Object.assign(P, { list: m.list || [], notes: m.notes || [], stage: m.stage, sent: {} });
      return show();
    }
  }
  function toast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.id);
    toast.id = setTimeout(() => t.classList.remove("show"), 2600);
  }
  function reset() {
    window.PartyHook = null;
    Object.assign(P, { code: null, me: null, host: null, players: [], list: [], notes: [], stage: { i: -1, code: null }, creds: null, opened: -1, joined: -1, sent: {} });
    hide();
    paintPill();
  }
  function leaveNight() {
    const g = P.opened >= 0 ? P.list[P.opened] : null;
    P.leaving = true;
    send({ t: "leave" });
    const ws = P.ws;
    P.ws = null;
    setTimeout(() => ws && ws.close(), 100);
    window.PartyHook = null;
    if (g && PG()) PG().exit(g);
    reset();
    history.replaceState(null, "", location.pathname);
    P.leaving = false;
    if (!g && PG() && PG().home) PG().home();
  }

  window.Party = {
    create(list, notes) {
      if (P.code) leaveNight();
      connect(() => send({ t: "create", kind: "party", game: "party", name: myName(), list, notes }));
    },
    join(code) {
      if (P.code) leaveNight();
      connect(() => send({ t: "join", code, game: "party", name: myName() }));
    },
    active: () => !!P.code,
    // a game's own room calls this from its lobby: once everyone from the friends room is in, the host's
    // game starts by itself. min: the fewest players that game can start with.
    autoStart(g, n, fn, min = 1) {
      const h = window.PartyHook;
      if (!h || h.g !== g || !isHost() || h.started) return false;
      const need = Math.max(min, P.players.filter((p) => p.online).length);
      if (n < need) return false;
      h.started = true;
      setTimeout(fn, 700);
      return true;
    },
    // how many from the friends room a game is waiting for (null outside a friends room)
    expected(g) {
      const h = window.PartyHook;
      return h && h.g === g ? P.players.filter((p) => p.online).length : null;
    },
  };
  // invite links: ?party=CODE
  const inv = new URLSearchParams(location.search).get("party");
  if (inv && /^https?:$/.test(location.protocol)) setTimeout(() => window.Party.join(inv.toUpperCase().slice(0, 4)), 300);
})();
