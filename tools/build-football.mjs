// Builds data/footballers.js for Footble: the most-read footballers on English Wikipedia (with photos
// from Wikimedia Commons) and the best-known clubs (logos on Commons, home grounds and their photos).
// Sources: Wikidata (CC0) via tools/fetch-footballers.mjs -> raw/footballers.json and the "clubs" query in
// tools/football-queries.md -> raw/clubs.json; page views (last 60 days) from the MediaWiki API, cached
// in raw/football-views.json.  Run: node tools/build-football.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const v = (r, k) => r[k] && r[k].value;
const file = (url) => (url ? decodeURIComponent(url.split("/").pop()) : null);
const art = (url) => (url ? decodeURIComponent(url.split("/wiki/")[1]).replace(/_/g, " ") : null);

// ---------- page views, 50 titles a request ----------
const cacheFile = join(root, "raw/football-views.json");
const views = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
async function fetchViews(titles) {
  const todo = [...new Set(titles)].filter((t) => t && views[t] == null);
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    for (let wait = 5; ; wait = Math.min(120, wait * 2)) {
      const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", prop: "pageviews", pvipdays: "60", format: "json", formatversion: "2", redirects: "1", titles: batch.join("|") });
      const text = await (await fetch(url, { headers: { "User-Agent": "trivia-builder/1.0 (educational quiz game)" } })).text();
      let j;
      try {
        j = JSON.parse(text);
      } catch {
        console.log(`rate limited, waiting ${wait}s`);
        await new Promise((r) => setTimeout(r, wait * 1000));
        continue;
      }
      const back = {};
      for (const n of j.query.normalized || []) back[n.to] = n.from;
      for (const n of j.query.redirects || []) back[n.to] = back[n.from] || n.from;
      for (const pg of j.query.pages || []) if (pg.pageviews) views[back[pg.title] || pg.title] = Object.values(pg.pageviews).reduce((s, x) => s + (x || 0), 0);
      break;
    }
    for (const t of batch) if (views[t] == null) views[t] = 0;
    console.log(`views ${Math.min(i + 50, todo.length)}/${todo.length}`);
    writeFileSync(cacheFile, JSON.stringify(views));
    await new Promise((r) => setTimeout(r, 1500));
  }
}

// ---------- players ----------
const NAT = [
  [/\bbrazil/i, "Brazil"], [/\bargentin/i, "Argentina"], [/\bportugu/i, "Portugal"], [/\bspanish|\bspain/i, "Spain"], [/\bfrench|\bfrance/i, "France"],
  [/\bgerman/i, "Germany"], [/\bitalian|\bitaly/i, "Italy"], [/\benglish|\bengland/i, "England"], [/\bdutch|netherlands/i, "Netherlands"], [/\bbelgian/i, "Belgium"],
  [/\bcroatian/i, "Croatia"], [/\buruguay/i, "Uruguay"], [/\bcolombian/i, "Colombia"], [/\bmexican/i, "Mexico"], [/\bamerican|united states/i, "United States"],
  [/\bnorwegian/i, "Norway"], [/\bpolish/i, "Poland"], [/\begyptian/i, "Egypt"], [/\bsenegal/i, "Senegal"], [/\bmorocc/i, "Morocco"], [/\bnigerian/i, "Nigeria"],
  [/\bivorian|ivory coast/i, "Ivory Coast"], [/\bcameroon/i, "Cameroon"], [/\bghana/i, "Ghana"], [/\bsouth korean|korean/i, "South Korea"], [/\bjapanese/i, "Japan"],
  [/\bswedish/i, "Sweden"], [/\bdanish/i, "Denmark"], [/\bwelsh/i, "Wales"], [/\bscottish/i, "Scotland"], [/\birish/i, "Ireland"], [/\bserbian/i, "Serbia"],
  [/\bswiss/i, "Switzerland"], [/\baustrian/i, "Austria"], [/\bturkish/i, "Turkey"], [/\brussian/i, "Russia"], [/\bukrainian/i, "Ukraine"], [/\bchilean/i, "Chile"],
  [/\bindian\b/i, "India"], [/\bcanadian/i, "Canada"], [/\baustralian/i, "Australia"], [/\balgerian/i, "Algeria"], [/\bczech/i, "Czech Republic"], [/\bgreek/i, "Greece"],
  [/\bhungarian/i, "Hungary"], [/\bslovak/i, "Slovakia"], [/\bslovenian/i, "Slovenia"], [/\bsaudi/i, "Saudi Arabia"], [/\biranian/i, "Iran"], [/\bliberian/i, "Liberia"],
];
const natOf = (desc, country) => {
  for (const [re, n] of NAT) if (re.test(desc || "")) return n;
  return country || null;
};
const prow = JSON.parse(readFileSync(join(root, "raw/footballers.json"), "utf8")).results.bindings;
const players = [];
for (const r of prow) {
  const desc = v(r, "ds") || "";
  if (!/foot|soccer/i.test(desc) || /rugby|american football|australian rules|gaelic/i.test(desc)) continue;
  players.push({ name: v(r, "n"), img: file(v(r, "imgs")), wiki: art(v(r, "art")), team: natOf(desc, v(r, "country")), f: /Q6581072$/.test(v(r, "gender") || "") ? 1 : 0 });
}
await fetchViews(players.map((p) => p.wiki));
players.sort((a, b) => (views[b.wiki] || 0) - (views[a.wiki] || 0));
const seen = new Set();
const topPlayers = [];
for (const p of players) {
  if (!p.team || seen.has(p.name)) continue;
  seen.add(p.name);
  topPlayers.push(p);
  if (topPlayers.length >= 650) break;
}

// ---------- clubs ----------
const crow = JSON.parse(readFileSync(join(root, "raw/clubs.json"), "utf8")).results.bindings;
const clubs = crow
  .map((r) => ({ name: v(r, "n"), wiki: art(v(r, "art")), logo: file(v(r, "logos")), country: v(r, "country"), venue: v(r, "venue"), venueImg: file(v(r, "vimgs")), venueWiki: art(v(r, "vart")) }))
  .filter((c) => !/national|under-\d|women|reserves|\bB\b|II$/i.test(c.name));
await fetchViews(clubs.map((c) => c.wiki));
clubs.sort((a, b) => (views[b.wiki] || 0) - (views[a.wiki] || 0));
const topClubs = clubs.slice(0, 260);

const tier = (i, a, b) => (i < a ? 1 : i < b ? 2 : 3);
const P = topPlayers.map((p, i) => [p.name, p.img, p.wiki, p.team, tier(i, 150, 380), p.f]);
const C = topClubs.map((c, i) => [c.name, c.wiki, c.logo, c.country, c.venue, c.venueImg, c.venueWiki, tier(i, 60, 150)]);
const banner =
  "// Generated by tools/build-football.mjs from Wikidata (CC0) and Wikipedia page views - do not edit by hand.\n" +
  "// FOOTBALLERS: [name, Commons photo, Wikipedia article, country, difficulty 1-3, 1 if a woman]\n" +
  "// CLUBS: [name, Wikipedia article, Commons logo or null, country, home ground, ground photo, ground article, difficulty]\n";
writeFileSync(join(root, "data/footballers.js"), `${banner}window.FOOTBALLERS = ${JSON.stringify(P)};\nwindow.CLUBS = ${JSON.stringify(C)};\n`);
console.log(`players: ${P.length} (women ${P.filter((p) => p[5]).length}); top 20: ${P.slice(0, 20).map((p) => p[0]).join(", ")}`);
console.log(`clubs: ${C.length}, with logos ${C.filter((c) => c[2]).length}, with ground photos ${C.filter((c) => c[5]).length}; top 15: ${C.slice(0, 15).map((c) => c[0] + (c[2] ? "*" : "")).join(", ")}`);
setTimeout(() => process.exit(0), 20);
