"""Download extra genre names from MusicBrainz and Wikidata into data/extra.json.

Usage: python3 scripts/fetch_extra.py [data/extra.json]
Each source is fetched on its own; if both fail the output is left untouched.
"""
import json, math, sys, time, urllib.error, urllib.parse, urllib.request

# MusicBrainz answers 503 to clients without a contact URL
UA = {'User-Agent': 'EveryNoise3D/1.0 ( https://github.com/eguiajosue/EveryNoise )', 'Accept': 'application/json'}
WIKIDATA_QUERY = '''
SELECT ?g ?label ?links (GROUP_CONCAT(DISTINCT ?pl; separator="|") AS ?parents) WHERE {
  ?g wdt:P31 wd:Q188451 ; wikibase:sitelinks ?links ; rdfs:label ?label .
  FILTER(LANG(?label) = "en")
  OPTIONAL { ?g wdt:P279 ?p . ?p rdfs:label ?pl . FILTER(LANG(?pl) = "en") }
} GROUP BY ?g ?label ?links'''


def get(url, timeout=90, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or k == tries - 1:  # only rate limits are worth retrying
                raise
            time.sleep(3 * (k + 1))


def parse_mb(page):
    return [g['name'] for g in page.get('genres', [])]


def parse_wd(res):
    out = []
    for b in res['results']['bindings']:
        links = int(b['links']['value'])
        parents = [p for p in b.get('parents', {}).get('value', '').split('|') if p]
        out.append({'name': b['label']['value'], 'parents': parents, 'pop': round(min(1, math.log1p(links) / math.log(120)) * 0.5, 3)})
    return out


def combine(mb_names, wd):
    """Wikidata entries (with real parents) first, most linked first; then MusicBrainz names not in Wikidata."""
    wd = sorted(wd, key=lambda e: -e['pop'])
    seen = {e['name'].lower() for e in wd}
    return wd + [{'name': n, 'parents': [], 'pop': 0.15} for n in mb_names if n.lower() not in seen]


def fetch_mb():
    names, offset = [], 0
    while True:
        page = get(f'https://musicbrainz.org/ws/2/genre/all?fmt=json&limit=100&offset={offset}')
        names += parse_mb(page)
        offset += 100
        if offset >= page.get('genre-count', 0):
            return names
        time.sleep(1.1)  # MusicBrainz allows ~1 request/second


def fetch_wd():
    return parse_wd(get('https://query.wikidata.org/sparql?format=json&query=' + urllib.parse.quote(WIKIDATA_QUERY)))


def self_check():
    assert parse_mb({'genre-count': 2, 'genres': [{'name': 'shoegaze'}, {'name': 'blackgaze'}]}) == ['shoegaze', 'blackgaze']
    wd = parse_wd({'results': {'bindings': [
        {'label': {'value': 'blackgaze'}, 'links': {'value': '20'}, 'parents': {'value': 'black metal|shoegaze'}},
        {'label': {'value': 'vaporwave'}, 'links': {'value': '60'}},
    ]}})
    assert wd[0]['parents'] == ['black metal', 'shoegaze'] and wd[1]['parents'] == []
    c = combine(['Blackgaze', 'zeuhl'], wd)
    assert [e['name'] for e in c] == ['vaporwave', 'blackgaze', 'zeuhl'], c


if __name__ == '__main__':
    self_check()
    out = sys.argv[1] if len(sys.argv) > 1 else 'data/extra.json'
    got = {}
    for name, fn in (('MusicBrainz', fetch_mb), ('Wikidata', fetch_wd)):
        try:  # each source on its own: one failing must not lose the other or break the deploy
            got[name] = fn()
        except Exception as e:
            got[name] = []
            print(f'fetch_extra: {name} skipped ({e})')
    mb, wd = got['MusicBrainz'], got['Wikidata']
    if not mb and not wd:
        sys.exit(print('fetch_extra: nothing fetched, keeping existing data'))
    extras = combine(mb, wd)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(extras, f, ensure_ascii=False, separators=(',', ':'))
    print(f'fetch_extra: {len(mb)} MusicBrainz + {len(wd)} Wikidata -> {len(extras)} candidates')
