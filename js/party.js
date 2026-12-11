// Game night: one room that plays several games one after another (Play with friends, tick more than one).
// The night's room lives on the Crorepati relay (/ws-kbc, game "party"): it keeps the list of games, which
// one is on now and the code of that game's own room, and everyone's score in each game.
// For each game the host's browser makes that game's room (with the settings picked in the lobby) and
// shares the code; everyone else is taken into it. When your match ends, your score is sent to the night.
// Points per game: last place 1, and one more for each place higher, so the winner of a game with 4
// players gets 4. Most points at the end wins the night.
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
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

  const P = { ws: null, code: null, me: null, host: null, players: [], list: [], stage: { i: -1, code: null }, creds: null, opened: -1, joined: -1, sent: {}, leaving: false };
  const isHost = () => P.me != null && P.me === P.host;

  // ---------- the overlay and the pill ----------
  const ov = el("section", "party-ov");
  ov.hidden = true;
  ov.setAttribute("role", "dialog");
  ov.setAttribute("aria-label", "Game night");
  const card = el("div", "party-card");
  ov.append(card);
  const pill = el("button", "party-pill");
  pill.type = "button";
  pill.hidden = true;
  pill.addEventListener("click", () => show());
  document.body.append(ov, pill);
  ov.addEventListener("click", (e) => e.target === ov && P.stage.i >= 0 && hide());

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
    rows.forEach((r, k) => {
      const place = rows.findIndex((x) => x.v === r.v); // first with this score
      out[r.id] = rows.length - place;
      void k;
    });
    return out;
  }
  function totals() {
    const pts = P.list.map((_, i) => pointsFor(i));
    return P.players
      .map((p) => ({ p, per: pts.map((x) => x[p.id] || 0), total: pts.reduce((s, x) => s + (x[p.id] || 0), 0) }))
      .sort((a, b) => b.total - a.total);
  }

  function render() {
    card.replaceChildren();
    const i = P.stage.i;
    const over = i >= P.list.length;
    const head = el("div", "party-head");
    const t = el("div");
    t.append(el("p", "party-eyebrow", `Game night · room ${P.code || "…"}`), el("h3", "party-title", over ? "Final standings" : i < 0 ? "Waiting to start" : `Game ${i + 1} of ${P.list.length}: ${nameOf(P.list[i])}`));
    head.append(t);
    if (i >= 0 && !over) {
      const x = el("button", "party-x", "✕");
      x.type = "button";
      x.title = "Back to the game";
      x.setAttribute("aria-label", "Back to the game");
      x.addEventListener("click", hide);
      head.append(x);
    }
    card.append(head);

    // the games, in order
    const games = el("ol", "party-list");
    P.list.forEach((g, k) => {
      const li = el("li", k < i || over ? "done" : k === i ? "now" : "");
      li.append(el("i", null, iconOf(g)), el("span", null, nameOf(g)));
      games.append(li);
    });
    card.append(games);

    // the scoreboard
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

    // what happens next
    const acts = el("div", "party-acts");
    const leave = el("button", "btn", "Leave");
    leave.type = "button";
    leave.addEventListener("click", leaveNight);
    acts.append(leave);
    if (i < 0) {
      const copy = el("button", "btn", "Copy invite link");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        const link = `${location.origin}${location.pathname}?party=${P.code}`;
        try {
          await navigator.clipboard.writeText(link);
          copy.textContent = "Copied ✓";
        } catch {
          copy.textContent = link;
        }
      });
      acts.append(copy);
    }
    if (isHost()) {
      if (i < 0) acts.append(btn(`Start · ${nameOf(P.list[0])} first`, () => stage(0)));
      else if (!over) acts.append(btn(i + 1 < P.list.length ? `Next game: ${nameOf(P.list[i + 1])} →` : "Finish the night", () => stage(i + 1)));
    } else if (!over) acts.append(el("span", "party-wait", i < 0 ? "The host starts the night." : "The host moves everyone to the next game."));
    card.append(acts);
    if (i < 0) card.append(el("p", "party-note", `Room code ${P.code}. Friends join from Play with friends → Join, or with the link.`));
    else if (!over) card.append(el("p", "party-note", "Each game opens in its own room; the host starts it there. Your score comes back here when your match ends."));
  }
  const btn = (label, fn) => {
    const b = el("button", "btn primary", label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  };
  function paintPill() {
    const i = P.stage.i;
    pill.hidden = !P.code || i < 0 || i >= P.list.length || !ov.hidden;
    if (pill.hidden) return;
    const mine = P.players.find((p) => p.id === P.me);
    const done = mine && mine.scores && mine.scores[i];
    pill.classList.toggle("done", !!done);
    pill.replaceChildren(el("i", null, "🎉"), el("span", null, `Game night ${i + 1}/${P.list.length}`), el("b", null, done ? "Scoreboard ▸" : "Scores"));
  }
  const ovObserver = new MutationObserver(paintPill);
  ovObserver.observe(ov, { attributes: true, attributeFilter: ["hidden"] });

  // ---------- moving through the games ----------
  function stage(i) {
    send({ t: "stage", i });
  }
  function onStage() {
    const i = P.stage.i;
    if (i < 0) return render();
    // leave the game before this one
    if (P.opened >= 0 && P.opened !== i) {
      window.PartyHook = null;
      try {
        PG() && PG().exit(P.list[P.opened]);
      } catch (e) {
        console.warn(e);
      }
      P.opened = -1;
    }
    if (i >= P.list.length) {
      window.PartyHook = null;
      show();
      return;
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
          // pop the scoreboard up so you can see where you stand
          setTimeout(show, 1800);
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
      Object.assign(P, { code: m.code, me: m.id, host: m.host, players: m.players || [], list: m.list || [], creds: { code: m.code, token: m.token } });
      history.replaceState(null, "", `${location.pathname}?party=${m.code}`);
      const fresh = !P.stage || P.stage.i !== (m.stage && m.stage.i);
      P.stage = m.stage || { i: -1, code: null };
      document.getElementById("lobby") && (document.getElementById("lobby").hidden = true);
      if (P.stage.i < 0) show();
      else if (fresh || P.opened !== P.stage.i) onStage();
      return render();
    }
    if (m.t === "players") {
      P.players = m.players || [];
      P.host = m.host;
      if (!ov.hidden) render();
      paintPill();
      return;
    }
    if (m.t === "stage") {
      P.stage = m.stage;
      onStage();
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
  function reset() {
    window.PartyHook = null;
    Object.assign(P, { code: null, me: null, host: null, players: [], list: [], stage: { i: -1, code: null }, creds: null, opened: -1, joined: -1, sent: {} });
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
    if (g && PG()) PG().exit(g);
    reset();
    history.replaceState(null, "", location.pathname);
    P.leaving = false;
  }

  window.Party = {
    create(list) {
      if (P.code) leaveNight();
      connect(() => send({ t: "create", kind: "party", game: "party", name: myName(), list }));
    },
    join(code) {
      if (P.code) leaveNight();
      connect(() => send({ t: "join", code, game: "party", name: myName() }));
    },
    active: () => !!P.code,
  };
  // invite links: ?party=CODE
  const inv = new URLSearchParams(location.search).get("party");
  if (inv && /^https?:$/.test(location.protocol)) setTimeout(() => window.Party.join(inv.toUpperCase().slice(0, 4)), 300);
})();
