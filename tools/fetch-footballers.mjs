// Fetches the most famous footballers from Wikidata in two steps that stay inside the query
// service's time limit: first the ids of players with articles in 60+ languages, then their
// details (photo, English article, description, sex, country they play for) in batches.
// Saves raw/footballers.json (in the same shape as a single SPARQL result). Run before build-football.mjs.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIN = +(process.argv[2] || 60);
async function sparql(q) {
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch("https://query.wikidata.org/sparql", {
      method: "POST",
      headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "trivia-builder/1.0 (educational quiz game)" },
      body: "query=" + encodeURIComponent(q),
    });
    const t = await r.text();
    try {
      return JSON.parse(t).results.bindings;
    } catch {
      console.log(`  ${r.status}, retrying`);
      await new Promise((res) => setTimeout(res, 5000 * (tries + 1)));
    }
  }
  throw new Error("query failed");
}
const P = "PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wikibase: <http://wikiba.se/ontology#> PREFIX schema: <http://schema.org/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> ";
const ids = await sparql(P + `SELECT ?p ?sl WHERE { ?p wdt:P106 wd:Q937857 ; wikibase:sitelinks ?sl . FILTER(?sl >= ${MIN}) }`);
console.log(`ids: ${ids.length}`);
const all = [];
for (let i = 0; i < ids.length; i += 150) {
  const vals = ids.slice(i, i + 150).map((b) => "wd:" + b.p.value.split("/").pop()).join(" ");
  const rows = await sparql(
    P +
      `SELECT ?p (SAMPLE(?sl) AS ?sls) (SAMPLE(?name) AS ?n) (SAMPLE(?desc) AS ?ds) (SAMPLE(?img) AS ?imgs) (SAMPLE(?article) AS ?art) (SAMPLE(?g) AS ?gender) (SAMPLE(?cl) AS ?country) WHERE {
      VALUES ?p { ${vals} }
      ?p wdt:P18 ?img ; wikibase:sitelinks ?sl .
      ?article schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> .
      ?p rdfs:label ?name FILTER(LANG(?name) = "en")
      OPTIONAL { ?p schema:description ?desc FILTER(LANG(?desc) = "en") }
      OPTIONAL { ?p wdt:P21 ?g }
      OPTIONAL { ?p wdt:P1532 ?c . ?c rdfs:label ?cl FILTER(LANG(?cl) = "en") }
    } GROUP BY ?p`
  );
  all.push(...rows);
  console.log(`details ${Math.min(i + 150, ids.length)}/${ids.length}`);
}
writeFileSync(join(root, "raw/footballers.json"), JSON.stringify({ results: { bindings: all } }));
console.log(`footballers with photos: ${all.length}`);
setTimeout(() => process.exit(0), 20);
