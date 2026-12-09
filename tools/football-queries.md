# Wikidata queries for Footble

Run each against https://query.wikidata.org/sparql (Accept: application/sparql-results+json), save
as `raw/footballers.json` and `raw/clubs.json`, then run `node tools/build-football.mjs`.

## footballers

Every association football player with a photo and an English Wikipedia article in 40+ languages.

```sparql
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?p (SAMPLE(?sl) AS ?sls) (SAMPLE(?name) AS ?n) (SAMPLE(?desc) AS ?ds) (SAMPLE(?img) AS ?imgs) (SAMPLE(?article) AS ?art) (SAMPLE(?g) AS ?gender) (SAMPLE(?cl) AS ?country) WHERE {
  ?p wdt:P106 wd:Q937857 ; wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl ; wdt:P18 ?img .
  FILTER(?sl >= 40)
  ?article schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> .
  ?p rdfs:label ?name FILTER(LANG(?name) = "en")
  OPTIONAL { ?p schema:description ?desc FILTER(LANG(?desc) = "en") }
  OPTIONAL { ?p wdt:P21 ?g }
  OPTIONAL { ?p wdt:P1532 ?c . ?c rdfs:label ?cl FILTER(LANG(?cl) = "en") }
} GROUP BY ?p
```

## clubs

Football clubs with a logo file on Commons (only free logos are on Commons), their country, home
ground and its photo.

```sparql
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?club (SAMPLE(?sl) AS ?sls) (SAMPLE(?name) AS ?n) (SAMPLE(?logo) AS ?logos) (SAMPLE(?article) AS ?art) (SAMPLE(?cl) AS ?country) (SAMPLE(?vn) AS ?venue) (SAMPLE(?vimg) AS ?vimgs) (SAMPLE(?vart) AS ?vart) WHERE {
  ?club wdt:P31 wd:Q476028 ; wikibase:sitelinks ?sl .
  FILTER(?sl >= 25)
  ?article schema:about ?club ; schema:isPartOf <https://en.wikipedia.org/> .
  ?club rdfs:label ?name FILTER(LANG(?name) = "en")
  OPTIONAL { ?club wdt:P154 ?logo }
  OPTIONAL { ?club wdt:P17 ?c . ?c rdfs:label ?cl FILTER(LANG(?cl) = "en") }
  OPTIONAL { ?club wdt:P115 ?v . ?v rdfs:label ?vn FILTER(LANG(?vn) = "en") OPTIONAL { ?v wdt:P18 ?vimg } OPTIONAL { ?vart schema:about ?v ; schema:isPartOf <https://en.wikipedia.org/> } }
} GROUP BY ?club
```
