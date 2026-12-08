/**
 * bounds - keeps the player inside the level's square and out of solid
 * things (houses, trees, the creek). Simple 2D math on the ground plane,
 * which is all a walking game needs, so no physics engine is loaded.
 *
 *   <a-entity camera wasd-controls bounds="half: 6">
 *
 * Must be added AFTER wasd-controls so it corrects the position in the same
 * frame the player moved (no visible jitter at walls).
 */
import { emit } from '../bus.js';

AFRAME.registerComponent('bounds', {
  schema: {
    half: { type: 'number', default: 6 },   // half the width of the play square
    radius: { type: 'number', default: 0.3 } // the player's "body" size
  },

  init() {
    this.obstacles = [];
  },

  /** Obstacles: { type: 'circle', x, z, r } or { type: 'box', minX, maxX, minZ, maxZ } */
  setObstacles(list) {
    this.obstacles = list;
  },

  tick() {
    const pos = this.el.object3D.position;
    const r = this.data.radius;

    for (const o of this.obstacles) {
      if (o.type === 'circle') {
        const dx = pos.x - o.x;
        const dz = pos.z - o.z;
        const dist = Math.hypot(dx, dz);
        const min = o.r + r;
        if (dist < min && dist > 0.0001) {
          pos.x = o.x + (dx / dist) * min;
          pos.z = o.z + (dz / dist) * min;
        }
      } else if (pos.x > o.minX - r && pos.x < o.maxX + r && pos.z > o.minZ - r && pos.z < o.maxZ + r) {
        // Push out along the shortest way to the box's edge.
        const pushes = [
          [o.minX - r - pos.x, 0], [o.maxX + r - pos.x, 0],
          [0, o.minZ - r - pos.z], [0, o.maxZ + r - pos.z]
        ];
        const [px, pz] = pushes.reduce((best, p) => (Math.abs(p[0] + p[1]) < Math.abs(best[0] + best[1]) ? p : best));
        pos.x += px;
        pos.z += pz;
      }
    }

    const limit = this.data.half - r;
    let hitEdge = false;
    if (Math.abs(pos.x) > limit) { pos.x = Math.sign(pos.x) * limit; hitEdge = true; }
    if (Math.abs(pos.z) > limit) { pos.z = Math.sign(pos.z) * limit; hitEdge = true; }
    if (hitEdge) emit('edge-reached');
  }
});
