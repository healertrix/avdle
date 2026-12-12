// Friends room: every Play with friends room is this one page, before, between and after games.
//   - everyone: the code, Copy link, who's in and who's ready, the games and their options
//   - players: "I'm ready"; the host: changes the games and options right here, and starts when all are ready
// The room lives on the relay (/ws-kbc, game "party"): the list of games, which one is on, the code of that
// game's own room, each run of games (run), everyone's score and ready flag.
// On Start, the host's browser makes each game's room with the options picked here and shares the code;
// everyone else is taken into it behind a "starting" screen, and the game starts once everyone is in.
// When a game ends nobody is pulled away from the standings: the tab on the screen edge says "I'm ready"
// and opens the room when you choose. Ready-up happens before every game, including between games.
// The room has one chat for all its games (paused while Imposter is on).
// Several games: last place 1 point per game, one more for each place higher; most points wins.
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

  const P = { ws: null, code: null, me: null, host: null, players: [], list: [], notes: [], stage: { i: -1, code: null, run: 0 }, run: 0, creds: null, opened: -1, joined: -1, sent: {}, leaving: false, chat: [], unread: 0, left: false };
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
  // the dock: a small tab on the screen edge (open the room, unread chat) and, after your game, "I'm ready"
  const dock = el("div", "party-dock");
  dock.hidden = true;
  const tab = el("button", "pd-tab");
  tab.type = "button";
  tab.addEventListener("click", () => show());
  const readyBtn = el("button", "pd-ready");
  readyBtn.type = "button";
  readyBtn.addEventListener("click", () => {
    const me = P.players.find((p) => p.id === P.me);
    send({ t: "ready", v: !(me && me.ready) });
  });
  dock.append(readyBtn, tab);
  document.body.append(ov, splash, dock);
  // the host's game picker lives in one node, so editing isn't interrupted when the page redraws
  const picker = el("div", "pr-picker");
  const pickGames = el("div", "lobby-games pr-pick-games");
  const pickSets = el("div", "room-settings pr-pick-sets");
  picker.append(pickGames, pickSets);
  let pickerFor = null;

  function show() {
    render();
    ov.hidden = false;
    P.unread = 0;
    hideSplash();
    paintPill();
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
    // keep typing in the chat when the page redraws
    const a = document.activeElement;
    chatFocus = !!(a && card.contains(a) && a.closest(".pr-chat-form"));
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
    if (inGame() || P.opened >= 0) acts.append(btn(P.left && inGame() ? "Rejoin the game" : "Back to the game", "", backToGame));
    acts.append(btn("Leave", "ghost", leaveNight));
    head.append(code, acts);
    card.append(head);

    // in the middle of a run of games: the scoreboard, and the host moves everyone on
    if (inGame()) {
      card.append(el("h3", "party-title", many ? `Game ${i + 1} of ${P.list.length}: ${nameOf(P.list[i])}` : `Playing ${nameOf(P.list[0])}`));
      if (hasScores()) card.append(scoreTable());
      const next = many && i + 1 < P.list.length;
      if (next) card.append(peopleList(`Ready for ${nameOf(P.list[i + 1])}`));
      const row = el("div", "party-acts");
      if (isHost()) {
        if (next) {
          const waiting = P.players.filter((p) => p.online && p.id !== P.host && !p.ready);
          const go = btn(waiting.length ? `Waiting for ${waiting.length} to be ready…` : `Next game: ${nameOf(P.list[i + 1])} →`, "primary", () => send({ t: "stage", i: i + 1 }));
          go.disabled = waiting.length > 0;
          row.append(go);
        }
        row.append(btn("End the game for everyone", "", () => send({ t: "reset" })));
      } else if (next) row.append(readyToggle());
      else row.append(el("span", "party-wait", "When the game ends, get ready here for the next one."));
      card.append(row);
      card.append(chatBox());
      return;
    }

    // the room page: last results, players and their ready state, the games
    if (hasScores()) {
      const res = el("section", "pr-sec");
      res.append(el("p", "pr-label", "Last game"), scoreTable());
      card.append(res);
    }
    const grid = el("div", "pr-grid");
    const people = peopleList("Players");
    people.append(chatBox());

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
    } else foot.append(readyToggle(true));
    card.append(foot);
  }
  function peopleList(title) {
    const sec = el("section", "pr-sec");
    const ready = P.players.filter((p) => p.online && (p.ready || p.id === P.host)).length;
    sec.append(el("p", "pr-label", `${title} · ${ready} of ${online().length} ready${P.list[0] === "ludo" ? " · up to 4" : ""}`));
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
    sec.append(ul);
    return sec;
  }
  function readyToggle(big) {
    const me = P.players.find((p) => p.id === P.me);
    const r = !!(me && me.ready);
    const wrap = el("div", "pr-ready");
    wrap.append(btn(r ? "Ready ✓  (tap to undo)" : "I'm ready", (r ? "is-ready" : "primary") + (big ? " big" : ""), () => send({ t: "ready", v: !r })));
    if (big) wrap.append(el("small", "party-note", r ? "The host starts when everyone is ready." : "Tap when you're ready to play."));
    return wrap;
  }

  // ---------- one chat for the whole room (paused while Imposter is on) ----------
  const chatQuiet = () => inGame() && P.list[P.stage.i] === "imposter";
  let chatDraft = "";
  function chatBox() {
    const box = el("section", "pr-chat");
    box.append(el("p", "pr-label", "Room chat"));
    const log = el("ol", "pr-chat-log");
    for (const m of P.chat.slice(-60)) {
      const li = el("li", m.id === P.me ? "me" : "");
      if (m.id !== P.me) li.append(el("b", null, m.by));
      li.append(el("span", null, m.text));
      log.append(li);
    }
    if (!P.chat.length) log.append(el("li", "sys", "Say hi 👋"));
    box.append(log);
    if (chatQuiet()) {
      box.append(el("p", "party-note", "Chat is paused while Imposter is on: no passing the word!"));
    } else {
      const f = el("form", "pr-chat-form");
      f.autocomplete = "off";
      const inp = el("input");
      inp.maxLength = 240;
      inp.placeholder = "Message the room…";
      inp.setAttribute("aria-label", "Chat message");
      inp.value = chatDraft;
      inp.addEventListener("input", () => (chatDraft = inp.value));
      inp.addEventListener("keydown", (e) => e.stopPropagation());
      const go = el("button", "btn primary", "Send");
      go.type = "submit";
      f.append(inp, go);
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        const t = inp.value.trim();
        if (!t) return;
        send({ t: "chat", text: t });
        inp.value = chatDraft = "";
      });
      box.append(f);
      const chips = el("div", "pr-chips");
      for (const t of ["👋 Hi!", "Ready!", "One more?", "GG 🎉", "Wait for me"]) {
        const c = el("button", "pr-chip", t);
        c.type = "button";
        c.addEventListener("click", () => send({ t: "chat", text: t }));
        chips.append(c);
      }
      box.append(chips);
      if (chatFocus) setTimeout(() => inp.isConnected && inp.focus({ preventScroll: true }), 0);
    }
    requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
    return box;
  }
  let chatFocus = false;
  // back to the game screen; if you'd left the game, join it again
  function backToGame() {
    hide();
    if (P.left && inGame() && PG()) {
      P.left = false;
      const g = P.list[P.stage.i];
      if (P.stage.code) PG().open(g, P.stage.code);
    }
  }
  function paintPill() {
    dock.hidden = !P.code || !ov.hidden || !splash.hidden || (!inGame() && P.opened < 0);
    if (dock.hidden) return;
    tab.replaceChildren(el("i", null, "🎉"), el("small", null, P.code));
    tab.title = `Room ${P.code}: open the room`;
    tab.setAttribute("aria-label", `Open room ${P.code}${P.unread ? `, ${P.unread} new messages` : ""}`);
    if (P.unread) tab.append(el("em", null, String(Math.min(99, P.unread))));
    // once your game is over, get ready right from the standings
    const done = P.opened >= 0 && (P.sent[P.opened] || lobbyMode());
    const nextUp = lobbyMode() || P.stage.i + 1 < P.list.length;
    const me = P.players.find((p) => p.id === P.me);
    readyBtn.hidden = isHost() || !done || !nextUp;
    readyBtn.classList.toggle("on", !!(me && me.ready));
    readyBtn.textContent = me && me.ready ? "Ready ✓" : "I'm ready";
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
      // the run is over: nobody is pulled off their standings; the dock has "I'm ready" and the room
      if (P.opened < 0) show();
      return paintPill();
    }
    if (P.opened >= 0 && P.opened !== i) closeOpened();
    const g = P.list[i];
    if (P.opened !== i) {
      P.opened = i;
      P.joined = -1;
      P.left = false;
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
          paintPill();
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
      P.left = true;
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
      Object.assign(P, { code: m.code, me: m.id, host: m.host, players: m.players || [], list: m.list || [], notes: m.notes || [], chat: m.chat || [], creds: { code: m.code, token: m.token } });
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
    if (m.t === "chat") {
      P.chat.push(m);
      if (P.chat.length > 100) P.chat.shift();
      if (!ov.hidden) {
        const log = card.querySelector(".pr-chat-log");
        if (log) {
          log.querySelector(".sys")?.remove();
          const li = el("li", m.id === P.me ? "me" : "");
          if (m.id !== P.me) li.append(el("b", null, m.by));
          li.append(el("span", null, m.text));
          log.append(li);
          log.scrollTop = log.scrollHeight;
        }
      } else if (m.id !== P.me) {
        P.unread++;
        paintPill();
      }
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
    Object.assign(P, { code: null, me: null, host: null, players: [], list: [], notes: [], stage: { i: -1, code: null, run: 0 }, run: 0, creds: null, opened: -1, joined: -1, sent: {}, chat: [], unread: 0, left: false });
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
