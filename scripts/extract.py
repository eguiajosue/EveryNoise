"""Build public/genres.json: Every Noise genres (+ optional MusicBrainz/Wikidata extras) grouped into
families (galaxies) with a parent/child hierarchy. Positions are computed in src/universe/layout.js.

Usage:
  python3 scripts/extract.py --html path/to/everynoise/index.html   # once: parse into data/everynoise.json
  python3 scripts/extract.py [public/genres.json]                     # build (uses data/extra.json if present)
"""
import html, json, re, sys, unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from families import FAMILIES, family_of  # noqa: E402

PAT = re.compile(
    r'<div id=item\d+ [^>]*?style="color: (#[0-9a-f]{6}); top: (\d+)px; left: (\d+)px; '
    r'font-size: (\d+)%"[^>]*onclick="playx\(&quot;[^&]*&quot;, &quot;(.*?)&quot;, this\);" title="(.*?)">'
)
ROOT = Path(__file__).parent.parent
MAX_GENRES = 10000


def parse_title(title):
    t = html.unescape(title)
    t = t[5:] if t.startswith('e.g. ') else t
    a, b = t.find('"'), t.rfind('"')
    if a == -1 or b <= a:
        return t.strip(), ''
    return t[:a].strip(), t[a + 1:b]


def parse(src):
    m = PAT.findall(src)
    xs = [int(r[2]) for r in m]; ys = [int(r[1]) for r in m]; fs = [int(r[3]) for r in m]
    out = []
    for color, top, left, fsz, name, title in m:
        artist, track = parse_title(title)
        out.append({
            'name': html.unescape(name), 'color': color, 'artist': artist, 'track': track,
            'pop': round((int(fsz) - min(fs)) / (max(fs) - min(fs)), 3),
            # position in the original sound map, used to keep similar-sounding genres together
            'mx': (int(left) - min(xs)) / (max(xs) - min(xs)), 'my': (int(top) - min(ys)) / (max(ys) - min(ys)),
        })
    return out


def assign_families(g):
    for x in g:
        x['family'] = family_of(x['name'])
    for f, (_, hub, _, _) in enumerate(FAMILIES):  # a hub genre always belongs to its own family
        for x in g:
            if x['name'] == hub:
                x['family'] = f
    # Unmatched names take the majority family of their nearest neighbours in the original sound map.
    known = [x for x in g if x['family'] is not None]
    rgb = lambda c: [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    feat = lambda x: [x['mx'] * 2, x['my'] * 6, *rgb(x['color'])]
    kf = [(feat(x), x['family']) for x in known]
    for x in g:
        if x['family'] is None:
            fx = feat(x)
            near = sorted(kf, key=lambda k: sum((a - b) ** 2 for a, b in zip(fx, k[0])))[:9]
            votes = {}
            for _, f in near:
                votes[f] = votes.get(f, 0) + 1
            x['family'] = max(votes, key=votes.get)


def key(name):
    """Comparison key so 'Hip-Hop music' and 'hip hop' are the same genre."""
    n = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().lower()
    n = re.sub(r'\s*\([^)]*\)', '', n)
    n = re.sub(r'[\s_-]+', ' ', n).strip()
    return re.sub(r' music$', '', n)


def add_extras(g, extras, tracks=None):
    """Append extra genres ({name, parents, pop}) not already present, up to MAX_GENRES.
    Family comes from a known parent first, then from keywords; unclassifiable ones are dropped."""
    by_key = {key(x['name']): x for x in g}
    limit = MAX_GENRES - sum(1 for _, hub, _, _ in FAMILIES if hub not in {x['name'] for x in g})  # room for virtual hubs
    pending = [e for e in extras if 2 < len(key(e['name'])) <= 40 and not re.fullmatch(r'q\d+', key(e['name']))]
    progress = True
    while progress and pending and len(g) < limit:
        progress, rest = False, []
        for e in pending:
            k = key(e['name'])
            if k in by_key:
                continue
            parent = next((by_key[key(p)] for p in e.get('parents', []) if key(p) in by_key), None)
            fam = parent['family'] if parent else family_of(k)
            if fam is None:
                rest.append(e)  # its parent may still be added later in this loop
                continue
            artist, track = (tracks or {}).get(k) or ['', '']  # example song found by fetch_tracks.py
            x = {'name': k, 'color': FAMILIES[fam][2], 'artist': artist, 'track': track, 'pop': round(min(0.5, e.get('pop', 0.1)), 3),
                 'mx': parent['mx'] if parent else 0.5, 'my': parent['my'] if parent else 0.5, 'family': fam,
                 'xparent': parent['name'] if parent and parent['family'] == fam else None}
            g.append(x)
            by_key[k] = x
            progress = True
            if len(g) >= limit:
                break
        pending = rest


def assign_parents(g):
    """Parent = the longest other genre (same family) whose name is contained in this one."""
    index = {x['name']: i for i, x in enumerate(g)}
    hubs = {}
    for f, (label, hub, _, _) in enumerate(FAMILIES):
        if hub in index:
            hubs[f] = index[hub]
        else:  # virtual hub so every sector has a centre
            g.append({'name': hub, 'color': FAMILIES[f][2], 'artist': '', 'track': '', 'pop': 1.0, 'mx': 0.5, 'my': 0.5, 'family': f})
            index[hub] = hubs[f] = len(g) - 1
    for i, x in enumerate(g):
        x['parent'] = -1
        if i == hubs[x['family']]:
            continue
        if x.get('xparent') in index:  # real parent from Wikidata
            x['parent'] = index[x['xparent']]
            continue
        w = x['name'].split()
        found = None
        for L in range(len(w) - 1, 0, -1):
            starts = range(len(w) - L, -1, -1)  # prefer suffixes: "depressive black metal" -> "black metal"
            for s in starts:
                j = index.get(' '.join(w[s:s + L]))
                if j is not None and g[j]['family'] == x['family']:
                    found = j
                    break
            if found is not None:
                break
        x['parent'] = found if found is not None else hubs[x['family']]
    return hubs


def build(g, extras=(), tracks=None):
    assign_families(g)
    add_extras(g, extras, tracks)
    hubs = assign_parents(g)
    return {
        'families': [{'name': label, 'color': color, 'hub': hubs[f]} for f, (label, _, color, _) in enumerate(FAMILIES)],
        'fields': ['name', 'color', 'pop', 'artist', 'track', 'family', 'parent'],
        'rows': [[x['name'], x['color'], x['pop'], x['artist'], x['track'], x['family'], x['parent']] for x in g],
    }


def chain(data, name):
    rows = data['rows']
    i = next(k for k, r in enumerate(rows) if r[0] == name)
    out = []
    while i >= 0:
        out.append(rows[i][0])
        i = rows[i][6]
    return out


def self_check():
    g = [{'name': n, 'color': '#808080', 'artist': '', 'track': '', 'pop': 0.5, 'mx': 0.5, 'my': 0.5} for n in ('metal', 'black metal', 'pop')]
    extras = [
        {'name': 'Blackgaze (subgenre)', 'parents': ['Atmospheric Black Metal', 'shoegaze']},  # parent comes later
        {'name': 'Atmospheric black metal', 'parents': ['Black metal']},
        {'name': 'Hip-Hop music', 'parents': []},  # family by keyword
        {'name': 'Black Metal', 'parents': []},  # duplicate of an existing genre
        {'name': 'Zzyzx', 'parents': []},  # unclassifiable: dropped
        {'name': 'Q12345', 'parents': []},
    ]
    assign_families(g)
    add_extras(g, extras, {'hip hop': ['Nas', 'N.Y. State of Mind']})
    names = [x['name'] for x in g]
    assert g[4]['artist'] == 'Nas' and g[3]['artist'] == ''
    assert names == ['metal', 'black metal', 'pop', 'atmospheric black metal', 'hip hop', 'blackgaze'], names
    assert g[3]['xparent'] == 'black metal' and g[5]['xparent'] == 'atmospheric black metal'


if __name__ == '__main__':
    self_check()
    if sys.argv[1:2] == ['--html']:
        base = parse(open(sys.argv[2], encoding='utf-8').read())
        (ROOT / 'data').mkdir(exist_ok=True)
        (ROOT / 'data/everynoise.json').write_text(json.dumps(base, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        sys.exit(print(len(base), 'genres parsed'))
    out = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / 'public/genres.json')
    extra_path = ROOT / 'data/extra.json'
    extras = json.loads(extra_path.read_text(encoding='utf-8')) if extra_path.exists() else []
    tracks_path = ROOT / 'data/tracks.json'
    tracks = json.loads(tracks_path.read_text(encoding='utf-8')) if tracks_path.exists() else {}
    data = build(json.loads((ROOT / 'data/everynoise.json').read_text(encoding='utf-8')), extras, tracks)
    rows = data['rows']
    assert 6291 <= len(rows) <= MAX_GENRES, len(rows)
    assert rows[next(i for i, r in enumerate(rows) if r[0] == 'rock')][3:5] == ['Black Sabbath', 'Paranoid - 2012 - Remaster']
    assert parse_title('e.g. A &amp; B &quot;Say &quot;hi&quot;&quot;') == ('A & B', 'Say "hi"')
    assert chain(data, 'depressive black metal') == ['depressive black metal', 'black metal', 'metal'], chain(data, 'depressive black metal')
    assert data['families'][rows[next(i for i, r in enumerate(rows) if r[0] == 'k-pop')][5]]['name'] == 'Pop'
    for i, r in enumerate(rows):  # every genre reaches its own sector hub without cycles
        seen, j = set(), i
        while rows[j][6] >= 0:
            assert j not in seen and rows[rows[j][6]][5] == r[5], r[0]
            seen.add(j); j = rows[j][6]
        assert data['families'][r[5]]['hub'] == j, r[0]
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    counts = {}
    for r in rows:
        counts[r[5]] = counts.get(r[5], 0) + 1
    print(len(rows), {data['families'][k]['name']: v for k, v in sorted(counts.items(), key=lambda kv: -kv[1])})
