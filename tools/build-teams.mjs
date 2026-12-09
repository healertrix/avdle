// Builds data/teams.js: the teams you can bat as in Cricketle, with their current squads from
// Wikipedia ("Current squad" tables on each team's article), kit colours and home grounds.
// Run: node tools/build-teams.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// [id, short, name, Wikipedia article, kit {shirt, pants, helmet}, home ground]
const TEAMS = [
  ["ind", "IND", "India", "India national cricket team", { shirt: "#1f5fd1", pants: "#1f5fd1", helmet: "#0f2f75" }, "Wankhede Stadium, Mumbai"],
  ["aus", "AUS", "Australia", "Australia national cricket team", { shirt: "#f7c600", pants: "#0b5a32", helmet: "#0b5a32" }, "Melbourne Cricket Ground"],
  ["eng", "ENG", "England", "England cricket team", { shirt: "#1d3e8f", pants: "#1d3e8f", helmet: "#0d1f4d" }, "Lord's, London"],
  ["nz", "NZ", "New Zealand", "New Zealand national cricket team", { shirt: "#1b1b1b", pants: "#1b1b1b", helmet: "#111111" }, "Eden Park, Auckland"],
  ["sa", "SA", "South Africa", "South Africa national cricket team", { shirt: "#0b7a4b", pants: "#0b7a4b", helmet: "#08502f" }, "Wanderers Stadium, Johannesburg"],
  ["csk", "CSK", "Chennai Super Kings", "Chennai Super Kings", { shirt: "#f9cd05", pants: "#1c3f94", helmet: "#f9cd05" }, "MA Chidambaram Stadium, Chennai"],
  ["mi", "MI", "Mumbai Indians", "Mumbai Indians", { shirt: "#004ba0", pants: "#004ba0", helmet: "#d1ab3e" }, "Wankhede Stadium, Mumbai"],
  ["rcb", "RCB", "Royal Challengers Bengaluru", "Royal Challengers Bengaluru", { shirt: "#d1171b", pants: "#1b1b1b", helmet: "#1b1b1b" }, "M. Chinnaswamy Stadium, Bengaluru"],
  ["kkr", "KKR", "Kolkata Knight Riders", "Kolkata Knight Riders", { shirt: "#3a225d", pants: "#3a225d", helmet: "#b3a123" }, "Eden Gardens, Kolkata"],
  ["dc", "DC", "Delhi Capitals", "Delhi Capitals", { shirt: "#17479e", pants: "#17479e", helmet: "#d71920" }, "Arun Jaitley Stadium, Delhi"],
  ["pbks", "PBKS", "Punjab Kings", "Punjab Kings", { shirt: "#d71920", pants: "#c0c0c0", helmet: "#d71920" }, "Maharaja Yadavindra Singh Stadium, New Chandigarh"],
  ["rr", "RR", "Rajasthan Royals", "Rajasthan Royals", { shirt: "#ea1a85", pants: "#254aa5", helmet: "#254aa5" }, "Sawai Mansingh Stadium, Jaipur"],
  ["srh", "SRH", "Sunrisers Hyderabad", "Sunrisers Hyderabad", { shirt: "#f26522", pants: "#1b1b1b", helmet: "#1b1b1b" }, "Rajiv Gandhi International Stadium, Hyderabad"],
  ["gt", "GT", "Gujarat Titans", "Gujarat Titans", { shirt: "#1b2133", pants: "#1b2133", helmet: "#c8a951" }, "Narendra Modi Stadium, Ahmedabad"],
  ["lsg", "LSG", "Lucknow Super Giants", "Lucknow Super Giants", { shirt: "#0057e2", pants: "#0057e2", helmet: "#f28b00" }, "Ekana Stadium, Lucknow"],
];

const clean = (s) => s.replace(/<sup[\s\S]*?<\/sup>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
async function squad(article) {
  let html = "";
  for (let tries = 0; tries < 6; tries++) {
    const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/html/${encodeURIComponent(article.replace(/ /g, "_"))}`, { headers: { "User-Agent": "trivia-builder/1.0 (educational quiz game)" } });
    html = await r.text();
    if (r.ok && html.length > 20000) break;
    console.log(`  ${article}: ${r.status}, retrying`);
    await new Promise((res) => setTimeout(res, 4000 * (tries + 1)));
  }
  // the "Current squad" (or "Current squad" under a players section) table
  let at = -1;
  for (const re of [/id="Current_squad"/, /id="Squad"/, /id="Current_squad_\d*"/, />Current squad</i]) if (at < 0) at = html.search(re);
  if (at < 0) return [];
  const t0 = html.indexOf("<table", at), t1 = html.indexOf("</table>", t0);
  const rows = [...html.slice(t0, t1).matchAll(/<tr[\s\S]*?<\/tr>/g)].map((m) => m[0]);
  const out = [];
  let role = "";
  for (const row of rows) {
    const cells = [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => c[1]);
    if (cells.length === 1) {
      role = clean(cells[0]).toLowerCase();
      continue;
    }
    // the name is the first cell with a link to a person
    const nameCell = cells.find((c) => /<a [^>]*href="\.\/[^"]+"/.test(c) && !/flagicon|\.svg|\.png/i.test(c) && clean(c).length > 3);
    if (!nameCell) continue;
    let name = clean(nameCell).replace(/\s*\((c|vc|wk|C|VC|WK)\)\s*/g, " ").replace(/[*†‡]/g, "").trim();
    if (!name || /^\d+$/.test(name) || name.length > 40 || /\b(right|left)[- ]arm\b|\bhanded\b|\bbreak\b|\borthodox\b|\bn\/a\b|—/i.test(name)) continue;
    out.push({ name, role: /captain/.test(role) ? "captain" : role });
  }
  return out;
}

import { readFileSync, existsSync } from "node:fs";
const viewsFile = join(root, "raw/cricketer-views.json");
const views = existsSync(viewsFile) ? JSON.parse(readFileSync(viewsFile, "utf8")) : {};
const fetched = [];
for (const [id, short, name, article, kit, ground] of TEAMS) {
  fetched.push([id, short, name, kit, ground, await squad(article)]);
  await new Promise((r) => setTimeout(r, 2500));
}
// page views (last 60 days) for every squad member we don't know yet, 50 at a time
const need = [...new Set(fetched.flatMap((t) => t[5].map((x) => x.name)))].filter((n) => views[n] == null);
for (let i = 0; i < need.length; i += 50) {
  const batch = need.slice(i, i + 50);
  for (let tries = 0; tries < 6; tries++) {
    const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", prop: "pageviews", pvipdays: "60", format: "json", formatversion: "2", redirects: "1", titles: batch.join("|") });
    const text = await (await fetch(url, { headers: { "User-Agent": "trivia-builder/1.0 (educational quiz game)" } })).text();
    let j;
    try {
      j = JSON.parse(text);
    } catch {
      await new Promise((r) => setTimeout(r, 5000 * (tries + 1)));
      continue;
    }
    const back = {};
    for (const n of j.query.normalized || []) back[n.to] = n.from;
    for (const n of j.query.redirects || []) back[n.to] = back[n.from] || n.from;
    for (const pg of j.query.pages || []) if (pg.pageviews) views[back[pg.title] || pg.title] = Object.values(pg.pageviews).reduce((s, x) => s + (x || 0), 0);
    break;
  }
  for (const n of batch) if (views[n] == null) views[n] = 0;
  await new Promise((r) => setTimeout(r, 1500));
}
writeFileSync(viewsFile, JSON.stringify(views));

const result = [];
for (const [id, short, name, kit, ground, sq] of fetched) {
  // the XI: the captain, then the best-known players by role (page views), in a batting order:
  // five batters, a keeper, two all-rounders, three bowlers (topped up from the rest if short)
  const v = (n) => views[n] || 0;
  const key = (n) => n.normalize("NFKC").replace(/[\s​]+/g, " ").trim().toLowerCase();
  const uniq = [...new Map(sq.map((x) => [key(x.name), x])).values()];
  const byRole = (re) => uniq.filter((x) => re.test(x.role)).sort((a, b) => v(b.name) - v(a.name));
  const capt = uniq.filter((x) => x.role === "captain");
  const keepers = byRole(/keep/), bats = byRole(/bat/), alls = byRole(/all/), bowls = byRole(/bowl|pace|spin|seam/);
  const xi = [];
  const addX = (x) => xi.length < 11 && !xi.some((y) => key(y.name) === key(x.name)) && xi.push(x);
  [...capt, ...bats.slice(0, 5 - capt.length)].forEach(addX);
  keepers.slice(0, 1).forEach(addX);
  alls.slice(0, 2).forEach(addX);
  bowls.slice(0, 3).forEach(addX);
  [...bats, ...keepers, ...alls, ...bowls, ...uniq].forEach(addX);
  // batting order: batters and keepers first, by fame; then all-rounders; then bowlers
  const order = (x) => (x.role === "captain" || /bat|keep/.test(x.role) ? 0 : /all/.test(x.role) ? 1 : 2);
  xi.sort((a, b) => order(a) - order(b) || v(b.name) - v(a.name));
  const names = xi.map((x) => x.name);
  console.log(`${short}: ${uniq.length} in squad, XI: ${names.join(", ")}`);
  const keeper = xi.find((x) => /keep/.test(x.role)) || keepers[0];
  // the attack: bowlers and all-rounders in the XI, best-known first
  const attack = xi.filter((x) => !/bat|keep|captain/.test(x.role) || /all/.test(x.role)).sort((a, b) => order(b) - order(a) || v(b.name) - v(a.name)).map((x) => x.name);
  result.push({ id, short, name, kit, ground, xi: names, captain: capt[0] ? capt[0].name : null, keeper: keeper ? keeper.name : null, attack });
}
const banner = "// Generated by tools/build-teams.mjs from Wikipedia's current squads - do not edit by hand.\n";
writeFileSync(join(root, "data/teams.js"), `${banner}window.CRICKET_TEAMS = ${JSON.stringify(result)};\n`);
setTimeout(() => process.exit(0), 20);
