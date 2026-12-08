/**
 * items.js - choosing which items appear in a level.
 */
import { BIN_IDS } from '../shared/scoring.js';

/**
 * Item lookup shared with the A-Frame components. Filled once when content
 * loads, so a component only needs an item id (A-Frame attributes are text).
 */
export const itemRegistry = new Map();

export function registerItems(items) {
  itemRegistry.clear();
  for (const item of items) itemRegistry.set(item.id, item);
}

export function shuffle(list, rng = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Pick a level's items, balanced across the four bins (round-robin), so a
 * level never ends up being "all banana peels". Only items up to the level's
 * tier are used. The server checks the same rule (no bin over its share).
 */
export function pickLevelItems(pool, level, rng = Math.random) {
  const byBin = new Map(BIN_IDS.map((bin) => [bin, []]));
  for (const item of pool) {
    if (item.active !== false && item.tier <= level.maxTier) byBin.get(item.bin).push(item);
  }
  for (const [bin, list] of byBin) byBin.set(bin, shuffle(list, rng));

  const picked = [];
  while (picked.length < level.itemCount) {
    let addedThisRound = false;
    // A fresh random bin order each round, so the "extra" item rotates.
    for (const bin of shuffle(BIN_IDS, rng)) {
      if (picked.length >= level.itemCount) break;
      const next = byBin.get(bin).pop();
      if (next) {
        picked.push(next);
        addedThisRound = true;
      }
    }
    if (!addedThisRound) break; // pool too small: play with what we have
  }
  return shuffle(picked, rng);
}

export function indexById(items) {
  return new Map(items.map((item) => [item.id, item]));
}
