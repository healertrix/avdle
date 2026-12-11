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
  // the teams you can bat as (data/teams.js, squads from Wikipedia): five countries and the ten IPL sides
  const TEAMS = window.CRICKET_TEAMS || [];
  const NATIONS = new Set(["ind", "aus", "eng", "nz", "sa"]);
  const teamOf = (id) => TEAMS.find((t) => t.id === id) || TEAMS[0];
  // how a batter got out, with the other side's names
  function howOut(how, s) {
    const bw = s.curBowler, opp = s.opp;
    const fielders = opp.xi.filter((n) => n !== bw);
    const k = surname(opp.keeper || "Keeper");
    if (how === "bowled") return `b ${surname(bw)}`;
    if (how === "lbw") return `lbw b ${surname(bw)}`;
    if (how === "stumped") return `st ${k} b ${surname(bw)}`;
    if (how === "behind") return `c ${k} b ${surname(bw)}`;
    return `c ${surname(pick(fielders))} b ${surname(bw)}`;
  }
  // your batting XI: eleven famous names, a different line-up every innings
  function lineup() {
    const famous = (window.CRICKETERS || []).filter((p) => p[5] === 1 && !p[6]).map((p) => p[0]);
    const pool = famous.length >= 11 ? famous : ["Batter 1", "Batter 2", "Batter 3", "Batter 4", "Batter 5", "Batter 6", "Batter 7", "Batter 8", "Batter 9", "Batter 10", "Batter 11"];
    const xi = [];
    while (xi.length < 11 && pool.length) xi.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return xi;
  }
  const surname = (n) => {
    const parts = String(n).replace(/\s*\(.*\)/, "").split(" ");
    return parts.length > 1 ? parts.slice(1).join(" ") : parts[0];
  };
  const rr = (runs, balls) => (balls ? ((runs * 6) / balls).toFixed(2) : "0.00");
  const rules = {
    defaults: { team: "ind", balls: 12, wkts: 3 },
    fields: [
      { key: "team", label: "Your team", type: "select", wide: true, options: TEAMS.map((t) => [t.id, t.name, NATIONS.has(t.id) ? "Country" : "IPL"]) },
      { key: "balls", label: "Balls", min: 1, max: 300, step: 1, note: (v) => `${Math.floor(v / 6)}${v % 6 ? "." + (v % 6) : ""} overs`, presets: [[6, "1 over"], [12, "2 ov"], [30, "5 ov"], [60, "10 ov"], [120, "20 ov"]] },
      { key: "wkts", label: "Wickets", min: 1, max: 10, step: 1, note: (v) => (v === 1 ? "One life" : `${v} wickets`), presets: [[1, "1"], [3, "3"], [5, "5"], [10, "10"]] },
    ],
    newState(o) {
      const team = TEAMS.length ? teamOf(o.team) : null;
      // the other side: another country, or another IPL team
      const rivals = TEAMS.filter((t) => t !== team && NATIONS.has(t.id) === NATIONS.has(team && team.id));
      const opp = rivals.length ? pick(rivals) : { short: "OPP", name: "The opposition", xi: ["Bowler"], attack: ["Bowler"], keeper: "Keeper", kit: null };
      const xi = team && team.xi.length >= 11 ? team.xi.slice(0, 11) : lineup();
      const attack = (opp.attack && opp.attack.length ? opp.attack : opp.xi).slice(0, 5);
      return {
        maxBalls: +o.balls, maxWkts: +o.wkts, runs: 0, wkts: 0, balls: 0, fours: 0, sixes: 0,
        team: team || { short: "XI", name: "Your XI" }, opp, kit: team && team.kit, oppKit: opp.kit,
        xi, bat: xi.map((name) => ({ name, r: 0, b: 0, f4: 0, f6: 0, out: null, in: false })), striker: 0, non: 1, next: 2,
        overs: [], fow: [],
        bowlers: attack.map((name) => ({ name, balls: 0, r: 0, w: 0, maidens: 0 })), curBowler: attack[0],
      };
    },
    over: (s) => s.balls >= s.maxBalls || s.wkts >= s.maxWkts,
    label: (s) => `Over ${Math.floor(s.balls / 6) + 1}, ball ${(s.balls % 6) + 1}`,
    meta: (s) => `${overs(s.balls)}/${overs(s.maxBalls)} ov`,
    score: (s) => `${s.runs}/${s.wkts}`,
    // the TV scorebug: score, overs, run rate, the batters, and this over ball by ball
    scorebug(s) {
      const cur = s.overs[Math.floor(Math.max(0, s.balls - 1) / 6)] || [];
      const st = s.bat[s.striker], ns = s.bat[s.non];
      const batters = [];
      if (st && !s.bat[s.striker].out) batters.push([surname(st.name), `${st.r}* (${st.b})`, true]);
      if (ns && !ns.out) batters.push([surname(ns.name), `${ns.r} (${ns.b})`, false]);
      return {
        team: s.team.short,
        score: `${s.runs}-${s.wkts}`,
        overs: overs(s.balls),
        of: ` / ${overs(s.maxBalls)}`,
        rr: `RR ${rr(s.runs, s.balls)}`,
        batters,
        bowler: (() => {
          const b = s.bowlers[Math.floor(Math.max(0, s.balls - (s.balls % 6 === 0 && s.balls ? 1 : 0)) / 6) % s.bowlers.length];
          return b ? [surname(b.name), `${overs(b.balls)}-${b.maidens}-${b.r}-${b.w}`] : null;
        })(),
        label: s.balls && s.balls % 6 === 0 ? `Over ${s.balls / 6}` : "This over",
        balls: cur.map((x) => [x.c, x.k]),
        slots: Math.min(6, s.maxBalls - Math.floor(Math.max(0, s.balls - 1) / 6) * 6),
      };
    },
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
      const ov = Math.floor(s.balls / 6);
      const thisOver = (s.overs[ov] = s.overs[ov] || []);
      const bowler = s.bowlers[ov % s.bowlers.length];
      s.curBowler = bowler.name;
      bowler.balls++;
      const b = s.bat[s.striker];
      b.in = true;
      s.bat[s.non].in = true;
      b.b++;
      s.balls++;
      const endOver = () => {
        if (s.balls % 6 === 0) {
          [s.striker, s.non] = [s.non, s.striker];
          if (thisOver.every((x) => !x.r)) bowler.maidens++;
        }
      };
      if (res.timeout) {
        const shot = pick(SHOTS[0]);
        thisOver.push({ c: "•", k: "dot", r: 0 });
        endOver();
        return { kind: "dot", chip: "•", chipText: "dot", text: `${surname(b.name)}: too slow, dot ball. ${shot.name}.`, scene: { type: "dot", shot } };
      }
      if (!res.right) {
        s.wkts++;
        const o = pick(OUTS);
        b.out = howOut(o.how, s);
        bowler.w++;
        thisOver.push({ c: "W", k: "out", r: 0 });
        s.fow.push(`${s.wkts}-${s.runs} (${surname(b.name)}, ${overs(s.balls)} ov)`);
        if (s.wkts < s.maxWkts && s.next < 11) {
          s.striker = s.next++;
          s.bat[s.striker].in = true;
        }
        endOver();
        return { kind: "out", chip: "W", chipText: "out", text: `${o.name}. ${b.name} ${b.out}, ${b.r} (${b.b}).`, scene: { type: "out", how: o.how } };
      }
      const runs = runsFor(res.secs, res.diff);
      const shot = pick(SHOTS[runs]);
      s.runs += runs;
      b.r += runs;
      bowler.r += runs;
      if (runs === 4) s.fours++, b.f4++;
      if (runs === 6) s.sixes++, b.f6++;
      thisOver.push({ c: String(runs), k: runs >= 4 ? "b" + runs : "r", r: runs });
      if (runs % 2) [s.striker, s.non] = [s.non, s.striker];
      endOver();
      const w = windows(res.diff), i = VALUES.indexOf(runs);
      const better = i > 0 ? ` Under ${w[i - 1]} s would have been ${WORD[VALUES[i - 1]].toLowerCase()}.` : "";
      return {
        kind: runs >= 4 ? "b" + runs : "r",
        chip: String(runs),
        chipText: WORD[runs],
        text: `${surname(b.name)}: ${shot.name}${runs < 4 ? ` (${WORD[runs]})` : ""}.`,
        reason: `Answered in ${res.secs.toFixed(1)} s on a ${"●".repeat(res.diff)}${"○".repeat(3 - res.diff)} question: ${WORD[runs].toLowerCase()}.${better}`,
        scene: { type: "runs", runs, shot },
      };
    },
    // the full scorecard, like a real match: batting, fall of wickets, over by over
    scorecard(s, el) {
      const wrap = el("div", "sc");
      const head = el("div", "sc-head");
      head.append(el("span", "sc-team", s.team.short), el("span", "sc-total", `${s.runs}/${s.wkts}`), el("span", "sc-ov", `(${overs(s.balls)} ov, RR ${rr(s.runs, s.balls)}) v ${s.opp.name}`));
      wrap.append(head);
      const table = el("table", "sc-table");
      const thead = el("tr");
      for (const h of ["Batter", "", "R", "B", "4s", "6s", "SR"]) thead.append(el("th", null, h));
      table.append(thead);
      const dnb = [];
      s.bat.forEach((b, i) => {
        if (!b.in) return dnb.push(b.name);
        const tr = el("tr", b.out ? "" : "notout");
        const notOut = !b.out;
        tr.append(el("td", "sc-name", b.name + (notOut ? "*" : "")), el("td", "sc-how", b.out || "not out"), el("td", "sc-r", String(b.r)), el("td", null, String(b.b)), el("td", null, String(b.f4)), el("td", null, String(b.f6)), el("td", null, b.b ? ((b.r / b.b) * 100).toFixed(1) : "-"));
        table.append(tr);
      });
      const tw = el("div", "sc-scroll");
      tw.append(table);
      wrap.append(tw);
      const tot = el("div", "sc-line");
      tot.append(el("b", null, "Total "), document.createTextNode(`${s.runs}/${s.wkts} (${overs(s.balls)} overs) · ${s.fours} fours, ${s.sixes} sixes`));
      wrap.append(tot);
      if (dnb.length) wrap.append(el("div", "sc-line muted", `Did not bat: ${dnb.join(", ")}`));
      if (s.fow.length) wrap.append(el("div", "sc-line", `Fall of wickets: ${s.fow.join(", ")}`));
      // the other side's bowling
      const bt = el("table", "sc-table");
      const bh = el("tr");
      for (const h of [`${s.opp.short} bowling`, "O", "M", "R", "W", "Econ"]) bh.append(el("th", null, h));
      bt.append(bh);
      for (const bw of s.bowlers) {
        if (!bw.balls) continue;
        const tr = el("tr");
        tr.append(el("td", "sc-name", bw.name), el("td", null, overs(bw.balls)), el("td", null, String(bw.maidens)), el("td", null, String(bw.r)), el("td", "sc-r", String(bw.w)), el("td", null, rr(bw.r, bw.balls)));
        bt.append(tr);
      }
      const bwrap = el("div", "sc-scroll");
      bwrap.append(bt);
      wrap.append(bwrap);
      // over by over
      const ob = el("div", "sc-overs");
      s.overs.forEach((o, i) => {
        const row = el("div", "sc-over");
        row.append(el("span", "sc-over-n", `Ov ${i + 1}`));
        const balls = el("span", "sc-over-balls");
        for (const b of o) balls.append(el("span", "bug-ball " + b.k, b.c));
        row.append(balls, el("span", "sc-over-r", `${o.reduce((t, b) => t + b.r, 0)} runs`));
        ob.append(row);
      });
      wrap.append(ob);
      return wrap;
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
    setWord: "innings",
    roomUnit: "runs",
    setWords: "innings",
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
      ["grounds", "Grounds & stadiums"],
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
    peopleLevels: [["1", "Famous (the most popular)"], ["2", "Well known"], ["3", "Deep cuts"], ["all", "All players, mixed"]],
    scene3d: window.Cricket3D,
    three: "vendor/three.min.js?v=128",
    data: window.CRICKET_DATA,
  });
  window.CricketScene = { SHOTS, OUTS, runsFor, rules };
})();
