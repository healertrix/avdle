// Ludo rules, shared by the browser (one-device games) and the room server (online games).
// The state is plain data, so the server can send it as JSON:
//   { players: [{ ci, on, cpu, name, id, tok: [4 × progress], place }], turn, dice, sixes, rolled, places, over, note }
// Progress: -1 in the yard, 0..50 round the board, 51..55 up the home column, 56 home.
// Each action returns an event the screen animates: roll() -> { kind: "roll" }, move() -> { kind: "move" }.
(function (root) {
  "use strict";
  const LAST = 56;
  const START = [0, 13, 26, 39];
  const NAMES = ["Red", "Green", "Yellow", "Blue"];
  const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]); // start squares and stars
  const absOf = (ci, p) => (START[ci] + p) % 52;
  const ordinal = (n) => `${n}${["", "st", "nd", "rd"][n] || "th"}`;

  // seats: 4 × { on, cpu, name, id }
  function create(seats) {
    const st = {
      players: [0, 1, 2, 3].map((ci) => {
        const s = seats[ci] || {};
        return { ci, on: !!s.on, cpu: !!s.cpu, name: s.name || NAMES[ci], id: s.id == null ? null : s.id, tok: [-1, -1, -1, -1], place: 0 };
      }),
      turn: 0, dice: 1, sixes: 0, rolled: false, places: 0, over: false, note: "", seq: 0,
    };
    st.turn = Math.max(0, st.players.findIndex((p) => p.on));
    return st;
  }
  function targetOf(st, ci, k, d) {
    const p = st.players[ci].tok[k];
    if (p === LAST) return null;
    if (p < 0) return d === 6 ? 0 : null;
    return p + d <= LAST ? p + d : null;
  }
  const movable = (st, ci, d = st.dice) => [0, 1, 2, 3].filter((k) => targetOf(st, ci, k, d) != null);
  // when a person has nothing to choose (one token, or all the movable ones on the same square)
  function onlyChoice(st) {
    const ms = movable(st, st.turn);
    if (!ms.length) return null;
    return ms.length === 1 || new Set(ms.map((k) => st.players[st.turn].tok[k])).size === 1 ? ms[0] : null;
  }

  function advance(st, again) {
    st.rolled = false;
    if (st.over) return;
    if (!again || st.players[st.turn].place) {
      st.sixes = 0;
      let n = st.turn;
      for (let i = 0; i < 4; i++) {
        n = (n + 1) % 4;
        if (st.players[n].on && !st.players[n].place) break;
      }
      st.turn = n;
    }
  }

  // roll the die for whoever's turn it is (d: 1-6). Three 6s in a row, or no move, ends the turn.
  function roll(st, d) {
    const ci = st.turn;
    const cur = st.players[ci];
    st.dice = d;
    st.rolled = true;
    st.note = "";
    st.sixes = d === 6 ? st.sixes + 1 : 0;
    st.seq++;
    const ev = { kind: "roll", ci, d, three: false, none: false, moves: [] };
    if (st.sixes === 3) {
      ev.three = true;
      st.note = `Three 6s in a row: ${cur.name}'s turn is over.`;
      advance(st, false);
      return ev;
    }
    ev.moves = movable(st, ci);
    if (!ev.moves.length) {
      ev.none = true;
      st.note = `No move for ${cur.name} this time.`;
      advance(st, d === 6);
    }
    return ev;
  }

  // move token k of whoever's turn it is by the die
  function move(st, k) {
    const ci = st.turn;
    const p = st.players[ci];
    const to = targetOf(st, ci, k, st.dice);
    if (!st.rolled || to == null) return null;
    const from = p.tok[k];
    p.tok[k] = to;
    st.seq++;
    const ev = { kind: "move", ci, k, from, to, hits: [], home: false, place: 0, over: false };
    let again = st.dice === 6;
    st.note = "";
    if (to <= 50 && !SAFE.has(absOf(ci, to))) {
      const a = absOf(ci, to);
      for (const o of st.players) {
        if (!o.on || o.ci === ci) continue;
        for (let j = 0; j < 4; j++) {
          const q = o.tok[j];
          if (q >= 0 && q <= 50 && absOf(o.ci, q) === a) {
            ev.hits.push({ ci: o.ci, k: j, from: q });
            o.tok[j] = -1;
            again = true;
            st.note = `${p.name} knocked out ${o.name}'s token!`;
          }
        }
      }
    }
    if (to === LAST) {
      ev.home = true;
      again = true;
      st.note = `${p.name} got a token home!`;
      if (p.tok.every((x) => x === LAST)) {
        p.place = ++st.places;
        ev.place = p.place;
        st.note = p.place === 1 ? `${p.name} wins! 👑` : `${p.name} finishes ${ordinal(p.place)}.`;
        again = false;
        const left = st.players.filter((x) => x.on && !x.place);
        if (left.length <= 1) {
          if (left[0]) left[0].place = ++st.places;
          st.over = true;
          ev.over = true;
        }
      }
    }
    advance(st, again);
    return ev;
  }

  // the computer: get home, knock out, get out of the yard, stay safe
  function danger(st, ci, p) {
    if (p < 0 || p > 50) return false;
    const a = absOf(ci, p);
    if (SAFE.has(a)) return false;
    for (const o of st.players) {
      if (!o.on || o.ci === ci) continue;
      for (const q of o.tok) {
        if (q < 0 || q > 50) continue;
        const gap = (a - absOf(o.ci, q) + 52) % 52;
        if (gap >= 1 && gap <= 6 && q + gap <= 50) return true;
      }
    }
    return false;
  }
  function cpuPick(st, rand = Math.random) {
    const ci = st.turn;
    const ms = movable(st, ci);
    let best = ms[0], bestScore = -Infinity;
    for (const k of ms) {
      const from = st.players[ci].tok[k];
      const to = targetOf(st, ci, k, st.dice);
      let s = to / 10;
      if (to === LAST) s += 100;
      if (from < 0) s += 60;
      if (to > 50 && from <= 50) s += 30;
      if (to <= 50) {
        const a = absOf(ci, to);
        if (SAFE.has(a)) s += 20;
        else for (const o of st.players) if (o.on && o.ci !== ci && o.tok.some((q) => q >= 0 && q <= 50 && absOf(o.ci, q) === a)) s += 80;
      }
      if (danger(st, ci, from) && !danger(st, ci, to)) s += 40;
      if (danger(st, ci, to)) s -= 45;
      s += rand() * 3;
      if (s > bestScore) (bestScore = s), (best = k);
    }
    return best;
  }
  // which colours people get: spread round the board
  function colourSeats(n) {
    return [[0], [0, 2], [0, 1, 2], [0, 1, 2, 3]][Math.max(1, Math.min(4, n)) - 1];
  }

  const api = { LAST, START, SAFE, NAMES, absOf, ordinal, create, targetOf, movable, onlyChoice, roll, move, advance, cpuPick, colourSeats };
  root.LudoRules = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
