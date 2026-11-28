// Favourite genres (saved by name) and per-galaxy exploration milestones.
const FAV_KEY = 'everynoise3d:favorites';
export const MILESTONES = [25, 50, 100];

// Highest milestone (percent) crossed when a galaxy goes from `before` to `after` discovered of `total`, else 0.
export function milestone(before, after, total) {
  let hit = 0;
  for (const m of MILESTONES) if (before * 100 < m * total && after * 100 >= m * total) hit = m;
  return hit;
}

export function createFavorites(storage = globalThis.localStorage) {
  let names = [];
  try { names = JSON.parse(storage?.getItem(FAV_KEY) || '[]'); } catch { /* bad data: start empty */ }
  const set = new Set(Array.isArray(names) ? names : []);
  const save = () => { try { storage?.setItem(FAV_KEY, JSON.stringify([...set])); } catch { /* not kept */ } };
  return {
    has: (name) => set.has(name),
    list: () => [...set],
    // returns true if it is now a favourite
    toggle(name) {
      if (set.has(name)) set.delete(name); else set.add(name);
      save();
      return set.has(name);
    },
  };
}
