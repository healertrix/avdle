// Friends room: every Play with friends room is this one page, before, between and after games.
//   - everyone: the code, Copy link, who's in and who's ready, the games and their options
//   - players: "I'm ready"; the host: changes the games and options right here, and starts when all are ready
// The room lives on the relay (/ws-kbc, game "party"): the list of games, which one is on, the code of that
// game's own room, each run of games (run), everyone's score and ready flag.
// On Start, the host's browser makes each game's room with the options picked here and shares the code;
// everyone else is taken into it behind a "starting" screen, and the game starts once everyone is in.
// When a game ends, everyone comes back here. Several games: last place 1 point per game, one more for each
// place higher; most points wins.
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

  const P = { ws: null, code: null, me: null, host: null, players: [], list: [], notes: [], stage: { i: -1, code: null, run: 0 }, run: 0, creds: null, opened: -1, joined: -1, sent: {}, leaving: false };
  const isHost = () => P.me != null && P.me === P.host;
  const lobbyMode = () => P.stage.i < 0 || P.stage.i >= P.list.length;
  const inGame = () => !lobbyMode();
  const online = () => P.players.filter((p) => p.online);

  // ---------- the friends-having-fun backdrop (also behind the Play with friends screen) ----------
  function funBg() {
    const b = el("div", "fun-bg");
    b.setAttribute("aria-hidden", "true");
    const pal = (k, say) => `<span class="fun-pal p${k}"><i class="arm l"></i><i class="arm r"></i><i class="face"><i></i><i></i><b></b></i><em class="say">${say}</em></span>`;
    b.innerHTML = `
      <i class="fun-glow g1"></i><i class="fun-glow g2"></i><i class="fun-glow g3"></i>
      <span class="fun-conf">${"<i></i>".repeat(18)}</span>
      <span class="fun-ball b1">B 7</span><span class="fun-ball b2">N 42</span><span class="fun-ball b3">O 68</span>
      <span class="fun-card c1">?</span><span class="fun-card c2">★</span>
      <span class="fun-row">${pal(1, "6!")}${pal(2, "Bingo!")}${pal(3, "sus…")}${pal(4, "haha")}${pal(5, "₹1 Cr!")}</span>
      <span class="fun-die"><span class="fun-die-in">${"<i></i>".repeat(6)}</span></span>`;
    return b;
  }
  window.FunBg = funBg;
  const lobbyEl = document.getElementById("lobby");
  if (lobbyEl) lobbyEl.prepend(funBg());

  // ---------- the room page, the "starting" screen and the pill ----------
  const ov = el("section", "party-ov");
  ov.hidden = true;
  ov.setAttribute("role", "dialog");
  ov.setAttribute("aria-label", "Friends room");
  const card = el("div", "party-card");
  ov.append(funBg(), card);
  const splash = el("section", "party-splash");
  splash.hidden = true;
  splash.setAttribute("aria-live", "polite");
  const splashCard = el("div", "party-splash-card");
  splash.append(funBg(), splashCard);
  const pill = el("button", "party-pill");
  pill.type = "button";
  pill.hidden = true;
  pill.addEventListener("click", () => show());
  document.body.append(ov, splash, pill);
  // the host's game picker lives in one node, so editing isn't interrupted when the page redraws
  const picker = el("div", "pr-picker");
  const pickGames = el("div", "lobby-games pr-pick-games");
  const pickSets = el("div", "room-settings pr-pick-sets");
  picker.append(pickGames, pickSets);
  let pickerFor = null;

  function show() {
    render();
    ov.hidden = false;
    hideSplash();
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
  const hasScores = () => P.players.some((p) => p.scores && Object.keys(p.scores).length);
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
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return navigator.share({ title: "Join my room", text: `Join my Avdle room: ${P.code}`, url: link }).catch(() => {});
    navigator.clipboard.writeText(link).then(() => done("Copied ✓"), () => done(link));
  }

  function scoreTable() {
    const many = P.list.length > 1;
    const tb = el("div", "party-table");
    const hr = el("div", "pt-row pt-head");
    hr.style.setProperty("--n", many ? P.list.length : 1);
    hr.append(el("span", null, "Player"), ...(many ? P.list.map((g) => el("span", null, iconOf(g))) : [el("span", null, "Score")]), el("span", null, many ? "Total" : "Place"));
    tb.append(hr);
    const rows = totals();
    rows.forEach(({ p, per, total }, k) => {
      const row = el("div", "pt-row" + (p.id === P.me ? " me" : "") + (p.online ? "" : " off"));
      row.style.setProperty("--n", many ? P.list.length : 1);
      row.append(el("span", "pt-game", `${k === 0 && total ? "👑 " : ""}${p.name}`));
      if (many)
        per.forEach((v, j) => {
          const s = p.scores && p.scores[j];
          const c = el("span", "pt-pts", s ? String(v) : j <= P.stage.i ? "…" : "");
          if (s) c.title = s.l;
          row.append(c);
        });
      else row.append(el("span", "pt-pts", p.scores && p.scores[0] ? p.scores[0].l : "…"));
      row.append(el("b", "pt-best", many ? String(total) : p.scores && p.scores[0] ? `#${rows.findIndex((x) => x.total === total) + 1}` : "–"));
      tb.append(row);
    });
    return tb;
  }

  function render() {
    card.replaceChildren();
    const many = P.list.length > 1;
    const i = P.stage.i;

    // the room
    const head = el("div", "pr-head");
    const code = el("div", "pr-code");
    code.append(el("small", null, "Room code"), el("b", null, P.code || "…"));
    const acts = el("div", "pr-head-acts");
    const copy = btn("Copy link", "", () => copyLink(copy));
    acts.append(copy);
    if (inGame()) {
      const x = btn("Back to the game", "", hide);
      acts.append(x);
    }
    acts.append(btn("Leave", "ghost", leaveNight));
    head.append(code, acts);
    card.append(head);

    // in the middle of a run of games: the scoreboard, and the host moves everyone on
    if (inGame()) {
      card.append(el("h3", "party-title", many ? `Game ${i + 1} of ${P.list.length}: ${nameOf(P.list[i])}` : `Playing ${nameOf(P.list[0])}`));
      if (hasScores()) card.append(scoreTable());
      const row = el("div", "party-acts");
      if (isHost()) {
        if (many && i + 1 < P.list.length) row.append(btn(`Next game: ${nameOf(P.list[i + 1])} →`, "primary", () => send({ t: "stage", i: i + 1 })));
        row.append(btn("End the game for everyone", "", () => send({ t: "reset" })));
      } else row.append(el("span", "party-wait", many ? "The host moves everyone to the next game." : "You're back in the room when the game ends."));
      card.append(row);
      return;
    }

    // the room page: last results, players and their ready state, the games
    if (hasScores()) {
      const res = el("section", "pr-sec");
      res.append(el("p", "pr-label", "Last game"), scoreTable());
      card.append(res);
    }
    const grid = el("div", "pr-grid");
    const people = el("section", "pr-sec");
    const ready = P.players.filter((p) => p.online && (p.ready || p.id === P.host)).length;
    people.append(el("p", "pr-label", `Players · ${ready} of ${online().length} ready${P.list[0] === "ludo" ? " · up to 4" : ""}`));
    const ul = el("ul", "pr-people");
    for (const p of P.players) {
      const r = p.ready || p.id === P.host;
      const li = el("li", (p.online ? "" : "off ") + (r ? "ready" : ""));
      const av = el("span", "pr-av", [...String(p.name || "?").trim()][0]?.toUpperCase() || "•");
      av.style.setProperty("--c", hue(p.name));
      li.append(av, el("span", "pr-name", `${p.name}${p.id === P.me ? " (you)" : ""}`));
      li.append(el("em", r ? "ok" : "", !p.online ? "away" : p.id === P.host ? "host" : r ? "ready ✓" : "not ready"));
      ul.append(li);
    }
    if (P.players.length < 2) {
      const li = el("li", "wait");
      li.append(el("span", "pr-av dots", "+"), el("span", null, "Invite friends with the code or Copy link"));
      ul.append(li);
    }
    people.append(ul);

    const games = el("section", "pr-sec pr-games-sec");
    if (isHost()) {
      games.append(el("p", "pr-label", "Game and options · changes show for everyone"));
      if (PG() && PG().picker) {
        if (pickerFor !== P.code) {
          pickerFor = P.code;
          PG().picker(pickGames, pickSets, P.list, (list, notes) => send({ t: "setlist", list, notes }));
        }
        games.append(picker);
      }
    } else {
      games.append(el("p", "pr-label", many ? `${P.list.length} games, one after another` : "The game"));
      const gl = el("ul", "pr-games");
      P.list.forEach((g, k) => {
        const li = el("li");
        li.append(el("i", null, iconOf(g)));
        const t = el("span");
        t.append(el("b", null, nameOf(g)));
        if (P.notes[k]) t.append(el("small", null, P.notes[k]));
        li.append(t);
        gl.append(li);
      });
      games.append(gl, el("p", "party-note", "The host picks the game and its options."));
    }
    grid.append(people, games);
    card.append(grid);

    // the big button
    const foot = el("div", "pr-foot");
    if (isHost()) {
      const waiting = P.players.filter((p) => p.online && p.id !== P.host && !p.ready);
      const need = Math.max(...P.list.map((g) => (PG() && PG().min ? PG().min(g) : 1)));
      const few = online().length < need;
      const label = few ? `Needs ${need} players · invite ${need - online().length} more` : waiting.length ? `Waiting for ${waiting.length} to be ready…` : `Start ${many ? `${P.list.length} games` : nameOf(P.list[0])} ▶`;
      const go = btn(label, "primary big", () => send({ t: "pstart" }));
      go.disabled = few || waiting.length > 0;
      foot.append(go);
      if (!few && waiting.length) foot.append(el("small", "party-note", `Not ready yet: ${waiting.map((p) => p.name).join(", ")}`));
    } else {
      const me = P.players.find((p) => p.id === P.me);
      const r = !!(me && me.ready);
      const b = btn(r ? "Ready ✓  (tap to undo)" : "I'm ready", r ? "big is-ready" : "primary big", () => send({ t: "ready", v: !r }));
      foot.append(b, el("small", "party-note", r ? "The host starts when everyone is ready." : "Tap when you're ready to play."));
    }
    card.append(foot);
  }
  function paintPill() {
    pill.hidden = !P.code || !inGame() || !ov.hidden || !splash.hidden;
    if (pill.hidden) return;
    const i = P.stage.i;
    pill.replaceChildren(el("i", null, "🎉"), el("span", null, `Room ${P.code}${P.list.length > 1 ? ` · game ${i + 1}/${P.list.length}` : ""}`), el("b", null, "Room ▸"));
  }
  new MutationObserver(paintPill).observe(ov, { attributes: true, attributeFilter: ["hidden"] });
  new MutationObserver(paintPill).observe(splash, { attributes: true, attributeFilter: ["hidden"] });

  // ---------- "starting" screen: covers each game's own room screen until the game begins ----------
  let splashTimer = 0;
  function showSplash(g) {
    splashCard.replaceChildren();
    const ico = el("div", "ps-ico", iconOf(g));
    splashCard.append(ico, el("p", "ps-eyebrow", `Room ${P.code}`), el("h2", "ps-title", `Starting ${nameOf(g)}…`));
    const dots = el("div", "ps-people");
    for (const p of online()) {
      const av = el("span", "pr-av", [...String(p.name || "?").trim()][0]?.toUpperCase() || "•");
      av.style.setProperty("--c", hue(p.name));
      av.title = p.name;
      dots.append(av);
    }
    splashCard.append(dots, el("p", "ps-note", "Getting everyone into the game"));
    const skip = btn("Show the game", "ghost", hideSplash);
    skip.hidden = true;
    splashCard.append(skip);
    splash.hidden = false;
    clearTimeout(splashTimer);
    // if a game doesn't say it has begun (or someone is slow to arrive), let people through
    splashTimer = setTimeout(() => (skip.hidden = false), 8000);
  }
  function hideSplash() {
    clearTimeout(splashTimer);
    splash.hidden = true;
  }

  // ---------- moving through the games ----------
  function closeOpened() {
    if (P.opened < 0) return;
    const g = P.list[P.opened];
    P.opened = -1;
    P.joined = -1;
    window.PartyHook = null;
    closing = true;
    try {
      PG() && PG().exit(g);
    } catch (e) {
      console.warn(e);
    }
    closing = false;
  }
  function onStage() {
    const i = P.stage.i;
    // a new run of games: leave the last one
    if ((P.stage.run || 0) !== P.run) {
      closeOpened();
      P.run = P.stage.run || 0;
      P.sent = {};
    }
    if (i < 0) {
      closeOpened();
      hideSplash();
      show();
      return paintPill();
    }
    if (i >= P.list.length) {
      // the run is over: anyone still finishing their game carries on and comes back here after
      if (P.opened < 0 || P.sent[P.opened]) show();
      return paintPill();
    }
    if (P.opened >= 0 && P.opened !== i) closeOpened();
    const g = P.list[i];
    if (P.opened !== i) {
      P.opened = i;
      P.joined = -1;
      window.PartyHook = {
        g,
        onCode(code) {
          if (isHost() && P.stage.i === i && !P.stage.code) send({ t: "stage", i, code });
        },
        onBegin() {
          hideSplash();
        },
        onDone(res) {
          if (P.sent[i]) return;
          P.sent[i] = true;
          send({ t: "score", i, value: Math.round(+res.value || 0), label: String(res.label || "") });
          // the last game: the host ends the run, and everyone comes back to the room
          if (i === P.list.length - 1 && isHost()) setTimeout(() => send({ t: "stage", i: P.list.length }), 400);
          setTimeout(show, 2600);
        },
      };
      hide();
      showSplash(g);
      if (isHost()) {
        P.joined = i;
        PG() && PG().open(g);
      }
    }
    if (!isHost() && P.stage.code && P.joined !== i) {
      P.joined = i;
      PG() && PG().open(g, P.stage.code);
    }
    paintPill();
  }

  // someone closes the game screen themselves: back to the room, not an empty page
  let closing = false;
  const ROOTS = { imposter: "imposter", ludo: "ludo", bingo: "bingo", kbc: "kbc", cricketle: "cricketle", footble: "footble", warpath: "warpath" };
  for (const id of new Set(Object.values(ROOTS))) {
    const node = document.getElementById(id);
    if (!node) continue;
    new MutationObserver(() => {
      if (!node.hidden || closing || !P.code || P.opened < 0 || ROOTS[P.list[P.opened]] !== id) return;
      hideSplash();
      show();
    }).observe(node, { attributes: true, attributeFilter: ["hidden"] });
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
      const first = !P.code;
      Object.assign(P, { code: m.code, me: m.id, host: m.host, players: m.players || [], list: m.list || [], notes: m.notes || [], creds: { code: m.code, token: m.token } });
      history.replaceState(null, "", `${location.pathname}?party=${m.code}`);
      const st = m.stage || { i: -1, code: null, run: 0 };
      // home underneath, so closing anything never leaves an empty page
      if (first && PG() && PG().home) PG().home();
      const lb = document.getElementById("lobby");
      if (lb) lb.hidden = true;
      if (first) P.run = st.run || 0;
      P.stage = st;
      if (lobbyMode()) show();
      else onStage();
      return;
    }
    if (m.t === "players") {
      P.players = m.players || [];
      const hostChanged = P.host !== m.host;
      P.host = m.host;
      if (hostChanged) pickerFor = null;
      if (!ov.hidden) render();
      paintPill();
      return;
    }
    if (m.t === "stage") {
      P.stage = m.stage;
      onStage();
      if (!ov.hidden) render();
      return;
    }
    if (m.t === "plist") {
      Object.assign(P, { list: m.list || [], notes: m.notes || [] });
      if (!ov.hidden) render();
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
  function leaveNight() {
    P.leaving = true;
    send({ t: "leave" });
    const ws = P.ws;
    P.ws = null;
    setTimeout(() => ws && ws.close(), 100);
    closeOpened();
    window.PartyHook = null;
    Object.assign(P, { code: null, me: null, host: null, players: [], list: [], notes: [], stage: { i: -1, code: null, run: 0 }, run: 0, creds: null, opened: -1, joined: -1, sent: {} });
    pickerFor = null;
    if (PG() && PG().pickerDone) PG().pickerDone();
    hide();
    hideSplash();
    paintPill();
    history.replaceState(null, "", location.pathname);
    P.leaving = false;
    if (PG() && PG().home) PG().home();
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
    // is this game being played from a friends room?
    inRoom: (g) => !!(window.PartyHook && (!g || window.PartyHook.g === g)),
    // a game's end screen: back to the room page
    back: () => show(),
    // a game's room has really begun (the first question, card or roll)
    began(g) {
      const h = window.PartyHook;
      if (h && (!g || h.g === g) && h.onBegin) h.onBegin();
    },
    // a game's own lobby calls this: once everyone from the friends room is in, the host's game starts
    // by itself. min: the fewest players that game can start with.
    autoStart(g, n, fn, min = 1) {
      const h = window.PartyHook;
      if (!h || h.g !== g || !isHost() || h.started) return false;
      const need = Math.max(min, online().length);
      if (n < need) return false;
      h.started = true;
      setTimeout(fn, 500);
      return true;
    },
  };
  // invite links: ?party=CODE
  const inv = new URLSearchParams(location.search).get("party");
  if (inv && /^https?:$/.test(location.protocol)) setTimeout(() => window.Party.join(inv.toUpperCase().slice(0, 4)), 300);
})();
