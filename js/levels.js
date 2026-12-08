/**
 * levels.js - helpers for level rules and item placement.
 */
import { CONFIG } from './config.js';
import { neededCorrect } from '../shared/scoring.js';

export function needed(level) {
  return neededCorrect(level.itemCount, level.passAccuracy);
}

export function halfSize(level) {
  return level.areaSize / 2;
}

function insideObstacle(x, z, obstacles, pad) {
  return obstacles.some((o) => (o.type === 'circle'
    ? Math.hypot(x - o.x, z - o.z) < o.r + pad
    : x > o.minX - pad && x < o.maxX + pad && z > o.minZ - pad && z < o.maxZ + pad));
}

/**
 * Scatter items around the walkable area with simple "try random spots"
 * sampling. Rules: inside the level's square, not inside houses/trees/the
 * creek, away from the bins and spawn, and not too close to each other.
 * For bigger levels, at least half the items land in the NEWLY opened ring,
 * so players have to explore the new part of the village.
 */
export function scatterItems(count, { level, previousLevel, obstacles, rng = Math.random }) {
  const half = halfSize(level) - CONFIG.edgeMargin;
  const innerHalf = previousLevel ? halfSize(previousLevel) : 0;
  const keepAway = [
    ...obstacles,
    { type: 'circle', x: CONFIG.spawn.x, z: CONFIG.spawn.z, r: 1.2 }
  ];
  const wantInNewRing = previousLevel ? Math.ceil(count / 2) : 0;
  const spots = [];
  let spacing = CONFIG.itemSpacing;

  for (let attempt = 0; spots.length < count && attempt < 6000; attempt += 1) {
    // If the area is crowded, slowly relax the spacing instead of failing.
    if (attempt > 0 && attempt % 1500 === 0) spacing *= 0.8;
    const x = (rng() * 2 - 1) * half;
    const z = (rng() * 2 - 1) * half;
    const inNewRing = Math.max(Math.abs(x), Math.abs(z)) > innerHalf;
    const newRingCount = spots.filter((s) => s.inNewRing).length;
    const stillNeedRing = newRingCount < wantInNewRing;
    const slotsLeft = count - spots.length;
    if (stillNeedRing && !inNewRing && slotsLeft <= wantInNewRing - newRingCount) continue;
    if (insideObstacle(x, z, keepAway, 0.6)) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < spacing)) continue;
    spots.push({ x, z, inNewRing });
  }
  return spots;
}
