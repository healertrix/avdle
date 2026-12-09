// Cricketle: cricket trivia played as an innings on a blocky 3D ground (js/cricket3d.js), seen from
// behind the stumps. Every question is a ball. Answer right and the batter plays a shot; how big
// depends on how fast you answered, in windows shown live on the clock: under 4 seconds is a six,
// under 8 a four, under 11 three, under 15 two, after that a single (harder questions add 1.5 s to every
// window per level). Each result has several shots, grounded or lofted. A wrong answer is a wicket;
// no answer is a dot ball. You choose how many balls and wickets.
(function () {
  "use strict";
  const SQ = window.SportsQuiz;
  if (!SQ || !window.CRICKET_DATA) return;
  const pick = SQ.pick;

  // ---------- shots ----------
  // pose: how the batter swings; dir: where the ball goes (0 = straight back past the bowler,
  // + = off side, - = leg side, 180 = over the keeper); air: 0 along the ground, 1 one bounce, 2 six.
  const SHOTS = {
    0: [
      { name: "Solid forward defence", pose: "defF", dir: -5, dist: 3 },
      { name: "Blocked off the back foot", pose: "defB", dir: 15, dist: 2 },
      { name: "Left alone outside off stump", pose: "leave", dir: null },
      { name: "Played and missed!", pose: "beaten", dir: null },
    ],
    1: [
      { name: "Pushed into the covers for a quick single", pose: "defF", dir: 55, dist: 17 },
      { name: "Nudged off the pads to square leg", pose: "flick", dir: -95, dist: 16 },
      { name: "Dabbed down towards third man", pose: "cut", dir: 140, dist: 18 },
      { name: "Worked to midwicket for one", pose: "flick", dir: -50, dist: 18 },
      { name: "Dropped at his feet, and they scamper through", pose: "defF", dir: 20, dist: 4 },
    ],
    2: [
      { name: "Driven wide of long-off, back for two", pose: "drive", dir: 22, dist: 42 },
      { name: "Flicked through midwicket for two", pose: "flick", dir: -62, dist: 40 },
      { name: "Cut hard past point, two runs", pose: "cut", dir: 92, dist: 40 },
      { name: "Clipped behind square, they turn for the second", pose: "glance", dir: -125, dist: 38 },
    ],
    3: [
      { name: "Cover drive, hauled in just inside the rope", pose: "drive", dir: 58, dist: 60 },
      { name: "Swept, a diving stop at deep square saves one", pose: "sweep", dir: -95, dist: 58 },
      { name: "On-driven into the deep, three runs", pose: "drive", dir: -22, dist: 61 },
    ],
    4: [
      { name: "FOUR! A textbook cover drive", pose: "drive", dir: 60, air: 0 },
      { name: "FOUR! Straight drive, past the bowler", pose: "drive", dir: 2, air: 0 },
      { name: "FOUR! Square cut, rasping", pose: "cut", dir: 92, air: 0 },
      { name: "FOUR! Pulled along the ground", pose: "pull", dir: -82, air: 0 },
      { name: "FOUR! Paddle sweep, fine", pose: "sweep", dir: -140, air: 0 },
      { name: "FOUR! Late cut past the slips", pose: "cut", dir: 138, air: 0 },
      { name: "FOUR! Flicked off the pads, through square", pose: "flick", dir: -92, air: 0 },
      { name: "FOUR! Reverse sweep past point", pose: "reverse", dir: 100, air: 0 },
      { name: "FOUR! Upper cut over the slips, one bounce", pose: "upper", dir: 130, air: 1 },
      { name: "FOUR! Lofted over mid-off, one bounce", pose: "loft", dir: 25, air: 1 },
    ],
    6: [
      { name: "SIX! Lofted straight, back over the bowler's head", pose: "loft", dir: 0, air: 2 },
      { name: "SIX! Slog-swept over deep midwicket", pose: "slog", dir: -60, air: 2 },
      { name: "SIX! Pulled over square leg", pose: "pull", dir: -88, air: 2 },
      { name: "SIX! The helicopter shot, over long-on", pose: "heli", dir: -15, air: 2 },
      { name: "SIX! Inside-out over extra cover", pose: "loft", dir: 50, air: 2 },
      { name: "SIX! Scooped over the keeper's head", pose: "scoop", dir: 178, air: 2 },
      { name: "SIX! Upper cut over third man", pose: "upper", dir: 140, air: 2 },
      { name: "SIX! Switch hit over point", pose: "reverse", dir: 92, air: 2 },
      { name: "SIX! Lofted cover drive into the stands", pose: "drive", dir: 55, air: 2 },
    ],
  };
  const OUTS = [
    { how: "bowled", name: "BOWLED! Through the gate, the stumps are everywhere" },
    { how: "caught", name: "CAUGHT! Skied, and taken in the deep" },
    { how: "lbw", name: "OUT, LBW! Trapped in front" },
    { how: "stumped", name: "STUMPED! Down the track, beaten, and the bails are off" },
    { how: "behind", name: "CAUGHT BEHIND! A thin edge, and the keeper takes it" },
  ];

  // ---------- the rules: an innings ----------
  const overs = (b) => `${Math.floor(b / 6)}.${b % 6}`;
  // Answer inside the first window for a six, then four, three, two; after that one.
  const WINDOWS = [4, 8, 11, 15];
  const VALUES = [6, 4, 3, 2, 1];
  const windows = (diff) => WINDOWS.map((w) => w + (diff - 1) * 1.5);
  function runsFor(secs, diff) {
    const i = windows(diff).findIndex((x) => secs < x);
    return VALUES[i < 0 ? 4 : i];
  }
  const WORD = { 6: "SIX", 4: "FOUR", 3: "3 runs", 2: "2 runs", 1: "1 run" };
  const rules = {
    defaults: { balls: 12, wkts: 3 },
    fields: [
      { key: "balls", label: "Balls", min: 1, max: 300, step: 6, note: (v) => `${v} ball${v > 1 ? "s" : ""} · ${Math.floor(v / 6)}${v % 6 ? "." + (v % 6) : ""} overs`, presets: [[6, "1 over"], [12, "2"], [30, "5"], [60, "10"], [120, "20"]] },
      { key: "wkts", label: "Wickets", min: 1, max: 10, step: 1, note: (v) => (v === 1 ? "One life" : `${v} wickets`), presets: [[1, "1"], [3, "3"], [5, "5"], [10, "10"]] },
    ],
    newState: (o) => ({ maxBalls: +o.balls, maxWkts: +o.wkts, runs: 0, wkts: 0, balls: 0, fours: 0, sixes: 0 }),
    over: (s) => s.balls >= s.maxBalls || s.wkts >= s.maxWkts,
    label: (s) => `Ball ${Math.floor(s.balls / 6)}.${(s.balls % 6) + 1}`,
    meta: (s) => `${overs(s.balls)}/${overs(s.maxBalls)} ov`,
    score: (s) => `${s.runs}/${s.wkts}`,
    difficulty: (s) => 1 + Math.min(2, (s.balls / Math.max(6, s.maxBalls)) * 3),
    worth: (secs, diff) => {
      const r = runsFor(secs, diff);
      return { label: `Right now: ${WORD[r]}`, cls: r === 6 ? "w6" : r === 4 ? "w4" : "" };
    },
    zones: (diff) => {
      const w = [0, ...windows(diff), 20];
      return VALUES.map((v, i) => [w[i], w[i + 1], String(v)]);
    },
    resolve(s, res) {
      s.balls++;
      if (res.timeout) {
        const shot = pick(SHOTS[0]);
        return { kind: "dot", chip: "•", chipText: "dot", text: `Too slow: dot ball. ${shot.name}.`, scene: { type: "dot", shot } };
      }
      if (!res.right) {
        s.wkts++;
        const o = pick(OUTS);
        return { kind: "out", chip: "W", chipText: "out", text: o.name + ".", scene: { type: "out", how: o.how } };
      }
      const runs = runsFor(res.secs, res.diff);
      const shot = pick(SHOTS[runs]);
      s.runs += runs;
      if (runs === 4) s.fours++;
      if (runs === 6) s.sixes++;
      const w = windows(res.diff), i = VALUES.indexOf(runs);
      const better = i > 0 ? ` Under ${w[i - 1]} s would have been ${WORD[VALUES[i - 1]].toLowerCase()}.` : "";
      return {
        kind: runs >= 4 ? "b" + runs : "r",
        chip: String(runs),
        chipText: WORD[runs],
        text: `${shot.name}${runs < 4 ? ` (${WORD[runs]})` : ""}.`,
        reason: `Answered in ${res.secs.toFixed(1)} s on a ${"●".repeat(res.diff)}${"○".repeat(3 - res.diff)} question: ${WORD[runs].toLowerCase()}.${better}`,
        scene: { type: "runs", runs, shot },
      };
    },
    summary(s) {
      const sr = s.balls ? ((s.runs / s.balls) * 100).toFixed(0) : 0;
      const allOut = s.wkts >= s.maxWkts;
      return {
        title: allOut ? (s.maxWkts === 1 ? "Out!" : "All out!") : "Innings over",
        big: `${s.runs}/${s.wkts}`,
        line: `${s.runs} runs off ${s.balls} balls (${overs(s.balls)} overs), strike rate ${sr}, with ${s.fours} fours and ${s.sixes} sixes.`,
        short: `${s.runs}/${s.wkts} (${overs(s.balls)} ov)`,
        value: s.runs * 100 - s.wkts,
      };
    },
  };

  // ---------- players for "Who is this?" ----------
  // data/cricketers.js: the most-viewed cricketers on Wikipedia, with photos from Wikimedia Commons
  const people = (window.CRICKETERS || []).map(([name, img, wiki, team, born, diff, f]) => ({ name, img, wiki, team, diff, f }));
  const have = new Set(people.map((p) => p.name));
  for (const [wiki, name, diff] of window.CRICKET_DATA.photos || []) if (!have.has(name)) people.push({ name, wiki, diff, img: null, team: null, f: 0 });

  SQ.create({
    id: "cricketle",
    title: "CRICKETLE",
    icon: "🏏",
    lede: "Cricket trivia played as an innings. Every question is a ball: answer fast to hit sixes, get it wrong and you're out.",
    goLabel: "Walk out to bat",
    nextLabel: "Next ball →",
    loading: "The bowler is walking back to his mark…",
    leaveText: "Your innings ends here and won't count towards your best.",
    howTitle: "What decides 1, 2, 3, 4 or 6?",
    time: 20,
    cats: [
      ["ipl", "IPL"],
      ["wc", "World Cups & ICC events"],
      ["records", "Records"],
      ["india", "India"],
      ["tests", "Test cricket"],
      ["world", "Around the world"],
      ["women", "Women's cricket"],
      ["terms", "Cricket words & rules"],
      ["photo", "Who is this? (player photos)"],
    ],
    how: [
      "Your speed. A right answer in under 4 seconds is a SIX, under 8 a FOUR, under 11 is 3 runs, under 15 is 2, and after that 1. The clock shows the zones and what you'd score right now.",
      "Harder questions (●●○, ●●●) add 1.5 seconds to every zone per level.",
      "A wrong answer is a wicket: bowled, caught, lbw, stumped or caught behind. No answer in 20 seconds is a dot ball.",
      "Keys 1-4 or A-D answer quickly.",
    ],
    rules,
    people,
    scene3d: window.Cricket3D,
    three: "vendor/three.min.js?v=128",
    data: window.CRICKET_DATA,
  });
  window.CricketScene = { SHOTS, OUTS, runsFor, rules };
})();
