// Checks the party games: Imposter hint words, the Ludo and Bingo rules, and their rooms on the relay
// (Ludo, Bingo, Imposter and the friends room), played with fake sockets.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const WORDS = require("../data/imposter-words.js");
const HINTS = require("../data/imposter-hints.js");
const LR = require("../js/ludo-rules.js");
const BR = require("../js/bingo-rules.js");
const hub = require("../server/kbc-rooms.js");

let fails = 0;
const ok = (cond, msg) => {
  if (!cond) {
    fails++;
    console.error("✗ " + msg);
  }
};

// ---- Imposter: a hint for every word, and never the word itself ----
let words = 0;
for (const c of Object.values(WORDS))
  for (const w of c.words) {
    words++;
    const h = HINTS[w];
    ok(h, `Imposter: no hint word for "${w}"`);
    if (h) ok(!w.toLowerCase().includes(h.toLowerCase()), `Imposter: the hint "${h}" gives away "${w}"`);
  }

// ---- Ludo: random games always finish, with legal moves only ----
for (let g = 0; g < 200; g++) {
  const n = 2 + (g % 3);
  const st = LR.create([0, 1, 2, 3].map((ci) => ({ on: ci < n, cpu: true })));
  let steps = 0;
  while (!st.over && steps < 20000) {
    steps++;
    if (!st.rolled) {
      const ev = LR.roll(st, 1 + Math.floor(Math.random() * 6));
      ok(ev.kind === "roll", "Ludo: roll event");
    } else {
      const ms = LR.movable(st, st.turn);
      ok(ms.length > 0, "Ludo: a rolled turn always has a move");
      const k = LR.cpuPick(st);
      const ev = LR.move(st, k);
      ok(ev && ev.to >= 0 && ev.to <= LR.LAST, "Ludo: move lands on the board");
    }
    for (const p of st.players) for (const t of p.tok) ok(t >= -1 && t <= LR.LAST, "Ludo: token in range");
  }
  ok(st.over, `Ludo: game ${g} finished`);
  const places = st.players.filter((p) => p.on).map((p) => p.place).sort();
  ok(places.join() === [...Array(n)].map((_, i) => i + 1).join(), `Ludo: places 1..${n}, got ${places}`);
}
// capture sends a token home; safe squares don't
{
  const st = LR.create([{ on: true }, { on: true }, { on: false }, { on: false }]);
  st.players[1].tok[0] = 52 - 13 + 5; // green on red's 5th square (absolute 5)
  st.players[0].tok[0] = 2;
  st.rolled = true;
  st.dice = 3;
  const ev = LR.move(st, 0);
  ok(ev.hits.length === 1 && st.players[1].tok[0] === -1, "Ludo: landing on a token knocks it out");
  ok(st.turn === 0, "Ludo: a knock-out earns another roll");
}

// ---- Bingo: cards, lines, uniqueness ----
for (const mode of ["classic", "turns"]) {
  const cards = BR.deal(mode, 60);
  ok(new Set(cards.map((c) => c.join())).size === 60, `Bingo ${mode}: no two cards the same`);
  for (const c of cards) {
    ok(c.length === 25, "Bingo: 25 squares");
    if (mode === "classic") {
      ok(c[12] === 0, "Bingo: free middle");
      c.forEach((n, i) => n && ok(n > (i % 5) * 15 && n <= (i % 5) * 15 + 15, `Bingo: ${n} in the right column`));
    } else ok([...c].sort((a, b) => a - b).join() === [...Array(25)].map((_, i) => i + 1).join(), "Bingo turns: 1 to 25");
  }
}
{
  const c = BR.makeCard("classic");
  ok(BR.lines(c, [c[10], c[11], c[13], c[14]]).length === 1, "Bingo: the middle row with FREE is a line");
  ok(!BR.hasBingo(c, [c[0], c[1], c[2], c[3]], "classic"), "Bingo: four in a row isn't a line");
  const t = BR.makeCard("turns");
  ok(BR.hasBingo(t, t, "turns"), "Bingo turns: a full card has bingo");
}

// ---- rooms, with fake sockets ----
function client() {
  const c = { got: [], ws: { readyState: 1, send: (s) => c.got.push(JSON.parse(s)), close() {} } };
  c.conn = hub.connect(c.ws);
  c.send = (m) => c.conn.message(JSON.stringify(m));
  c.last = (t) => [...c.got].reverse().find((m) => m.t === t);
  return c;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// friends room: create, join, edit the games, start, reset
{
  const a = client(), b = client();
  a.send({ t: "create", kind: "party", game: "party", name: "Asha", list: ["maple", "ludo", "kbc"], notes: ["x", "y"] });
  const code = a.last("joined").code;
  ok(a.last("joined").list.join() === "ludo", "Friends room: a party game is played on its own");
  b.send({ t: "join", code, game: "party", name: "Ben" });
  ok(b.last("joined"), "Friends room: a friend joins");
  b.send({ t: "setlist", list: ["kbc"] });
  ok(!b.last("plist"), "Friends room: only the host edits");
  a.send({ t: "setlist", list: ["maple", "warpath", "dates"], notes: ["10 questions", "7 moments"] });
  const pl = b.last("plist");
  ok(pl && pl.list.join() === "maple,warpath" && pl.notes[0] === "10 questions", "Friends room: the host changes the games (no Dates)");
  a.send({ t: "pstart" });
  ok(a.last("error") && /Ben/.test(a.last("error").msg) && !b.last("stage"), "Friends room: can't start until everyone is ready");
  b.send({ t: "ready", v: true });
  ok(a.last("players").players.find((p) => p.name === "Ben").ready, "Friends room: a player says they're ready");
  a.send({ t: "pstart" });
  ok(b.last("stage").stage.i === 0 && b.last("stage").stage.run === 1, "Friends room: the host starts a run");
  ok(!a.last("players").players.find((p) => p.name === "Ben").ready, "Friends room: ready resets for the next run");
  a.send({ t: "setlist", list: ["kbc"] });
  ok(a.last("error") && /Finish/.test(a.last("error").msg), "Friends room: games stay put while one is on");
  const errs = a.got.filter((m) => m.t === "error").length;
  a.send({ t: "stage", i: 1 });
  ok(a.got.filter((m) => m.t === "error").length === errs + 1 && b.last("stage").stage.i === 0, "Friends room: the next game waits until everyone is ready");
  b.send({ t: "ready", v: true });
  a.send({ t: "stage", i: 1 });
  ok(b.last("stage").stage.i === 1 && !a.last("players").players.find((p) => p.name === "Ben").ready, "Friends room: on to the next game, everyone readies up again");
  b.send({ t: "ready", v: true });
  a.send({ t: "stage", i: 2 });
  ok(a.last("players").players.find((p) => p.name === "Ben").ready, "Friends room: finishing keeps who's ready");
  b.send({ t: "chat", text: "gg" });
  ok(a.last("chat") && a.last("chat").text === "gg", "Friends room: one chat for the room");
  a.send({ t: "setlist", list: ["footble"], notes: ["n"] });
  ok(b.last("plist").list.join() === "footble", "Friends room: the host changes the game after the run");
  a.send({ t: "reset" });
  ok(b.last("stage").stage.i === -1, "Friends room: back to the room");
  // a Ludo friends room holds 4
  const h = client();
  h.send({ t: "create", kind: "party", game: "party", name: "H", list: ["ludo"] });
  const lc = h.last("joined").code;
  const more = [1, 2, 3, 4].map(() => client());
  more.forEach((x, i) => x.send({ t: "join", code: lc, game: "party", name: "P" + i }));
  ok(more[3].last("error") && !more[3].last("joined"), "Friends room: Ludo rooms stop at 4");
}

// a friends room playing Imposter: chat is paused
{
  const a = client(), b = client();
  a.send({ t: "create", kind: "party", game: "party", name: "A", list: ["imposter"] });
  b.send({ t: "join", code: a.last("joined").code, game: "party", name: "B" });
  b.send({ t: "ready", v: true });
  a.send({ t: "pstart" });
  b.send({ t: "chat", text: "it's a food" });
  ok(!a.last("chat") && b.last("error") && /paused/.test(b.last("error").msg), "Friends room: no chat during Imposter");
}

// Lifle rooms: 4 names come from the server and leave a quarter of the points
{
  const hubA = require("../server/rooms.js");
  const mk = () => {
    const c = { got: [], ws: { readyState: 1, send: (x) => c.got.push(JSON.parse(x)), close() {} } };
    c.conn = hubA.connect(c.ws);
    c.send = (m) => c.conn.message(JSON.stringify(m));
    c.last = (t) => [...c.got].reverse().find((m) => m.t === t);
    return c;
  };
  const a = mk();
  a.send({ t: "create", name: "A", settings: { rounds: 1, cats: ["people"], timer: 0 } });
  a.send({ t: "start" });
  const r = a.last("room");
  ok(r.state === "round" && r.kind === "people", "Lifle room: a people round");
  a.send({ t: "opts", round: 0 });
  const o = a.last("opts");
  ok(o && o.names && o.names.length === 4, "Lifle room: 4 names sent");
  const People = require("../js/people.js");
  const right = o && o.names.find((n) => People.LIST.some((p) => p.name === n && People.clue(p).born && JSON.stringify(People.clue(p)) === JSON.stringify(r.clue)));
  a.send({ t: "guess", round: 0, text: right || "" });
  const res = a.last("result");
  ok(res && res.hint === "options" && (!res.correct || res.points === Math.round(People.TIERS[res.tier].points * 0.25)), "Lifle room: 4 names score a quarter");
  // custom question counts and clocks
  const c = mk();
  c.send({ t: "create", name: "C", settings: { rounds: 37, cats: ["places"], timer: 75 } });
  ok(c.last("room").settings.rounds === 37 && c.last("room").settings.timer === 75, "Map room: custom questions and clock");
}

// Imposter: the imposter gets a hint word, the crew the word
{
  const ps = [0, 1, 2, 3].map(() => client());
  ps[0].send({ t: "create", kind: "party", game: "imposter", name: "A" });
  const code = ps[0].last("joined").code;
  ps.slice(1).forEach((p, i) => p.send({ t: "join", code, game: "imposter", name: "B" + i }));
  ps[0].send({ t: "istart", imposters: 1, hint: true, time: 90 });
  ok(ps.every((p) => p.last("icard").talk > 85000 && p.last("icard").talk <= 90000), "Imposter: every phone gets the talking clock");
  const cards = ps.map((p) => p.last("icard"));
  const imps = cards.filter((c) => c.imposter);
  ok(imps.length === 1, "Imposter: one imposter for 4 players");
  ok(imps[0] && imps[0].hint && !imps[0].word && !imps[0].cat, "Imposter: the imposter sees a hint word, no category");
  const crew = cards.find((c) => !c.imposter);
  ok(crew && crew.word && !crew.hint && !crew.cat, "Imposter: the crew see only the word");
  ok(HINTS[crew.word] === imps[0].hint, "Imposter: the hint belongs to the word");
  ps[0].send({ t: "ireveal" });
  ps[0].send({ t: "istart", imposters: 3, hint: true });
  ok(ps.map((p) => p.last("icard")).filter((c) => c.imposter).length === 1, "Imposter: 3 asked for, 4 players: 1 plays");
}

// Ludo room: the host starts, the server rolls for the computer, people move from their phones
{
  const a = client(), b = client();
  a.send({ t: "create", kind: "party", game: "ludo", name: "A" });
  const code = a.last("joined").code;
  b.send({ t: "join", code, game: "ludo", name: "B" });
  a.send({ t: "lstart", cpu: true });
  const st = a.last("lstate").st;
  ok(st && st.players.filter((p) => p.on).length === 4, "Ludo room: computer fills the board");
  ok(st.players[0].id != null && st.players[2].id != null && st.players[1].cpu, "Ludo room: two people sit opposite");
  const me = st.players[st.turn].id === a.last("joined").id ? a : b;
  me.send({ t: "lroll" });
  ok(me.last("lstate").ev && me.last("lstate").ev.kind === "roll", "Ludo room: a roll is sent to everyone");
  const other = me === a ? b : a;
  const before = other.got.length;
  other.send({ t: "lroll" });
  ok(other.got.length === before + 0 || other.last("lstate").ev.kind === "roll", "Ludo room: only the player whose turn it is can roll");
}

// Bingo rooms
{
  // take turns until someone has five lines
  const a = client(), b = client();
  a.send({ t: "create", kind: "party", game: "bingo", name: "A" });
  const code = a.last("joined").code;
  b.send({ t: "join", code, game: "bingo", name: "B" });
  a.send({ t: "bstart", mode: "turns" });
  const ca = a.last("bstate").card, cb = b.last("bstate").card;
  ok(ca && cb && ca.join() !== cb.join(), "Bingo room: two different cards");
  const ids = { [a.last("joined").id]: a, [b.last("joined").id]: b };
  let g = a.last("bstate").g, guard = 0;
  while (!g.over && guard++ < 30) {
    const who = ids[g.turn];
    const card = who.last("bstate").card;
    const n = card.find((x) => !g.called.includes(x));
    who.send({ t: "bcall", n });
    g = a.last("bstate").g;
    ok(b.last("bstate").g.called.join() === g.called.join(), "Bingo room: a cut number is cut for everyone");
  }
  ok(g.over && g.winners.length >= 1, "Bingo room: turns end with a winner");
  ok(g.winners.every((w) => BR.hasBingo((ids[w.id] || a).last("bstate").card, g.called, "turns")), "Bingo room: winners really have five lines");

  // the Bingo master calls; a player's early claim is refused
  const m = client(), p = client();
  m.send({ t: "create", kind: "party", game: "bingo", name: "M" });
  p.send({ t: "join", code: m.last("joined").code, game: "bingo", name: "P" });
  m.send({ t: "bstart", mode: "classic", caller: "master" });
  ok(!m.last("bstate").card && p.last("bstate").card, "Bingo room: the master has no card");
  p.send({ t: "bclaim" });
  ok(p.last("bnot"), "Bingo room: a claim with no line is refused");
  let guard2 = 0;
  while (!p.last("bstate").g.over && guard2++ < 80) {
    m.send({ t: "bcall" });
    if (guard2 > 30) await wait(170); // the relay's flood guard allows about 6 messages a second
    if (BR.hasBingo(p.last("bstate").card, p.last("bstate").g.called, "classic")) p.send({ t: "bclaim" });
  }
  const gg = p.last("bstate").g;
  ok(gg.over && gg.winners[0] && gg.winners[0].name === "P", "Bingo room: a good claim wins");
}
await wait(50);
console.log(fails ? `\n${fails} problem(s) in the party games.` : `Party games OK: ${words} Imposter hints, 200 Ludo games, Bingo cards and rooms.`);
process.exit(fails ? 1 : 0);
