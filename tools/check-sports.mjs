// Checks the Cricketle and Footble question banks (shape, duplicates, leftover drafting text) and
// plays every kind of outcome through both dot-matrix scenes with a stand-in canvas, so a broken
// animation fails here instead of in the browser.
// Run: node tools/check-sports.mjs
import fs from "node:fs";
import vm from "node:vm";

const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const problems = [];
const BAD = /\.\.\.|…|\brather,|\bno wait\b|\bno,\s+which\b|placeholder|needs checking|\bTODO\b/i;
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// a canvas context that accepts every call
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => ((t[k] = v), true) });
const dots = { ctx, begin: () => ctx, present: noop, resize: noop };

const games = [];
const sandbox = {
  console,
  Math,
  Promise,
  setTimeout,
  performance: { now: () => 0 },
  SportsQuiz: { create: (cfg) => games.push(cfg), pick: (a) => a[Math.floor(Math.random() * a.length)], shuffle: (a) => a },
};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ["js/qbank.js", "data/cricket.js", "data/football.js", "data/cricket-more.js", "data/football-more.js", "js/cricketle.js", "js/footble.js"]) vm.runInContext(read(f), sandbox, { filename: f });

for (const [name, data, cats] of [
  ["cricket", sandbox.CRICKET_DATA, games[0].cats],
  ["football", sandbox.FOOTBALL_DATA, games[1].cats],
]) {
  const known = new Set(cats.map((c) => c[0]));
  const seen = new Map();
  data.questions.forEach((q, i) => {
    const at = `${name} #${i}`;
    const [cat, diff, text, opts, why] = q;
    if (q.length !== 5 || typeof text !== "string" || !Array.isArray(opts) || opts.length !== 4 || typeof why !== "string") return problems.push(`${at}: wrong shape`);
    if (!known.has(cat)) problems.push(`${at}: unknown category ${cat}`);
    if (![1, 2, 3].includes(diff)) problems.push(`${at}: difficulty must be 1-3`);
    if (new Set(opts.map(norm)).size !== 4) problems.push(`${at}: repeated option in "${text}"`);
    if (opts.some((o) => !String(o).trim())) problems.push(`${at}: empty option`);
    if (why.length < 12) problems.push(`${at}: solution too short: "${text}"`);
    if (BAD.test(text) || BAD.test(why) || opts.some((o) => BAD.test(o))) problems.push(`${at}: drafting text left in: "${text}"`);
    const k = sandbox.QB.hash(text);
    if (seen.has(k)) problems.push(`${at}: duplicate of ${seen.get(k)}: "${text}"`);
    seen.set(k, at);
  });
  const names = new Set();
  for (const [title, shown, diff] of data.photos) {
    if (!title || !shown || ![1, 2, 3].includes(diff)) problems.push(`${name} photo ${title}: wrong shape`);
    if (names.has(shown)) problems.push(`${name} photo ${shown}: listed twice`);
    names.add(shown);
  }
  console.log(`${name}: ${data.questions.length} questions + ${data.photos.length} photo questions`);
}

// play every outcome through each scene
async function run(cfg, outcomes, setupState) {
  const scene = cfg.scene(dots);
  for (const out of outcomes) {
    scene.setup(setupState());
    let done = false;
    scene.play(out).then(() => (done = true));
    for (let i = 0; i < 400 && !done; i++) {
      scene.draw(1 / 60);
      await null;
    }
    if (!done) problems.push(`${cfg.id}: animation never finished for ${JSON.stringify(out).slice(0, 80)}`);
  }
}
const CS = sandbox.CricketScene;
const cricketOuts = [];
for (const r of [0, 1, 2, 3, 4, 6]) for (const shot of CS.SHOTS[r]) cricketOuts.push(r ? { type: "runs", runs: r, shot } : { type: "dot", shot });
for (const o of CS.OUTS) cricketOuts.push({ type: "out", how: o.how });
try {
  await run(games[0], cricketOuts, () => null);
} catch (e) {
  problems.push("cricketle scene crashed: " + e.stack);
}

// footble: drive the rules too, so every scenario meets every result
const fr = games[1].rules;
const footOuts = [];
for (let i = 0; i < 120; i++) footOuts.push(i);
try {
  const scene = games[1].scene(dots);
  for (const i of footOuts) {
    const st = fr.newState(fr.formats[i % fr.formats.length]);
    scene.setup(st);
    const res = { right: i % 3 === 0, timeout: i % 7 === 0, speed: (i % 10) / 10, secs: 3, diff: 2 };
    const out = fr.resolve(st, res);
    let done = false;
    scene.play(out.scene).then(() => (done = true));
    for (let k = 0; k < 400 && !done; k++) {
      scene.draw(1 / 60);
      await null;
    }
    if (!done) problems.push(`footble: animation never finished for ${st.scn} ${JSON.stringify(out.scene).slice(0, 60)}`);
  }
} catch (e) {
  problems.push("footble scene crashed: " + e.stack);
}
// the clock zones and live worth for every difficulty
for (const g of games)
  for (const d of [1, 2, 3]) {
    const z = g.rules.zones(d);
    if (z[0][0] !== 0 || z.some((x, i) => i && x[0] !== z[i - 1][1])) problems.push(`${g.id}: clock zones don't join up for difficulty ${d}`);
    for (const s of [0, 3, 7, 12, 19]) if (!g.rules.worth(s, d).label) problems.push(`${g.id}: no worth label at ${s}s`);
  }
const runsFor = sandbox.CricketScene.runsFor;
if (runsFor(2, 1) !== 6 || runsFor(5, 1) !== 4 || runsFor(9, 1) !== 3 || runsFor(13, 1) !== 2 || runsFor(18, 1) !== 1 || runsFor(5, 3) !== 6) problems.push("cricketle: run windows are off");
// cricket rules: a whole innings resolves to a sensible scorecard
const cr = games[0].rules;
const st = cr.newState(cr.formats[0]);
while (!cr.over(st)) cr.resolve(st, { right: Math.random() < 0.7, timeout: false, speed: Math.random(), secs: 4, diff: 2 });
const sum = cr.summary(st);
if (!/^\d+\/\d+$/.test(sum.big)) problems.push("cricketle summary looks wrong: " + sum.big);

if (problems.length) {
  console.log(problems.join("\n"));
  process.exit(1);
}
console.log("All Cricketle and Footble checks passed.");
