// Crorepati rooms: a small relay, shared by the Node server and the Cloudflare Worker.
//
// Two kinds of room:
//  - "duo": the creator ("lead") runs the game in their browser and is the only one who can lock in,
//    use lifelines or quit. Their screen is relayed to the partner, who can suggest answers. Both chat.
//  - "party": up to 8 players. The host starts a round; the server picks one seed so every player
//    gets the same 17 questions, and each plays their own game. Players who are out can watch anyone
//    still playing; everyone (players and watchers) shares one chat. When the last player finishes,
//    everyone gets the results board.
//  - party rooms also carry Imposter, Ludo and Bingo (the server deals, rolls and draws), and the
//    friends room ("party" game) that every Play with friends room starts as.
"use strict";

const rooms = new Map(); // code -> room
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const MAX_STATE = 24000;
const PARTY_MAX = 100; // "no limit" in practice; a cap only so one room can't swamp the server
const randInt = (n) => {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] % n;
};
const token = () => {
  const a = new Uint8Array(16);
  globalThis.crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
};
const newCode = () => {
  for (;;) {
    let c = "";
    for (let i = 0; i < 4; i++) c += CODE_CHARS[randInt(CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
};
const clean = (s, n) => String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
const num = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : lo);
function send(ws, m) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(m));
}
const seated = (room) => room.seats.filter(Boolean);
// party rooms also run Cricketle and Footble: the same relay, tagged with the game so codes don't cross
// "party" is a game night: a list of games played one after another, each in its own room
const GAMES = { kbc: "Crorepati", cricketle: "Cricketle", footble: "Footble", party: "Friends room", imposter: "Imposter", ludo: "Ludo", bingo: "Bingo" };
// Imposter rooms: the server picks the word and the imposters, and each phone only gets its own card
const WORDS = require("../data/imposter-words.js");
const HINTS = require("../data/imposter-hints.js");
// Ludo and Bingo rooms: the server rolls the die, draws the balls and deals the cards
const LR = require("../js/ludo-rules.js");
const BR = require("../js/bingo-rules.js");
const rand = () => randInt(1e9) / 1e9;
// A friends room plays quiz games (one or several, one after another) or one party game on its own
const NIGHT_GAMES = ["maple", "lifle", "warpath", "kbc", "cricketle", "footble"];
const GROUP_GAMES = ["imposter", "ludo", "bingo"];
const LUDO_MAX = 4;
function cleanList(l) {
  if (!Array.isArray(l)) return [];
  const group = l.find((g) => GROUP_GAMES.includes(g));
  if (group) return [group];
  return [...new Set(l.filter((g) => NIGHT_GAMES.includes(g)))].slice(0, 8);
}
const cleanNotes = (n, len) => (Array.isArray(n) ? n.slice(0, len).map((x) => clean(x, 80)) : []);
const roomFull = (r) => (r.game === "ludo" || (r.game === "party" && r.list && r.list[0] === "ludo") ? seated(r).length >= LUDO_MAX : seated(r).length >= PARTY_MAX);
const gameOf = (g) => (GAMES[g] ? g : "kbc");
// the host's match settings, passed on to everyone (a few short numbers or words)
function cleanOpts(o) {
  const out = {};
  if (!o || typeof o !== "object") return out;
  for (const k of Object.keys(o).slice(0, 8)) {
    const v = o[k];
    if (typeof v === "number" && Number.isFinite(v)) out[clean(k, 20)] = Math.max(-1e6, Math.min(1e6, v));
    else if (typeof v === "string") out[clean(k, 20)] = clean(v, 20);
  }
  return out;
}
const players = (room) =>
  seated(room).map((s) => ({
    id: s.id, name: s.name, role: s.role, online: !!s.ws,
    // party progress: which question, money won so far, and how it ended
    i: s.i || 0, won: s.won || 0, status: s.status || "lobby",
    scores: room.game === "party" ? s.scores || {} : undefined,
    ready: room.game === "party" ? !!s.ready || s.id === room.hostId : undefined,
    voted: room.game === "imposter" && room.imp && !room.imp.revealed ? !!(room.imp.votes && room.imp.votes[s.id]) : undefined,
    inRound: room.game === "imposter" && room.imp ? room.imp.dealt.includes(s.id) : undefined,
  }));
function toAll(room, m) {
  for (const s of seated(room)) if (s.ws) send(s.ws, m);
}
const boardMsg = (room) => ({ t: "players", players: players(room), phase: room.phase || null, host: room.hostId || null });

// ---------- Imposter ----------
function impCard(room, seat) {
  const r = room.imp;
  if (!r || !r.dealt.includes(seat.id)) return { t: "icard", round: r ? r.round : 0, out: true };
  const imp = r.impIds.includes(seat.id);
  // the crew see the word; the imposter sees only a hint word (if hints are on)
  return { t: "icard", round: r.round, talk: r.time ? Math.max(0, r.time * 1000 - (Date.now() - r.at)) : 0, imposter: imp, word: imp ? null : r.word, hint: imp && r.hint ? HINTS[r.word] || WORDS[r.cat].label : null, n: r.impIds.length, revealed: r.revealed ? impReveal(room) : null };
}
function impReveal(room) {
  const r = room.imp;
  const tally = {};
  for (const v of Object.values(r.votes)) tally[v] = (tally[v] || 0) + 1;
  const name = (id) => (seated(room).find((s) => s.id === id) || { name: r.names[id] || "?" }).name;
  return {
    round: r.round, word: r.word, hint: HINTS[r.word] || null,
    imposters: r.impIds.map((id) => ({ id, name: name(id) })),
    votes: Object.entries(tally).map(([id, n]) => ({ id: +id, name: name(+id), n })).sort((a, b) => b.n - a.n),
  };
}
function impMaybeReveal(room) {
  const r = room.imp;
  if (!r || r.revealed) return;
  const voters = seated(room).filter((s) => s.ws && r.dealt.includes(s.id));
  if (voters.length && voters.every((s) => r.votes[s.id] != null)) {
    r.revealed = true;
    toAll(room, { t: "ireveal", ...impReveal(room) });
  }
}

// ---------- party rounds ----------
function finishRound(room) {
  if (room.kind !== "party" || room.phase !== "playing") return;
  const inRound = seated(room).filter((s) => s.inRound);
  if (inRound.some((s) => s.status === "playing")) return;
  room.phase = "results";
  const rows = inRound
    .map((s) => ({ id: s.id, name: s.name, won: s.won || 0, right: s.right || 0, how: s.how || "left", ms: s.ms || 0 }))
    .sort((a, b) => b.won - a.won || b.right - a.right || a.ms - b.ms);
  room.results = { round: room.round, mode: room.mode, rows };
  toAll(room, { t: "results", ...room.results });
  toAll(room, boardMsg(room));
}
function leaveRound(room, seat) {
  if (room.kind === "party" && room.phase === "playing" && seat.inRound && seat.status === "playing") {
    seat.status = "out";
    seat.how = "left";
    seat.ms = Date.now() - room.startedAt;
  }
}


// ---------- Ludo ----------
// The server holds the board and rolls the die. People act from their phones; the computer plays the
// empty colours, anyone who has dropped out, and anyone who goes quiet for 30 seconds.
const LU_IDLE = 30000;
const luOnline = (room, id) => seated(room).some((s) => s.id === id && s.ws);
function luBroadcast(room, ev) {
  toAll(room, { t: "lstate", st: room.lu ? room.lu.st : null, ev });
}
// how long the screens need to show an event before the next one
function luTime(ev) {
  if (!ev) return 600;
  if (ev.kind === "roll") return 850 + (ev.three || ev.none ? 900 : 0);
  if (ev.kind === "move") return 350 + Math.max(1, ev.from < 0 ? 1 : ev.to - ev.from) * 190 + ev.hits.length * 900 + (ev.home ? 500 : 0);
  return 600;
}
function luPlan(room, delay) {
  const L = room.lu;
  if (!L) return;
  clearTimeout(L.timer);
  const st = L.st;
  if (st.over) {
    room.phase = "over";
    return;
  }
  const cur = st.players[st.turn];
  const auto = cur.cpu || !luOnline(room, cur.id);
  let wait;
  if (auto) wait = delay + (st.rolled ? 450 : 650);
  else if (st.rolled && LR.onlyChoice(st) != null) wait = delay + 300;
  else wait = delay + LU_IDLE;
  L.timer = setTimeout(() => luAct(room), wait);
}
function luAct(room) {
  const L = room.lu;
  if (!L || L.st.over) return;
  if (!L.st.rolled) return luRoll(room);
  const only = LR.onlyChoice(L.st);
  luMove(room, only != null ? only : LR.cpuPick(L.st, rand));
}
function luRoll(room) {
  const L = room.lu;
  const ev = LR.roll(L.st, 1 + randInt(6));
  const t = luTime(ev);
  L.busy = Date.now() + t * 0.6;
  luBroadcast(room, ev);
  luPlan(room, t);
}
function luMove(room, k) {
  const L = room.lu;
  const ev = LR.move(L.st, k);
  if (!ev) return;
  const t = luTime(ev);
  L.busy = Date.now() + t * 0.6;
  luBroadcast(room, ev);
  luPlan(room, t);
}

// ---------- Bingo ----------
// classic: the server (or the host, as the Bingo master) draws the balls; players call Bingo to win.
// turns: players take turns to cut a number; the first to five lines wins.
const BG_TURN = 25000; // a person's turn to cut; after that a number is cut for them
function bgPublic(room) {
  const b = room.bg;
  if (!b) return null;
  return {
    mode: b.mode, caller: b.caller, speed: b.speed, called: b.called, master: b.master,
    turn: b.caller === "turns" && !b.over ? b.order[b.turn] : null, turnIn: b.turnEnds ? Math.max(0, b.turnEnds - Date.now()) : 0,
    winners: b.winners, over: b.over, round: b.round,
    players: b.order.map((id) => {
      const s = seated(room).find((x) => x.id === id);
      return { id, name: s ? s.name : b.names[id] || "?", online: !!(s && s.ws), lines: b.mode === "turns" ? BR.lines(b.cards[id], b.called).length : undefined };
    }),
  };
}
function bgMsg(room, seat) {
  const b = room.bg;
  return { t: "bstate", g: bgPublic(room), card: b && b.cards[seat.id] ? b.cards[seat.id] : null };
}
function bgSend(room) {
  for (const s of seated(room)) if (s.ws) send(s.ws, bgMsg(room, s));
}
function bgCall(room, n) {
  const b = room.bg;
  if (!b || b.over || n == null || b.called.includes(n)) return;
  b.called.push(n);
  if (b.mode === "turns") {
    const won = b.order.filter((id) => BR.hasBingo(b.cards[id], b.called, "turns"));
    if (won.length) return bgWin(room, won);
    bgNextTurn(room);
  } else if (b.called.length >= BR.MAX.classic) clearTimeout(b.timer);
  bgSend(room);
}
function bgWin(room, ids) {
  const b = room.bg;
  clearTimeout(b.timer);
  b.over = true;
  b.wonAt = Date.now();
  b.wonCalls = b.called.length;
  for (const id of ids) if (!b.winners.some((w) => w.id === id)) b.winners.push({ id, name: (seated(room).find((s) => s.id === id) || { name: b.names[id] }).name });
  room.phase = "over";
  bgSend(room);
}
function bgAuto(room) {
  const b = room.bg;
  if (!b || b.over || b.caller !== "auto") return;
  bgCall(room, BR.draw(b.called, "classic", rand));
  if (!b.over && b.called.length < BR.MAX.classic) b.timer = setTimeout(() => bgAuto(room), b.speed * 1000);
}
function bgNextTurn(room) {
  const b = room.bg;
  clearTimeout(b.timer);
  // the next player who's still here (or the next one at all, if nobody is)
  for (let i = 1; i <= b.order.length; i++) {
    const k = (b.turn + i) % b.order.length;
    if (luOnline(room, b.order[k]) || i === b.order.length) {
      b.turn = k;
      break;
    }
  }
  const away = !luOnline(room, b.order[b.turn]);
  const wait = away ? 2500 : BG_TURN;
  b.turnEnds = Date.now() + wait;
  b.timer = setTimeout(() => {
    if (room.bg !== b || b.over) return;
    // cut a number for them: one that helps their own card most
    const card = b.cards[b.order[b.turn]];
    const left = card.filter((n) => !b.called.includes(n));
    let best = left[0], bestN = -1;
    for (const n of left) {
      const k = BR.lines(card, [...b.called, n]).length;
      if (k > bestN) (bestN = k), (best = n);
    }
    bgCall(room, best);
  }, wait);
}

function connect(ws) {
  let room = null, seat = null;
  let budget = 40, last = Date.now();
  const fail = (msg) => send(ws, { t: "error", msg });
  const welcome = () => {
    send(ws, {
      t: "joined", code: room.code, kind: room.kind, game: room.game, id: seat.id, role: seat.role, token: seat.token, name: seat.name,
      players: players(room), chat: room.chat, phase: room.phase || null, host: room.hostId || null,
      round: room.kind === "party" && room.phase === "playing" ? { seed: room.seed, mode: room.mode, round: room.round, opts: room.opts || {} } : null,
      results: room.kind === "party" && room.phase === "results" ? room.results : null,
      list: room.list || null, notes: room.notes || null, stage: room.stage || null,
    });
    if (room.kind === "duo" && room.state && seat.role === "partner") send(ws, { t: "state", s: room.state });
    if (room.game === "imposter" && room.imp) send(ws, { ...impCard(room, seat), starter: room.imp.starter });
    if (room.game === "ludo") send(ws, { t: "lstate", st: room.lu ? room.lu.st : null, ev: null });
    if (room.game === "bingo") send(ws, bgMsg(room, seat));
    toAll(room, boardMsg(room));
  };

  function message(raw) {
    const now = Date.now();
    budget = Math.min(40, budget + ((now - last) / 1000) * 6);
    last = now;
    raw = String(raw);
    if (raw.length > MAX_STATE + 200 || --budget < 0) return;
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || typeof m.t !== "string") return;

    if (m.t === "probe") {
      const r = rooms.get(clean(m.code, 4).toUpperCase());
      return send(ws, { t: "probe", code: r ? r.code : null, game: r ? r.game : null });
    }
    if (m.t === "create") {
      if (seat) return fail("You're already in a room.");
      const kind = m.kind === "party" ? "party" : "duo";
      room = { code: newCode(), kind, game: kind === "party" ? gameOf(m.game) : "kbc", seats: kind === "party" ? [] : [null, null], state: null, chat: [], emptySince: 0, nextId: 1, phase: kind === "party" ? "lobby" : null, round: 0 };
      seat = { id: room.nextId++, role: kind === "party" ? "host" : "lead", name: clean(m.name, 20) || "Player 1", token: token(), ws };
      if (kind === "party") {
        room.seats.push(seat);
        room.hostId = seat.id;
      } else room.seats[0] = seat;
      if (room.game === "party") {
        room.list = cleanList(m.list);
        room.notes = cleanNotes(m.notes, room.list.length);
        if (!room.list.length) return fail("Pick at least one game.");
        room.stage = { i: -1, code: null, run: 0 };
      }
      rooms.set(room.code, room);
      return welcome();
    }
    if (m.t === "join" || m.t === "rejoin") {
      if (seat) return fail("You're already in a room.");
      const r = rooms.get(clean(m.code, 4).toUpperCase());
      if (!r) return fail("No room with that code. Check it and try again.");
      if (m.t === "join" && gameOf(m.game) !== r.game) return fail(`That code is for a ${GAMES[r.game]} room. Open ${GAMES[r.game]} to join it.`);
      if (m.t === "rejoin") {
        const s = seated(r).find((x) => x.token === m.token);
        if (!s) return fail("That seat has gone. Join again with the code.");
        if (s.ws && s.ws !== ws) s.ws.close();
        s.ws = ws;
        room = r;
        seat = s;
      } else if (r.kind === "party") {
        if (roomFull(r)) return fail(`This room is full (${r.game === "ludo" || (r.list && r.list[0] === "ludo") ? LUDO_MAX : PARTY_MAX} players).`);
        // joining in the middle of a round: you watch until the next one
        seat = { id: r.nextId++, role: "player", name: clean(m.name, 20) || `Player ${r.nextId - 1}`, token: token(), ws, status: r.phase === "playing" ? "watching" : "lobby" };
        r.seats.push(seat);
        room = r;
      } else {
        const p = r.seats[1];
        if (p && p.ws) return fail("This room already has two players.");
        seat = { id: r.nextId++, role: "partner", name: clean(m.name, 20) || "Player 2", token: token(), ws };
        r.seats[1] = seat;
        room = r;
      }
      room.emptySince = 0;
      return welcome();
    }
    if (!room || !seat) return;
    switch (m.t) {
      // ---- duo ----
      case "state": // the lead's screen, relayed to the partner
        if (room.kind !== "duo" || seat.role !== "lead" || !m.s || typeof m.s !== "object") return;
        if (JSON.stringify(m.s).length > MAX_STATE) return;
        room.state = m.s;
        if (room.seats[1] && room.seats[1].ws) send(room.seats[1].ws, { t: "state", s: m.s });
        return;
      case "suggest": {
        if (room.kind !== "duo" || seat.role !== "partner") return;
        const j = Number.isInteger(m.j) && m.j >= -1 && m.j <= 3 ? m.j : -1;
        if (room.seats[0] && room.seats[0].ws) send(room.seats[0].ws, { t: "suggest", j, by: seat.name });
        return;
      }

      // ---- Imposter ----
      case "istart": {
        if (room.game !== "imposter" || seat.id !== room.hostId) return;
        if (room.imp && !room.imp.revealed) return fail("Finish this round first: vote or reveal.");
        const here = seated(room).filter((s) => s.ws);
        if (here.length < 3) return fail("Imposter needs at least 3 players.");
        const cats = (Array.isArray(m.cats) ? m.cats : []).filter((k) => WORDS[k]);
        const cat = (cats.length ? cats : Object.keys(WORDS))[randInt(cats.length || Object.keys(WORDS).length)];
        room.usedWords = room.usedWords || new Set();
        let pool = WORDS[cat].words.filter((w) => !room.usedWords.has(w));
        if (!pool.length) pool = WORDS[cat].words;
        const word = pool[randInt(pool.length)];
        room.usedWords.add(word);
        // 0 = auto: one imposter, two from 6 players, three from 10
        const auto = here.length >= 10 ? 3 : here.length >= 6 ? 2 : 1;
        // the host's number (1-10), never half the players or more; 0 (older clients) = auto
        const n = Math.max(1, Math.min(m.imposters ? num(m.imposters, 1, 10) : auto, Math.floor((here.length - 1) / 2)));
        const ids = here.map((s) => s.id);
        for (let i = ids.length - 1; i > 0; i--) {
          const j = randInt(i + 1);
          [ids[i], ids[j]] = [ids[j], ids[i]];
        }
        const names = {};
        for (const s of here) names[s.id] = s.name;
        room.imp = { round: (room.imp ? room.imp.round : 0) + 1, cat, word, hint: m.hint !== false, time: num(m.time, 0, 3600), at: Date.now(), impIds: ids.slice(0, n), dealt: here.map((s) => s.id), votes: {}, revealed: false, names, starter: here[randInt(here.length)].name };
        room.phase = "playing";
        for (const s of here) send(s.ws, { ...impCard(room, s), starter: room.imp.starter });
        return toAll(room, boardMsg(room));
      }
      case "ivote": {
        const r = room.imp;
        if (room.game !== "imposter" || !r || r.revealed || !r.dealt.includes(seat.id)) return;
        if (!r.dealt.includes(m.id) || m.id === seat.id) return;
        r.votes[seat.id] = m.id;
        toAll(room, boardMsg(room));
        return impMaybeReveal(room);
      }
      case "ireveal": {
        const r = room.imp;
        if (room.game !== "imposter" || !r || r.revealed || seat.id !== room.hostId) return;
        r.revealed = true;
        return toAll(room, { t: "ireveal", ...impReveal(room) });
      }


      // ---- Ludo ----
      case "lstart": {
        if (room.game !== "ludo" || seat.id !== room.hostId) return;
        if (room.lu && !room.lu.st.over) return fail("A game is already on.");
        const here = seated(room).filter((s) => s.ws).slice(0, LUDO_MAX);
        const cpu = m.cpu !== false;
        if (here.length < 2 && !cpu) return fail("Ludo needs two people, or let the computer play the empty colours.");
        const cols = LR.colourSeats(here.length);
        const seats = [0, 1, 2, 3].map(() => (cpu ? { on: true, cpu: true, name: "Computer" } : { on: false }));
        here.forEach((s, i) => (seats[cols[i]] = { on: true, cpu: false, name: s.name, id: s.id }));
        if (room.lu) clearTimeout(room.lu.timer);
        room.lu = { st: LR.create(seats), timer: null, busy: 0 };
        room.phase = "playing";
        luBroadcast(room, { kind: "start" });
        toAll(room, boardMsg(room));
        return luPlan(room, 900);
      }
      case "lroll":
      case "lmove": {
        const L = room.lu;
        if (room.game !== "ludo" || !L || L.st.over) return;
        const st = L.st;
        if (st.players[st.turn].id !== seat.id || Date.now() < L.busy) return;
        if (m.t === "lroll") return st.rolled ? undefined : luRoll(room);
        if (!st.rolled || !LR.movable(st, st.turn).includes(m.k)) return;
        return luMove(room, m.k);
      }
      case "llobby": {
        if (room.game !== "ludo" || seat.id !== room.hostId) return;
        if (room.lu) clearTimeout(room.lu.timer);
        room.lu = null;
        room.phase = "lobby";
        luBroadcast(room, null);
        return toAll(room, boardMsg(room));
      }

      // ---- Bingo ----
      case "bstart": {
        if (room.game !== "bingo" || seat.id !== room.hostId) return;
        if (room.bg && !room.bg.over) return fail("A game is already on.");
        const mode = m.mode === "turns" ? "turns" : "classic";
        const caller = mode === "turns" ? "turns" : m.caller === "master" ? "master" : "auto";
        const here = seated(room).filter((s) => s.ws);
        // the Bingo master calls the numbers and doesn't play a card
        const players = here.filter((s) => caller !== "master" || s.id !== seat.id);
        if (caller === "turns" && players.length < 2) return fail("Taking turns needs at least two players.");
        if (!players.length) return fail("The Bingo master needs at least one player.");
        const cards = BR.deal(mode, players.length, rand);
        const order = players.map((s) => s.id);
        for (let i = order.length - 1; i > 0; i--) {
          const j = randInt(i + 1);
          [order[i], order[j]] = [order[j], order[i]];
        }
        if (room.bg) clearTimeout(room.bg.timer);
        const names = {};
        for (const s of players) names[s.id] = s.name;
        room.bg = {
          mode, caller, speed: [3, 5, 8].includes(m.speed) ? m.speed : 5, called: [], order, turn: -1, winners: [], over: false,
          master: caller === "master" ? seat.id : null, cards: Object.fromEntries(players.map((s, i) => [s.id, cards[i]])), names, timer: null,
          round: (room.bg ? room.bg.round : 0) + 1,
        };
        room.phase = "playing";
        toAll(room, boardMsg(room));
        if (caller === "turns") bgNextTurn(room);
        else if (caller === "auto") room.bg.timer = setTimeout(() => bgAuto(room), 2500);
        return bgSend(room);
      }
      case "bcall": {
        const b = room.bg;
        if (room.game !== "bingo" || !b || b.over) return;
        if (b.caller === "master" && seat.id === b.master) return bgCall(room, BR.draw(b.called, "classic", rand));
        if (b.caller === "turns" && b.order[b.turn] === seat.id) {
          const n = num(m.n, 1, 25);
          if (b.called.includes(n)) return;
          return bgCall(room, n);
        }
        return;
      }
      case "bclaim": {
        const b = room.bg;
        if (room.game !== "bingo" || !b || b.mode !== "classic" || !b.cards[seat.id]) return;
        // two people with a line on the same ball share the win
        if (b.over && !(b.wonCalls === b.called.length && Date.now() - b.wonAt < 4000)) return;
        if (!BR.hasBingo(b.cards[seat.id], b.called, "classic")) return send(ws, { t: "bnot" });
        return bgWin(room, [seat.id]);
      }
      case "blobby": {
        if (room.game !== "bingo" || seat.id !== room.hostId) return;
        if (room.bg) clearTimeout(room.bg.timer);
        room.bg = null;
        room.phase = "lobby";
        toAll(room, boardMsg(room));
        return bgSend(room);
      }

      // ---- friends room: the host changes the games, or takes everyone back to the room ----
      case "setlist": {
        if (room.game !== "party" || seat.id !== room.hostId) return;
        // the host changes the games between games; a different game means everyone readies up again
        if (room.stage.i >= 0 && room.stage.i < room.list.length) return fail("Finish this game first.");
        const list = cleanList(m.list);
        if (!list.length) return;
        if (list.join() !== room.list.join()) for (const s of seated(room)) s.ready = false;
        room.list = list;
        room.notes = cleanNotes(m.notes, list.length);
        toAll(room, { t: "plist", list: room.list, notes: room.notes, stage: room.stage });
        return toAll(room, boardMsg(room));
      }
      case "ready": {
        if (room.game !== "party") return;
        seat.ready = !!m.v;
        return toAll(room, boardMsg(room));
      }
      case "pstart": {
        // the host starts a new run of the games once everyone here is ready
        if (room.game !== "party" || seat.id !== room.hostId) return;
        const waiting = seated(room).filter((s) => s.ws && s.id !== room.hostId && !s.ready);
        if (waiting.length) return fail(`Waiting for ${waiting.map((s) => s.name).join(", ")} to be ready.`);
        room.stage = { i: 0, code: null, run: (room.stage.run || 0) + 1 };
        for (const s of seated(room)) {
          s.scores = {};
          s.ready = false;
        }
        toAll(room, { t: "stage", stage: room.stage });
        return toAll(room, boardMsg(room));
      }
      case "reset": {
        if (room.game !== "party" || seat.id !== room.hostId) return;
        room.stage = { i: -1, code: null, run: room.stage.run || 0 };
        for (const s of seated(room)) s.ready = false;
        toAll(room, { t: "stage", stage: room.stage });
        return toAll(room, boardMsg(room));
      }

      // ---- game night ----
      case "stage": {
        // the host moves everyone to game i, then shares that game's room code once it's made
        if (room.game !== "party" || seat.id !== room.hostId) return;
        const i = num(m.i, -1, room.list.length);
        // moving on to the next game waits until everyone here says they're ready
        if (i !== room.stage.i && i >= 0 && i < room.list.length && i > room.stage.i && room.stage.i >= 0) {
          const waiting = seated(room).filter((s) => s.ws && s.id !== room.hostId && !s.ready);
          if (waiting.length) return fail(`Waiting for ${waiting.map((s) => s.name).join(", ")} to be ready.`);
        }
        if (i !== room.stage.i) {
          room.stage = { i, code: null, run: room.stage.run || 0 };
          // a new game starting: everyone readies up again for the one after (finishing keeps who's ready)
          if (i >= 0 && i < room.list.length) for (const s of seated(room)) s.ready = false;
          toAll(room, boardMsg(room));
        }
        else if (typeof m.code === "string" && /^[A-Z]{4}$/.test(m.code)) room.stage.code = m.code;
        else return;
        return toAll(room, { t: "stage", stage: room.stage });
      }
      case "score": {
        if (room.game !== "party") return;
        const i = num(m.i, 0, 7);
        seat.scores = seat.scores || {};
        seat.scores[i] = { v: num(m.value, -1e9, 1e9), l: clean(m.label, 30) };
        return toAll(room, boardMsg(room));
      }

      // ---- party ----
      case "start": {
        if (room.kind !== "party" || seat.id !== room.hostId || room.phase === "playing") return;
        const ready = seated(room).filter((s) => s.ws);
        if (ready.length < 2) return fail("You need at least two players to start.");
        room.phase = "playing";
        room.round++;
        room.mode = m.mode === "tough" ? "tough" : "normal";
        room.seed = token();
        room.opts = cleanOpts(m.opts);
        room.startedAt = Date.now();
        room.results = null;
        for (const s of seated(room)) {
          s.inRound = !!s.ws;
          Object.assign(s, { status: s.ws ? "playing" : "watching", i: 0, won: 0, right: 0, how: null, ms: 0, state: null, watch: null });
        }
        toAll(room, { t: "start", seed: room.seed, mode: room.mode, round: room.round, opts: room.opts });
        return toAll(room, boardMsg(room));
      }
      case "pstate": {
        // a player's own screen: kept for anyone who starts watching, and sent to current watchers
        if (room.kind !== "party" || room.phase !== "playing" || !seat.inRound || !m.s || typeof m.s !== "object") return;
        const txt = JSON.stringify(m.s);
        if (txt.length > MAX_STATE) return;
        seat.state = m.s;
        const i = num(m.s.i, 0, 999), won = num(m.s.won, 0, 1e9);
        const moved = i !== seat.i || won !== seat.won;
        if (seat.status === "playing") Object.assign(seat, { i, won });
        for (const s of seated(room)) if (s.ws && s.watch === seat.id) send(s.ws, { t: "pstate", from: seat.id, s: m.s });
        if (moved) toAll(room, boardMsg(room));
        return;
      }
      case "done": {
        if (room.kind !== "party" || room.phase !== "playing" || !seat.inRound || seat.status !== "playing") return;
        const how = ["wrong", "timeup", "quit", "top"].includes(m.how) ? m.how : "wrong";
        Object.assign(seat, { status: how === "top" ? "top" : "out", how, won: num(m.won, 0, 1e9), right: num(m.right, 0, 999), ms: Date.now() - room.startedAt });
        toAll(room, boardMsg(room));
        return finishRound(room);
      }
      case "watch": {
        if (room.kind !== "party") return;
        const target = seated(room).find((s) => s.id === m.id && s !== seat);
        seat.watch = target ? target.id : null;
        if (target && target.state) send(ws, { t: "pstate", from: target.id, s: target.state });
        return;
      }
      case "lobby": // the host takes everyone back to the room screen after the results
        if (room.kind !== "party" || seat.id !== room.hostId || room.phase === "playing") return;
        room.phase = "lobby";
        for (const s of seated(room)) Object.assign(s, { status: "lobby", inRound: false, watch: null });
        toAll(room, { t: "lobby" });
        return toAll(room, boardMsg(room));

      // ---- both ----
      case "chat": {
        const text = clean(m.text, 240);
        if (!text) return;
        // a friends room keeps quiet while Imposter is on (no passing the word)
        if (room.game === "party" && room.stage && room.stage.i >= 0 && room.list[room.stage.i] === "imposter") return fail("Chat is paused during Imposter.");
        const msg = { by: seat.name, id: seat.id, role: seat.role, text, at: Date.now() };
        room.chat.push(msg);
        if (room.chat.length > 80) room.chat.shift();
        return toAll(room, { t: "chat", ...msg });
      }
      case "leave":
        if (room.kind === "party") {
          leaveRound(room, seat);
          room.seats = room.seats.filter((s) => s !== seat);
          if (room.hostId === seat.id) {
            const next = seated(room).find((s) => s.ws) || seated(room)[0];
            room.hostId = next ? next.id : null;
            if (next) next.role = "host";
          }
          toAll(room, boardMsg(room));
          finishRound(room);
          if (room.game === "imposter") impMaybeReveal(room);
          if (room.game === "ludo" && room.lu && !room.lu.st.over) {
            const p = room.lu.st.players.find((x) => x.id === seat.id);
            if (p) {
              p.cpu = true;
              p.name += " (left)";
              luBroadcast(room, null);
              if (room.lu.st.players[room.lu.st.turn] === p) luPlan(room, 300);
            }
          }
          if (room.game === "bingo" && room.bg && !room.bg.over && room.bg.caller === "turns" && room.bg.order[room.bg.turn] === seat.id) bgNextTurn(room), bgSend(room);
        } else {
          room.seats[room.seats.indexOf(seat)] = null;
          toAll(room, boardMsg(room));
          if (seat.role === "lead") toAll(room, { t: "closed" });
        }
        seat = null;
        if (!seated(room).some((s) => s.ws)) room.emptySince = Date.now();
        room = null;
        return;
    }
  }
  function close() {
    if (!room || !seat || seat.ws !== ws) return;
    seat.ws = null;
    toAll(room, boardMsg(room));
    // a dropped player's turn is played for them
    if (room.game === "ludo" && room.lu && !room.lu.st.over && room.lu.st.players[room.lu.st.turn].id === seat.id) luPlan(room, 2500);
    if (room.game === "bingo" && room.bg && !room.bg.over && room.bg.caller === "turns" && room.bg.order[room.bg.turn] === seat.id) {
      const b = room.bg;
      clearTimeout(b.timer);
      b.turn = (b.turn - 1 + b.order.length) % b.order.length;
      bgNextTurn(room);
      bgSend(room);
    }
    if (!seated(room).some((s) => s.ws)) room.emptySince = Date.now();
  }
  return { message, close };
}

function sweep() {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.emptySince && now - room.emptySince > 20 * 60_000) {
      if (room.lu) clearTimeout(room.lu.timer);
      if (room.bg) clearTimeout(room.bg.timer);
      rooms.delete(code);
      continue;
    }
    // a party player who has been disconnected for 3 minutes mid-round counts as having left it,
    // so the round can still finish for everyone else
    if (room.kind === "party" && room.phase === "playing") {
      for (const s of seated(room)) {
        if (s.ws) s.awaySince = 0;
        else if (s.status === "playing") {
          s.awaySince = s.awaySince || now;
          if (now - s.awaySince > 3 * 60_000) leaveRound(room, s);
        }
      }
      finishRound(room);
    }
  }
}

module.exports = { connect, sweep, stats: () => ({ rooms: rooms.size }) };
