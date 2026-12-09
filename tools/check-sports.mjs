// Checks the Cricketle and Footble question banks (shape, duplicates, leftover drafting text), the
// players list, the scoring rules, and plays every kind of outcome through both scenes: the 3D cricket
// ground runs in Node with three.js and no renderer, the football dot-matrix scene with a stand-in canvas.
// Run: node tools/check-sports.mjs
import fs from "node:fs";
import vm from "node:vm";

const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const problems = [];
const BAD = /\.\.\.|…|\brather,|\bno wait\b|\bno,\s+which\b|placeholder|needs checking|\bTODO\b/i;
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// a 2D context that accepts every call
const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "getImageData" ? () => ({ data: new Uint8ClampedArray(4) }) : noop), set: (t, k, v) => ((t[k] = v), true) });
const fakeCanvas = () => ({ width: 1, height: 1, style: {}, getContext: () => ctx2d, getBoundingClientRect: () => ({ width: 800, height: 600 }) });
const dots = { ctx: ctx2d, begin: () => ctx2d, present: noop, resize: noop, insets: noop };

const games = [];
const sandbox = {
  console,
  Math,
  Promise,
  setTimeout,
  performance: { now: () => 0 },
  document: { createElement: () => fakeCanvas(), createTextNode: (t) => ({ t }) },
  SportsQuiz: { create: (cfg) => games.push(cfg), pick: (a) => a[Math.floor(Math.random() * a.length)], shuffle: (a) => a, commons: (f) => f },
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
const html = read("index.html");
const order = ["js/qbank.js", "vendor/three.min.js", ...["data/cricket", "data/teams", "data/football", "js/cricket3d", "js/football3d", "js/cricketle", "js/footble"].flatMap((p) => (html.match(new RegExp(`${p}[^"?]*\\.js`, "g")) || []))];
for (const f of [...new Set(order)]) vm.runInContext(read(f), sandbox, { filename: f });
const [cricket, football] = [games.find((g) => g.id === "cricketle"), games.find((g) => g.id === "footble")];

for (const [name, data, cats] of [
  ["cricket", sandbox.CRICKET_DATA, cricket.cats],
  ["football", sandbox.FOOTBALL_DATA, football.cats],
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
}
// players
const CR = sandbox.CRICKETERS || [];
if (CR.length < 500) problems.push(`only ${CR.length} cricketers with photos (want 500+)`);
for (const p of CR) if (p.length !== 7 || !p[0] || !p[1] || !p[2] || !p[3] || ![1, 2, 3].includes(p[5])) problems.push(`cricketer looks wrong: ${JSON.stringify(p).slice(0, 80)}`);
const teams = {};
for (const p of CR) teams[p[3]] = (teams[p[3]] || 0) + 1;
console.log(`cricket: ${sandbox.CRICKET_DATA.questions.length} questions + ${cricket.people.length} players (${Object.entries(teams).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, n]) => t + " " + n).join(", ")}…)`);
console.log(`football: ${sandbox.FOOTBALL_DATA.questions.length} questions + ${football.people.length} players`);

// the rules: clock zones join up, worth labels exist, run windows are right
for (const g of [cricket, football])
  for (const d of [1, 2, 3]) {
    const z = g.rules.zones(d);
    if (z[0][0] !== 0 || z.some((x, i) => i && x[0] !== z[i - 1][1])) problems.push(`${g.id}: clock zones don't join up for difficulty ${d}`);
    for (const s of [0, 3, 7, 12, 19]) if (!g.rules.worth(s, d).label) problems.push(`${g.id}: no worth label at ${s}s`);
    if (!g.rules.fields.length || !g.rules.defaults) problems.push(`${g.id}: no match settings`);
  }
const runsFor = sandbox.CricketScene.runsFor;
if (runsFor(2, 1) !== 6 || runsFor(5, 1) !== 4 || runsFor(9, 1) !== 3 || runsFor(13, 1) !== 2 || runsFor(18, 1) !== 1 || runsFor(5, 3) !== 6) problems.push("cricketle: run windows are off");

async function playAll(scene, outcomes, setupState) {
  for (const out of outcomes) {
    scene.setup(setupState ? setupState() : null);
    let done = false;
    scene.play(out).then(() => (done = true));
    for (let i = 0; i < 600 && !done; i++) {
      scene.draw(1 / 60);
      await null;
    }
    if (!done) problems.push(`animation never finished for ${JSON.stringify(out).slice(0, 90)}`);
  }
}
// the 3D cricket ground, every shot and every dismissal
try {
  const pops = [];
  const scene = cricket.scene3d(fakeCanvas(), { pop: (t) => pops.push(t) }, { noRender: true });
  const CS = sandbox.CricketScene;
  const outs = [];
  for (const r of [0, 1, 2, 3, 4, 6]) for (const shot of CS.SHOTS[r]) outs.push(r ? { type: "runs", runs: r, shot } : { type: "dot", shot });
  for (const o of CS.OUTS) outs.push({ type: "out", how: o.how });
  // the batter always holds the bat the right way up: the blade never rises above the hands
  {
    const { striker, setPose, POSES, STANCE, BACK, T } = scene._debug();
    const at = (obj, y) => (striker.root.updateMatrixWorld(true), obj.localToWorld(new T.Vector3(0, y, 0)).y);
    for (const [n, q] of [["stance", STANCE], ["backlift", BACK], ...Object.entries(POSES).flatMap(([k, [a, b]]) => [[k, a], ...(b ? [[k + " finish", b]] : [])])]) {
      setPose(striker, q);
      const hands = at(striker.swing, -0.53), tip = at(striker.bat, -0.84);
      if (tip > hands + 0.15) problems.push(`cricketle: in the ${n} pose the blade is above the hands (looks upside down)`);
      if (tip < -0.1) problems.push(`cricketle: in the ${n} pose the bat goes into the ground`);
    }
  }
  const teamIds = (sandbox.CRICKET_TEAMS || []).map((t) => t.id);
  if (teamIds.length < 15) problems.push(`only ${teamIds.length} teams to bat as`);
  for (const t of sandbox.CRICKET_TEAMS || []) if (t.xi.length < 11 || new Set(t.xi).size !== t.xi.length) problems.push(`${t.short}: the XI should be 11 different players`);
  if (teamIds.includes("pak") || teamIds.includes("afg")) problems.push("Pakistan and Afghanistan aren't offered as teams");
  let n = 0;
  await playAll(scene, outs, () => cricket.rules.newState({ ...cricket.rules.defaults, team: teamIds[n++ % teamIds.length] }));
  if (pops.length !== outs.length) problems.push(`cricketle: ${pops.length} big calls for ${outs.length} balls`);
} catch (e) {
  problems.push("cricketle scene crashed: " + e.stack);
}
// footble: drive the rules too, so every scenario meets every result
try {
  const fr = football.rules;
  const s = football.scene3d(fakeCanvas(), { pop() {} }, { noRender: true });
  for (let i = 0; i < 120; i++) {
    const st = fr.newState({ ...fr.defaults, mode: ["mixed", "pens", "sudden"][i % 3] });
    s.setup(st, {});
    const out = fr.resolve(st, { right: i % 3 === 0, timeout: i % 7 === 0, speed: (i % 10) / 10, secs: (i % 20) + 0.5, diff: 1 + (i % 3) });
    let done = false;
    s.play(out.scene).then(() => (done = true));
    for (let k = 0; k < 400 && !done; k++) {
      s.draw(1 / 60);
      await null;
    }
    if (!done) problems.push(`footble: animation never finished for ${st.scn}`);
  }
} catch (e) {
  problems.push("footble scene crashed: " + e.stack);
}
// a whole innings resolves to a sensible scorecard
const cr = cricket.rules;
const st = cr.newState({ balls: 30, wkts: 5 });
while (!cr.over(st)) cr.resolve(st, { right: Math.random() < 0.7, timeout: false, speed: Math.random(), secs: Math.random() * 20, diff: 2 });
if (!/^\d+\/\d+$/.test(cr.summary(st).big)) problems.push("cricketle summary looks wrong");
// the scorebug and the scorecard add up
const fakeEl = (tag, cls, text) => ({ tag, cls, text, kids: [], append(...k) { this.kids.push(...k); } });
const bug = cr.scorebug(st);
if (bug.score !== `${st.runs}-${st.wkts}` || !Array.isArray(bug.balls) || bug.balls.length > 6) problems.push("cricketle scorebug looks wrong");
const batted = st.bat.reduce((t, b) => t + b.r, 0);
if (batted !== st.runs) problems.push(`cricketle: batters' runs (${batted}) don't add up to the total (${st.runs})`);
if (st.bat.reduce((t, b) => t + b.b, 0) !== st.balls) problems.push("cricketle: balls faced don't add up");
if (st.fow.length !== st.wkts) problems.push("cricketle: fall of wickets doesn't match");
cr.scorecard(st, fakeEl);
if (!football.rules.scorebug(football.rules.newState(football.rules.defaults)).team) problems.push("footble scorebug missing");

if (problems.length) {
  console.log(problems.join("\n"));
  process.exit(1);
}
console.log("All Cricketle and Footble checks passed.");
setTimeout(() => process.exit(0), 20);
