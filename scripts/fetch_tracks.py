"""Find one example song for every extra genre (they come without one) via Deezer search, so the player
can ask for that exact song later. Results are cached in data/tracks.json between deploys (actions/cache),
and each run stops after a time budget, so a big first run finishes over a few deploys.

Usage: python3 scripts/fetch_tracks.py [data/extra.json] [data/tracks.json] [budget_seconds]
"""
import json, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from extract import key  # noqa: E402  same name normalisation as the build

UA = {'User-Agent': 'EveryNoise3D/1.0 ( https://github.com/eguiajosue/EveryNoise )'}


def pick(res):
    """[artist, title] of the first result with a preview, or None."""
    for t in res.get('data', []):
        if t.get('preview'):
            return [t['artist']['name'], t['title']]
    return None


def search(name):
    url = 'https://api.deezer.com/search?limit=5&q=' + urllib.parse.quote(name)
    for k in range(3):
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
            res = json.load(r)
        if res.get('error', {}).get('code') == 4:  # quota: Deezer allows ~50 requests / 5 s
            time.sleep(5 * (k + 1))
            continue
        return pick(res)
    return None


if __name__ == '__main__':
    assert pick({'data': [{'preview': '', 'artist': {'name': 'x'}, 'title': 'y'}, {'preview': 'u', 'artist': {'name': 'A'}, 'title': 'T'}]}) == ['A', 'T']
    assert pick({'data': []}) is None
    extra_path, out = Path(sys.argv[1] if len(sys.argv) > 1 else 'data/extra.json'), Path(sys.argv[2] if len(sys.argv) > 2 else 'data/tracks.json')
    budget = float(sys.argv[3]) if len(sys.argv) > 3 else 600
    if not extra_path.exists():
        sys.exit(print('fetch_tracks: no extra genres'))
    cache = json.loads(out.read_text(encoding='utf-8')) if out.exists() else {}
    todo = [k for k in dict.fromkeys(key(e['name']) for e in json.loads(extra_path.read_text(encoding='utf-8'))) if k not in cache]
    start, done = time.time(), 0
    try:
        for name in todo:
            if time.time() - start > budget:
                break
            cache[name] = search(name)  # None is cached too: no song for this name
            done += 1
            if done % 200 == 0:
                out.write_text(json.dumps(cache, ensure_ascii=False), encoding='utf-8')
            time.sleep(0.11)
    except (urllib.error.URLError, TimeoutError) as e:
        print(f'fetch_tracks: stopped early ({e})')
    out.write_text(json.dumps(cache, ensure_ascii=False), encoding='utf-8')
    found = sum(1 for v in cache.values() if v)
    print(f'fetch_tracks: {done} searched this run, {len(todo) - done} left, {found}/{len(cache)} with a song')
