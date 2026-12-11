// Footble: football trivia, seen first person in front of goal.
// Every question puts you in a different spot: a penalty, a free kick over a wall, one-on-one with
// the keeper, a volley from a cross, a header from a corner, a long-range shot or a tight angle.
// Answer right and you score, in a way that suits the chance (a Panenka, a curler into the top
// corner, a chip over the keeper...). Answer wrong and the keeper saves, it hits the post, flies over
// or the wall blocks it. Too slow and a defender gets the block in.
(function () {
  "use strict";
  const SQ = window.SportsQuiz;
  if (!SQ || !window.FOOTBALL_DATA) return;
  const pick = SQ.pick;

  // ---------- the chances ----------
  // goal: centre x, goal-line y, width and height (in the 180 x 100 virtual scene); ball: where it starts
  const SCENARIOS = {
    penalty: { name: "Penalty", goal: [90, 60, 98, 31], ball: [90, 90, 4.4], keeper: 1.05,
      goals: [
        ["Top corner from the spot. Unstoppable.", 0.82, 0.82, "power"], ["Low into the bottom corner, keeper the wrong way.", 0.85, 0.1, "power"],
        ["A Panenka! Chipped down the middle as the keeper dives.", 0, 0.62, "chip"], ["Smashed straight down the middle.", 0.05, 0.4, "power"],
        ["Side-footed into the corner, cool as you like.", 0.7, 0.25, "power"],
      ],
      misses: [["saved", "Saved! The keeper guessed right."], ["post", "Off the post!"], ["bar", "Blazed over the bar!"]] },
    freekick: { name: "Free kick", goal: [90, 54, 70, 23], ball: [96, 92, 3.8], keeper: 0.8, wall: 4,
      goals: [
        ["Curled over the wall and into the top corner!", 0.82, 0.85, "curl"], ["A dipping knuckleball the keeper can't hold.", 0.55, 0.75, "dip"],
        ["Rolled under the jumping wall. Cheeky!", -0.25, 0.06, "under"], ["Whipped around the wall into the far corner.", -0.8, 0.5, "curl"],
      ],
      misses: [["wall", "Smashed into the wall."], ["saved", "Tipped over by the keeper!"], ["bar", "Clips the top of the bar and goes over."]] },
    oneonone: { name: "One-on-one", goal: [90, 50, 58, 19], ball: [90, 92, 4], keeper: 1.6, rush: true,
      goals: [
        ["Chipped over the onrushing keeper!", 0.15, 0.7, "chip"], ["Slotted calmly past the keeper.", 0.7, 0.12, "power"],
        ["Dinked round the keeper and walked into an empty net.", -0.2, 0.15, "round"], ["Nutmegged the keeper!", 0, 0.05, "power"],
      ],
      misses: [["saved", "The keeper spreads himself and saves!"], ["wide", "Dragged wide of the post."]] },
    volley: { name: "Volley from a cross", goal: [90, 55, 74, 24], ball: [96, 84, 3.8], keeper: 0.9, cross: "drop",
      goals: [
        ["Volleyed into the roof of the net!", 0.4, 0.92, "power"], ["A half-volley that flies into the bottom corner.", -0.8, 0.15, "power"],
        ["A scissor-kick volley. What a finish!", -0.5, 0.7, "power"],
      ],
      misses: [["over", "Sliced it over the bar."], ["saved", "Straight at the keeper."]] },
    header: { name: "Header from a corner", goal: [90, 57, 82, 27], ball: [100, 66, 3.6], keeper: 0.95, cross: "corner",
      goals: [
        ["A bullet header into the corner!", 0.78, 0.3, "power"], ["A glancing header, inside the far post.", -0.8, 0.45, "power"],
        ["Powered in at the near post!", 0.85, 0.7, "power"],
      ],
      misses: [["over", "Headed over the bar."], ["saved", "Clawed away by the keeper!"]] },
    longrange: { name: "Long-range shot", goal: [90, 47, 44, 14], ball: [86, 92, 3.8], keeper: 0.55, defenders: 3,
      goals: [
        ["A thunderbolt from 30 yards into the top corner!", 0.85, 0.85, "power"], ["A swerving drive that beats the keeper all ends up.", -0.7, 0.55, "dip"],
        ["Spotted the keeper off his line: lobbed from distance!", 0, 0.8, "chip"],
      ],
      misses: [["over", "Ballooned into the crowd."], ["wide", "Curls just wide."], ["saved", "Comfortable save."]] },
    tight: { name: "Tight angle", goal: [70, 52, 48, 19], ball: [138, 92, 4], keeper: 0.9, defenders: 1,
      goals: [
        ["Squeezed in at the near post from an impossible angle!", 0.88, 0.6, "power"], ["Curled across the keeper into the far corner.", -0.85, 0.3, "curl"],
      ],
      misses: [["post", "Smacks the near post!"], ["wide", "Flashes across the face of goal and wide."], ["saved", "Blocked by the keeper's legs."]] },
  };
  const ORDER = ["penalty", "freekick", "oneonone", "volley", "header", "longrange", "tight"];

  // ---------- the scene: an anime pitch (js/football3d.js) ----------
  // Each chance is somewhere different from the last; a penalty shoot-out is all penalties.
  function chooseChance(st) {
    if (st.mode === "pens") return "penalty";
    let k = pick(ORDER);
    while (k === st.scn && Math.random() < 0.85) k = pick(ORDER);
    return k;
  }
  function FootballScene(canvas, api, opts) {
    const s = window.Football3D(canvas, api, opts);
    const setup = s.setup;
    s.setup = (st, q) => {
      if (st && q) st.scn = chooseChance(st);
      setup(st, q);
    };
    return s;
  }

  // ---------- the rules: a run of chances ----------
  // Answer inside the first window for a worldie (3 points), the second for a clinical finish
  // (2 points), after that a scrappy goal (1 point). Harder questions stretch each window by 1.5 s a level.
  const WINDOWS = [5, 11];
  const TIERS = [
    { name: "worldie", word: "a worldie", pts: 3 },
    { name: "clinical", word: "a clinical finish", pts: 2 },
    { name: "scrappy", word: "a scrappy goal", pts: 1 },
  ];
  const windows = (diff) => WINDOWS.map((w) => w + (diff - 1) * 1.5);
  const tierFor = (secs, diff) => {
    const i = windows(diff).findIndex((x) => secs < x);
    return i < 0 ? 2 : i;
  };
  const rules = {
    defaults: { chances: 10, mode: "mixed" },
    fields: [
      { key: "chances", label: "Chances", min: 1, max: 100, step: 1, note: (v) => `${v} chance${v > 1 ? "s" : ""}`, presets: [[5, "5"], [10, "10"], [20, "20"], [50, "50"]] },
      { key: "mode", label: "Match", type: "select", options: [["mixed", "Every kind of chance"], ["pens", "Penalty shoot-out only"], ["sudden", "Sudden death: one miss and it's over"]] },
    ],
    newState: (o) => ({ n: +o.chances, mode: o.mode, lives: o.mode === "sudden" ? 1 : Infinity, f: { key: o.mode }, goals: 0, pts: 0, shots: 0, misses: 0, streak: 0, best: 0, worldies: 0, scn: null }),
    over: (s) => s.shots >= s.n || s.misses >= s.lives,
    label: (s) => `Chance ${s.shots + 1}/${s.n} · ${SCENARIOS[s.scn || "penalty"].name}`,
    meta: (s) => `Chance ${Math.min(s.n, s.shots + (rules.over(s) ? 0 : 1))}/${s.n}`,
    score: (s) => `⚽ ${s.goals} · ${s.pts} pts`,
    scorebug: (s) => ({
      team: "YOU",
      score: `${s.goals}`,
      overs: `${s.pts} pts`,
      rr: `Chance ${Math.min(s.n, s.shots + (rules.over(s) ? 0 : 1))}/${s.n}`,
      label: "Last shots",
      balls: (s.hist || []).slice(-6).map((h) => [h, h === "⚽" ? "goal" : "miss"]),
      slots: 6,
    }),
    difficulty: (s) => 1 + Math.min(2, s.shots / 6),
    worth: (secs, diff) => {
      const t = TIERS[tierFor(secs, diff)];
      return { label: `Right now: ${t.name} (${t.pts})`, cls: t.pts === 3 ? "w6" : t.pts === 2 ? "w4" : "" };
    },
    zones: (diff) => {
      const w = [0, ...windows(diff), 20];
      return TIERS.map((t, i) => [w[i], w[i + 1], `${t.name} ${t.pts}`]);
    },
    resolve(s, res) {
      const sc = SCENARIOS[s.scn || "penalty"];
      s.shots++;
      s.hist = s.hist || [];
      s.hist.push(res.right && !res.timeout ? "⚽" : "✕");
      if (res.timeout) {
        s.misses++;
        s.streak = 0;
        return { kind: "miss", chip: "✕", chipText: "blocked", text: "Too slow! A defender slides in and blocks it.", call: "Blocked", scene: { type: "slow" } };
      }
      if (!res.right) {
        s.misses++;
        s.streak = 0;
        const [how, text] = pick(sc.misses);
        return { kind: "miss", chip: "✕", chipText: how, text, call: how === "saved" ? "Saved!" : how === "post" ? "Off the post!" : how === "wall" ? "Blocked!" : "Missed!", scene: { type: "miss", how } };
      }
      const ti = tierFor(res.secs, res.diff), tier = TIERS[ti];
      s.goals++;
      s.pts += tier.pts;
      s.streak++;
      if (ti === 0) s.worldies++;
      s.best = Math.max(s.best, s.streak);
      // worldies get the spectacular finishes, scrappy goals the tidy ones
      const opts = sc.goals;
      const style = ti === 0 ? opts[Math.floor(Math.random() * Math.min(2, opts.length))] : ti === 1 ? pick(opts) : opts[opts.length - 1];
      const w = windows(res.diff);
      const better = ti > 0 ? ` Under ${w[ti - 1]} s would have been ${TIERS[ti - 1].word} (${TIERS[ti - 1].pts} points).` : "";
      return {
        kind: "goal",
        chip: "⚽",
        chipText: `${tier.name}, ${tier.pts} pts`,
        text: style[0],
        reason: `Answered in ${res.secs.toFixed(1)} s on a ${"●".repeat(res.diff)}${"○".repeat(3 - res.diff)} question: ${tier.word}, ${tier.pts} point${tier.pts > 1 ? "s" : ""}.${better}`,
        call: s.streak >= 3 ? `GOAL! ${s.streak} in a row` : ti === 0 ? "WHAT A GOAL!" : "GOAL!",
        scene: { type: "goal", style, tier: ti },
      };
    },
    summary(s) {
      const pct = s.shots ? Math.round((s.goals / s.shots) * 100) : 0;
      const hat = s.goals >= 3 ? ` That's ${s.goals >= 6 ? "a double hat-trick" : "a hat-trick"} and more.` : "";
      return {
        title: s.lives === 1 ? "Sudden death!" : "Full time",
        big: `${s.goals} goals · ${s.pts} pts`,
        line: `You scored ${s.goals} from ${s.shots} chances (${pct}%), ${s.worldies} of them worldies, with a best run of ${s.best} in a row.${hat}`,
        short: `${s.pts} pts (${s.goals} goals from ${s.shots})`,
        value: s.pts * 100 + s.goals,
        call: `${s.goals} goals`,
      };
    },
  };

  SQ.create({
    id: "footble",
    title: "FOOTBLE",
    icon: "⚽",
    lede: "Football trivia from every corner of the game. Each question puts you in front of goal: a penalty, a free kick, one-on-one, a volley, a header. Answer right to score.",
    goLabel: "Kick off",
    leaveText: "This match ends here and won't count towards your best.",
    // players: the most-read footballers on Wikipedia with Commons photos (data/footballers.js),
    // then the hand-picked list; logos and grounds come from the best-known clubs
    people: [
      ...(window.FOOTBALLERS || []).map(([name, img, wiki, team, diff, f]) => ({ name, img, wiki, team, diff, f })),
      ...(window.FOOTBALL_DATA.photos || []).map(([wiki, name, diff]) => ({ wiki, name, diff, img: null, team: null, f: /Putellas|Marta|Rapinoe|Kerr|Hamm|Hegerberg|Sinclair|Bonmat/.test(name) ? 1 : 0 })),
    ],
    picSets: [
      {
        cat: "logos",
        q: "Which club's logo is this?",
        fit: "contain",
        why: (p) => `That's the badge of ${p.name}.`,
        items: (window.CLUBS || []).filter((c) => c[2]).map(([name, wiki, logo, country, venue, vimg, vwiki, diff]) => ({ name, wiki, img: logo, team: country, diff, f: 0 })),
      },
      {
        cat: "grounds",
        q: "Which club plays its home games here?",
        fit: "wide",
        why: (p) => `That's ${p.venue}, home of ${p.name}.`,
        items: (window.CLUBS || []).filter((c) => c[5] && c[4]).map(([name, wiki, logo, country, venue, vimg, vwiki, diff]) => ({ name, wiki: vwiki || wiki, img: vimg, team: country, diff, venue, f: 0 })),
      },
    ],
    levelLabel: "How famous",
    peopleLevels: [["1", "Famous"], ["2", "Well known"], ["3", "Deep cuts"], ["all", "All, mixed"]],
    nextLabel: "Next chance →",
    setWord: "match",
    roomUnit: "pts",
    setWords: "matches",
    loading: "Setting up the next chance…",
    time: 20,
    cats: [
      ["wc", "World Cup"],
      ["intl", "Euros, Copa & nations"],
      ["ucl", "Champions League"],
      ["leagues", "Leagues"],
      ["records", "Records & awards"],
      ["clubs", "Crests, grounds & derbies"],
      ["career", "Who played where"],
      ["india", "India"],
      ["rules", "Laws & skills"],
      ["photo", "Who is this? (player photos)"],
      ["logos", "Club logos"],
      ["grounds", "Stadiums"],
    ],
    howTitle: "How goals and points work",
    how: [
      "A right answer is a GOAL. Your speed decides how good: under 5 seconds is a worldie (3 points), under 11 a clinical finish (2 points), after that a scrappy goal (1 point). The clock marks the windows and shows what you'd get right now.",
      "Harder questions (●●○, ●●●) add 1.5 seconds to each window for each level.",
      "Every chance is a different spot: penalty, free kick, one-on-one, volley, header, long range or a tight angle, and the finish fits it (a Panenka, a curler over the wall, a chip over the keeper...).",
      "A wrong answer is saved, hits the post, goes over or into the wall. No answer in 20 seconds and a defender blocks it.",
      "Keys 1-4 or A-D answer quickly.",
    ],
    rules,
    scene3d: FootballScene,
    three: "vendor/three.min.js?v=128",
    data: window.FOOTBALL_DATA,
  });
})();
