// Finds a playable 30 s preview for a genre: Deezer first (biggest catalog), iTunes as fallback.
// Both are called via JSONP because Deezer sends no CORS headers.

const DEEZER = 'https://api.deezer.com/search?output=jsonp&limit=5&q=';
const ITUNES = 'https://itunes.apple.com/search?media=music&entity=song&limit=5&term=';
const cache = new Map();

let seq = 0;
export function jsonp(url, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const cb = `__jsonp${Date.now()}_${seq++}`;
    const script = document.createElement('script');
    const done = (fn, v) => {
      clearTimeout(timer);
      // A late response must still find a function, so keep a no-op instead of deleting.
      window[cb] = () => {};
      script.remove();
      fn(v);
    };
    const timer = setTimeout(() => done(reject, new Error('timeout')), timeoutMs);
    window[cb] = (data) => done(resolve, data);
    script.onerror = () => done(reject, new Error('network'));
    script.src = `${url}&callback=${cb}`;
    document.head.appendChild(script);
  });
}

export const cleanTrack = (t) => t.replace(/\s+-\s+.*$/, '').replace(/\s*[([](feat|ft|with)\.?[^)\]]*[)\]]/i, '').trim();

const fromDeezer = (res) => {
  const t = res?.data?.find((d) => d.preview);
  return t && { title: t.title, artist: t.artist?.name ?? '', cover: t.album?.cover_xl || t.album?.cover_big || '', preview: t.preview, source: 'deezer' };
};
const fromItunes = (res) => {
  const t = res?.results?.find((d) => d.previewUrl);
  return t && { title: t.trackName, artist: t.artistName, cover: (t.artworkUrl100 || '').replace('100x100bb', '600x600bb'), preview: t.previewUrl, source: 'itunes' };
};

function steps({ name, artist, track }) {
  const s = [];
  const q = encodeURIComponent;
  if (artist && track) {
    s.push([DEEZER + q(`artist:"${artist}" track:"${cleanTrack(track)}"`), fromDeezer]);
    s.push([ITUNES + q(`${artist} ${cleanTrack(track)}`), fromItunes]);
  }
  if (artist) {
    s.push([DEEZER + q(`artist:"${artist}"`), fromDeezer]);
    s.push([ITUNES + q(artist), fromItunes]);
  }
  s.push([DEEZER + q(name), fromDeezer]);
  s.push([ITUNES + q(name), fromItunes]);
  return s;
}

export async function findTrack(genre, { jsonp: get = jsonp } = {}) {
  if (cache.has(genre.name)) return cache.get(genre.name);
  let found = null;
  for (const [url, pick] of steps(genre)) {
    try {
      found = pick(await get(url));
    } catch {
      found = null; // timeout / network: try the next source
    }
    if (found) break;
  }
  cache.set(genre.name, found);
  return found;
}
