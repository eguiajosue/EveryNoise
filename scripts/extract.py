"""Extract genres from the Every Noise at Once mirror into public/genres.json.

Usage: python3 scripts/extract.py path/to/original/index.html public/genres.json
"""
import colorsys, html, json, re, sys

PAT = re.compile(
    r'<div id=item\d+ [^>]*?style="color: (#[0-9a-f]{6}); top: (\d+)px; left: (\d+)px; '
    r'font-size: (\d+)%"[^>]*onclick="playx\(&quot;[^&]*&quot;, &quot;(.*?)&quot;, this\);" title="(.*?)">'
)


def parse_title(title):
    t = html.unescape(title)
    t = t[5:] if t.startswith('e.g. ') else t
    a, b = t.find('"'), t.rfind('"')
    if a == -1 or b <= a:
        return t.strip(), ''
    return t[:a].strip(), t[a + 1:b]


def extract(src):
    m = PAT.findall(src)
    xs = [int(r[2]) for r in m]; ys = [int(r[1]) for r in m]; fs = [int(r[3]) for r in m]
    nx = lambda v, lo, hi: round((v - lo) / (hi - lo) * 2 - 1, 4)
    # Depth comes from the colour's hue (another acoustic trait in Every Noise), rank-normalised
    # so it fills the whole depth instead of bunching where most hues sit.
    hues = [colorsys.rgb_to_hls(*(int(r[0][i:i + 2], 16) / 255 for i in (1, 3, 5)))[0] for r in m]
    order = sorted(range(len(hues)), key=hues.__getitem__)
    zrank = [0] * len(hues)
    for rank, i in enumerate(order):
        zrank[i] = rank / (len(hues) - 1) * 2 - 1
    rows = []
    for k, (color, top, left, fsz, name, title) in enumerate(m):
        artist, track = parse_title(title)
        rows.append([
            html.unescape(name),
            nx(int(left), min(xs), max(xs)),
            -nx(int(top), min(ys), max(ys)),  # top of the page = up
            round(zrank[k], 4),
            color,
            round((int(fsz) - min(fs)) / (max(fs) - min(fs)), 3),
            artist,
            track,
        ])
    return {'fields': ['name', 'x', 'y', 'z', 'color', 'pop', 'artist', 'track'], 'rows': rows}


if __name__ == '__main__':
    data = extract(open(sys.argv[1], encoding='utf-8').read())
    rows = data['rows']
    assert len(rows) == 6291, len(rows)
    rock = next(r for r in rows if r[0] == 'rock')
    assert rock[6:] == ['Black Sabbath', 'Paranoid - 2012 - Remaster'], rock
    assert parse_title('e.g. A &amp; B &quot;Say &quot;hi&quot;&quot;') == ('A & B', 'Say "hi"')
    with open(sys.argv[2], 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(len(rows))
