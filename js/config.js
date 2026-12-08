/**
 * config.js - game tuning numbers in one place.
 * Level rules (item count, timer, hints, lives...) are NOT here: they come
 * from the database (or data/levels.json) so they can be changed without code.
 */
export const CONFIG = Object.freeze({
  // Distances in meters (areas are small, so reach is short on purpose).
  pickupReach: 3.0,
  binReach: 3.2,

  playerHeight: 1.5,
  playerRadius: 0.3,
  spawn: { x: 0, z: 3.2 },
  walkAcceleration: 28, // lower = slower walking (was 42; testers found it too fast)

  hintSeconds: 4,
  edgeMessageCooldownMs: 3500,
  controlsHintMs: 12000,

  apiTimeoutMs: 6000,

  // Where items may not be placed (keeps them away from the bins and spawn).
  itemSpacing: 1.3,
  edgeMargin: 0.9
});
