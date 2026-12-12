// Bingo rules, shared by the browser and the room server.
//
// Two games:
//  - "classic": 75-ball bingo. A card is 5 × 5 under the letters B I N G O: B 1-15, I 16-30, N 31-45 (the middle
//    square is FREE), G 46-60, O 61-75. The caller draws balls at random; mark them on your card. The first player
//    to complete a line (a row, a column or a corner-to-corner diagonal) and call "Bingo!" wins, if every number
//    on that line has really been called.
//  - "turns": the game friends play on paper. Everyone's card holds 1 to 25 in a different order. Players take
//    turns to cut a number; it's cut on every card. Each finished line (row, column or diagonal) crosses off
//    one letter of B-I-N-G-O; the first to five lines has BINGO.
// A card is 25 numbers, row by row; 0 is the free middle square.
(function (root) {
  "use strict";
  const LETTERS = "BINGO";
  const LINES = [];
  for (let r = 0; r < 5; r++) LINES.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
  for (let c = 0; c < 5; c++) LINES.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
  LINES.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  const MAX = { classic: 75, turns: 25 };
  const NEED = { classic: 1, turns: 5 }; // lines to win

  const letterOf = (n) => LETTERS[Math.min(4, Math.floor((n - 1) / 15))];
  const label = (n, mode) => (mode === "turns" ? String(n) : `${letterOf(n)} ${n}`);
  function shuffle(a, rand) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function makeCard(mode, rand = Math.random) {
    if (mode === "turns") return shuffle([...Array(25)].map((_, i) => i + 1), rand);
    const cols = [0, 1, 2, 3, 4].map((c) => shuffle([...Array(15)].map((_, i) => c * 15 + i + 1), rand).slice(0, 5));
    const card = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) card.push(r === 2 && c === 2 ? 0 : cols[c][r]);
    return card;
  }
  // cards for n players, no two the same
  function deal(mode, n, rand = Math.random) {
    const seen = new Set();
    const out = [];
    while (out.length < n) {
      const c = makeCard(mode, rand);
      const key = c.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
    return out;
  }
  // finished lines on a card, given the numbers marked (a Set or an array)
  function lines(card, marked) {
    const m = marked instanceof Set ? marked : new Set(marked);
    return LINES.filter((l) => l.every((i) => card[i] === 0 || m.has(card[i])));
  }
  const hasBingo = (card, marked, mode) => lines(card, marked).length >= NEED[mode === "turns" ? "turns" : "classic"];
  // the next ball, from the ones not called yet
  function draw(called, mode, rand = Math.random) {
    const done = new Set(called);
    const left = [];
    for (let n = 1; n <= MAX[mode === "turns" ? "turns" : "classic"]; n++) if (!done.has(n)) left.push(n);
    return left.length ? left[Math.floor(rand() * left.length)] : null;
  }

  const api = { LETTERS, LINES, MAX, NEED, letterOf, label, makeCard, deal, lines, hasBingo, draw };
  root.BingoRules = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
