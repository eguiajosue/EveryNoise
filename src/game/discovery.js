// Which genres the player has discovered, saved by name (indices change when the data is rebuilt).
const KEY = 'everynoise3d:discovered';

export function createDiscovery(names, storage = globalThis.localStorage) {
  let saved = [];
  try { saved = JSON.parse(storage?.getItem(KEY) || '[]'); } catch { /* private mode / bad data: start fresh */ }
  const savedSet = new Set(Array.isArray(saved) ? saved : []);
  const found = new Uint8Array(names.length);
  let count = 0;
  names.forEach((n, i) => { if (savedSet.has(n)) { found[i] = 1; count++; } });
  let timer = null;
  const save = () => {
    try { storage?.setItem(KEY, JSON.stringify(names.filter((_, i) => found[i]))); } catch { /* storage full or blocked: progress just isn't kept */ }
  };

  return {
    has: (i) => found[i] === 1,
    get count() { return count; },
    // true only the first time
    mark(i) {
      if (found[i]) return false;
      found[i] = 1;
      count++;
      clearTimeout(timer);
      timer = setTimeout(save, 400); // batch bursts of discoveries into one write
      return true;
    },
    flush() { clearTimeout(timer); save(); },
  };
}

