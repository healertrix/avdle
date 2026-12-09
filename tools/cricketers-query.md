# Wikidata query for Cricketle's players

Run against https://qlever.dev/api/wikidata (Accept: application/sparql-results+json), save as
`raw/cricketers.json`, then run `node tools/build-cricketers.mjs`. Fame = number of Wikipedia
language editions with an article about the player.

```sparql
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?p (SAMPLE(?sl) AS ?sls) (SAMPLE(?name) AS ?n) (SAMPLE(?desc) AS ?ds) (SAMPLE(?img) AS ?imgs) (SAMPLE(?article) AS ?art) (SAMPLE(?b) AS ?born) (SAMPLE(?g) AS ?gender) (GROUP_CONCAT(DISTINCT ?cl; SEPARATOR="|") AS ?countries) WHERE {
  ?p wdt:P106 wd:Q12299841 ; wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl ; wdt:P18 ?img .
  FILTER(?sl >= 4)
  ?article schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> .
  ?p rdfs:label ?name FILTER(LANG(?name) = "en")
  OPTIONAL { ?p schema:description ?desc FILTER(LANG(?desc) = "en") }
  OPTIONAL { ?p wdt:P569 ?b }
  OPTIONAL { ?p wdt:P21 ?g }
  OPTIONAL { ?p wdt:P27 ?c . ?c rdfs:label ?cl FILTER(LANG(?cl) = "en") }
} GROUP BY ?p
```
