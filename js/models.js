/**
 * models.js - ALL 3D model references live here.
 *
 * Today every item is built from simple shapes (boxes, cylinders, spheres)
 * with a cartoon "toon" material and a thick navy outline. To swap in a real
 * model later, drop a small .glb into /assets/models and add a line to
 * MODEL_FILES, e.g.  'plastic-bottle': 'assets/models/plastic-bottle.glb'.
 * The trash-item component checks MODEL_FILES first and uses the shapes
 * below only when no file is listed.
 *
 * Each builder draws an item about 0.3-0.5 m wide, standing on y = 0.
 */
const THREE = window.AFRAME.THREE;

export const MODEL_FILES = Object.freeze({
  // 'plastic-bottle': 'assets/models/plastic-bottle.glb',
});

const INK = '#1B2B45';
const OUTLINE_SCALE = 1.09;

// Shared geometry and materials: twenty items on screen reuse the same
// buffers instead of creating hundreds of copies.
const geometryCache = new Map();
const materialCache = new Map();
const outlineMaterial = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

function cached(key, make) {
  if (!geometryCache.has(key)) geometryCache.set(key, make());
  return geometryCache.get(key);
}
const cyl = (top, bottom, height, seg = 14) => cached(`c${top},${bottom},${height},${seg}`, () => new THREE.CylinderGeometry(top, bottom, height, seg));
const box = (w, h, d) => cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const ball = (r) => cached(`s${r}`, () => new THREE.SphereGeometry(r, 14, 10));
const bowl = (r) => cached(`h${r}`, () => new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2));
const arch = (r, tube) => cached(`t${r},${tube}`, () => new THREE.TorusGeometry(r, tube, 8, 18, Math.PI));

export function toonMaterial(hex, { opacity = 1, doubleSide = false, emissive = null } = {}) {
  const key = `${hex}|${opacity}|${doubleSide}|${emissive}`;
  if (!materialCache.has(key)) {
    materialCache.set(key, new THREE.MeshToonMaterial({
      color: hex,
      transparent: opacity < 1,
      opacity,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      emissive: emissive || '#000000',
      emissiveIntensity: emissive ? 0.6 : 0
    }));
  }
  return materialCache.get(key);
}

/**
 * Add one part to a group. A slightly larger copy rendered "inside out" in
 * navy gives the thick cartoon outline (the "inverted hull" trick): cheap,
 * and it needs no post-processing.
 */
function add(group, geometry, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], order = 'XYZ', outline = true, ...matOptions } = {}) {
  const mesh = new THREE.Mesh(geometry, toonMaterial(color, matOptions));
  mesh.position.set(...p);
  mesh.rotation.set(...r, order);
  mesh.scale.set(...s);
  if (outline) {
    const hull = new THREE.Mesh(geometry, outlineMaterial);
    hull.scale.setScalar(OUTLINE_SCALE);
    mesh.add(hull);
  }
  group.add(mesh);
  return mesh;
}

const H = Math.PI / 2;

// One builder per shape key used in data/items.json. (c = main color, a = accent)
const SHAPES = {
  peel(g, c, a) {
    // Four flaps drooping outward from an upright stub. 'YXZ' order = first
    // tilt the flap down, then turn it to face its direction.
    for (let i = 0; i < 4; i += 1) {
      const angle = i * H + 0.4;
      add(g, box(0.08, 0.025, 0.22), c, { p: [Math.sin(angle) * 0.1, 0.07, Math.cos(angle) * 0.1], r: [0.75, angle, 0], order: 'YXZ' });
    }
    add(g, cyl(0.04, 0.05, 0.16), c, { p: [0, 0.1, 0] });
    add(g, cyl(0.018, 0.018, 0.07), a, { p: [0, 0.21, 0] });
  },
  core(g, c, a) {
    add(g, cyl(0.055, 0.055, 0.2), c, { p: [0, 0.13, 0] });
    add(g, cyl(0.1, 0.06, 0.06), a, { p: [0, 0.26, 0] });
    add(g, cyl(0.06, 0.1, 0.06), a, { p: [0, 0.03, 0] });
    add(g, cyl(0.012, 0.012, 0.07), '#6B4420', { p: [0, 0.32, 0] });
  },
  leaves(g, c, a) {
    [[0, 0, 0.3], [0.13, 0.08, 1.4], [-0.12, -0.06, 2.3], [0.03, -0.14, 3.6], [-0.06, 0.13, 4.9]].forEach(([x, z, rot], i) => {
      add(g, ball(0.12), i % 2 ? a : c, { p: [x, 0.03 + i * 0.012, z], r: [0, rot, 0], s: [1, 0.16, 0.55] });
    });
  },
  stems(g, c, a) {
    for (let i = 0; i < 6; i += 1) {
      add(g, cyl(0.02, 0.02, 0.42, 8), i % 2 ? a : c, { p: [0, 0.025 + (i % 3) * 0.03, (i - 2.5) * 0.035], r: [0, (i - 2.5) * 0.15, H] });
    }
    add(g, ball(0.06), '#3E8E45', { p: [0.21, 0.05, -0.03], s: [1.2, 0.4, 0.8] });
    add(g, ball(0.06), '#5DBB63', { p: [0.2, 0.06, 0.06], s: [1.2, 0.4, 0.8] });
  },
  twigs(g, c, a) {
    add(g, cyl(0.03, 0.025, 0.5, 7), c, { p: [0, 0.03, 0], r: [0, 0.3, H] });
    add(g, cyl(0.025, 0.02, 0.42, 7), a, { p: [0, 0.07, 0.04], r: [0, -0.6, H] });
    add(g, cyl(0.02, 0.015, 0.36, 7), c, { p: [0.03, 0.03, -0.08], r: [0, 1.2, H] });
    add(g, cyl(0.015, 0.012, 0.16, 6), a, { p: [0.12, 0.08, 0.06], r: [0.6, 0.3, H] });
  },
  eggshell(g, c, a) {
    add(g, bowl(0.1), c, { p: [-0.07, 0.1, 0], doubleSide: true });
    add(g, bowl(0.09), a, { p: [0.1, 0.08, 0.05], r: [0.5, 0, 0.3], doubleSide: true });
  },
  plank(g, c, a) {
    const r = [0, 0.4, 0];
    add(g, box(0.48, 0.07, 0.16), c, { p: [0, 0.035, 0], r });
    add(g, box(0.4, 0.074, 0.02), a, { p: [0, 0.035, 0], r, outline: false });
  },
  pizzaBox(g, c, a) {
    add(g, box(0.42, 0.06, 0.42), c, { p: [0, 0.03, 0], r: [0, 0.2, 0] });
    [[0.07, 0.05, 1.3], [-0.1, -0.06, 1], [0.04, -0.12, 0.7]].forEach(([x, z, sc]) => {
      add(g, cyl(0.05, 0.05, 0.006), a, { p: [x, 0.063, z], s: [sc, 1, sc * 0.8], outline: false });
    });
  },
  newspaper(g, c, a) {
    for (let i = 0; i < 3; i += 1) {
      add(g, box(0.36, 0.014, 0.27), c, { p: [i * 0.01, 0.01 + i * 0.016, i * 0.008], r: [0.04 * i, 0.15 * i, 0.03] });
    }
    for (let i = 0; i < 4; i += 1) {
      add(g, box(0.26, 0.003, 0.018), a, { p: [0.02, 0.06, -0.08 + i * 0.05], r: [0.08, 0.3, 0.03], outline: false });
    }
  },
  coconut(g, c, a) {
    add(g, bowl(0.12), c, { p: [-0.07, 0.12, 0], doubleSide: true });
    add(g, bowl(0.105), a, { p: [-0.07, 0.121, 0], doubleSide: true, outline: false });
    add(g, bowl(0.11), c, { p: [0.13, 0.1, 0.05], r: [2.6, 0, 0.3], doubleSide: true });
  },
  bottle(g, c, a) {
    add(g, cyl(0.075, 0.075, 0.24), c, { p: [0, 0.12, 0] });
    add(g, cyl(0.077, 0.077, 0.07), '#FFFFFF', { p: [0, 0.13, 0], outline: false });
    add(g, cyl(0.03, 0.075, 0.07), c, { p: [0, 0.275, 0] });
    add(g, cyl(0.03, 0.03, 0.05), c, { p: [0, 0.33, 0] });
    add(g, cyl(0.036, 0.036, 0.035), a, { p: [0, 0.37, 0] });
  },
  glassBottle(g, c, a) {
    add(g, cyl(0.07, 0.07, 0.22), c, { p: [0, 0.11, 0] });
    add(g, box(0.015, 0.16, 0.01), '#FFFFFF', { p: [0.035, 0.12, 0.062], outline: false });
    add(g, cyl(0.027, 0.07, 0.08), c, { p: [0, 0.26, 0] });
    add(g, cyl(0.026, 0.026, 0.11), a, { p: [0, 0.355, 0] });
  },
  can(g, c, a) {
    add(g, cyl(0.065, 0.065, 0.17), c, { p: [0, 0.085, 0] });
    add(g, cyl(0.066, 0.066, 0.07), a, { p: [0, 0.09, 0], outline: false });
    add(g, cyl(0.052, 0.065, 0.016), c, { p: [0, 0.178, 0] });
  },
  tinCan(g, c, a) {
    add(g, cyl(0.08, 0.08, 0.13), c, { p: [0, 0.065, 0] });
    add(g, cyl(0.081, 0.081, 0.08), a, { p: [0, 0.065, 0], outline: false });
    add(g, cyl(0.075, 0.075, 0.006), c, { p: [0.04, 0.16, 0.02], r: [0.2, 0, 0.9] });
  },
  paperStack(g, c, a) {
    for (let i = 0; i < 3; i += 1) {
      add(g, box(0.3, 0.012, 0.4), c, { p: [i * 0.012, 0.008 + i * 0.014, 0], r: [0, 0.12 * i - 0.1, 0] });
    }
    for (let i = 0; i < 5; i += 1) {
      add(g, box(0.22, 0.002, 0.012), a, { p: [0.024, 0.044, -0.12 + i * 0.055], r: [0, 0.14, 0], outline: false });
    }
  },
  cardboard(g, c, a) {
    add(g, box(0.38, 0.26, 0.32), c, { p: [0, 0.13, 0], r: [0, 0.3, 0] });
    add(g, box(0.385, 0.006, 0.07), a, { p: [0, 0.262, 0], r: [0, 0.3, 0], outline: false });
  },
  jar(g, c, a) {
    add(g, cyl(0.08, 0.08, 0.18), c, { p: [0, 0.09, 0], opacity: 0.85 });
    add(g, box(0.015, 0.12, 0.01), '#FFFFFF', { p: [0.04, 0.1, 0.066], outline: false });
    add(g, cyl(0.086, 0.086, 0.045), a, { p: [0, 0.2, 0] });
  },
  tub(g, c, a) {
    add(g, cyl(0.13, 0.11, 0.1), c, { p: [0, 0.05, 0] });
    add(g, cyl(0.136, 0.136, 0.026), a, { p: [0, 0.112, 0] });
  },
  pot(g, c, a) {
    add(g, cyl(0.14, 0.13, 0.15), c, { p: [0, 0.075, 0] });
    add(g, cyl(0.15, 0.15, 0.02), c, { p: [0, 0.15, 0] });
    add(g, box(0.08, 0.025, 0.04), a, { p: [0.19, 0.13, 0] });
    add(g, box(0.08, 0.025, 0.04), a, { p: [-0.19, 0.13, 0] });
  },
  wrapper(g, c, a) {
    add(g, box(0.17, 0.05, 0.09), c, { p: [0, 0.03, 0] });
    add(g, box(0.172, 0.052, 0.025), a, { p: [0, 0.03, 0], outline: false });
    add(g, cyl(0, 0.045, 0.08, 8), c, { p: [0.125, 0.03, 0], r: [0, 0, H] });
    add(g, cyl(0, 0.045, 0.08, 8), c, { p: [-0.125, 0.03, 0], r: [0, 0, -H] });
  },
  snackBag(g, c, a) {
    const bag = new THREE.Group();
    bag.rotation.set(0, 0.5, 0);
    bag.position.y = 0.035;
    add(bag, box(0.26, 0.06, 0.34), c);
    add(bag, box(0.262, 0.062, 0.08), a, { outline: false });
    add(bag, box(0.27, 0.03, 0.03), c, { p: [0, 0, 0.18] });
    add(bag, box(0.27, 0.03, 0.03), c, { p: [0, 0, -0.18] });
    g.add(bag);
  },
  cup(g, c, a) {
    add(g, cyl(0.08, 0.06, 0.17), c, { p: [0, 0.085, 0] });
    add(g, cyl(0.086, 0.086, 0.016), a, { p: [0, 0.172, 0] });
  },
  shards(g, c, a) {
    [[0, 0, 0.2], [0.14, 0.08, 1.4], [-0.12, 0.07, 2.6]].forEach(([x, z, rot]) => {
      add(g, cyl(0.11, 0.11, 0.02, 3), c, { p: [x, 0.012, z], r: [0, rot, 0] });
      add(g, box(0.13, 0.024, 0.018), a, { p: [x + Math.cos(rot) * 0.03, 0.013, z - Math.sin(rot) * 0.03], r: [0, rot, 0], outline: false });
    });
  },
  butts(g, c, a) {
    [[0, 0, 0.3], [0.1, 0.07, 1.6], [-0.09, 0.06, 2.4], [0.04, -0.1, 4]].forEach(([x, z, rot]) => {
      const piece = new THREE.Group();
      piece.position.set(x, 0.02, z);
      piece.rotation.set(0, rot, H);
      add(piece, cyl(0.02, 0.02, 0.07, 10), c, { p: [0, 0.02, 0] });
      add(piece, cyl(0.021, 0.021, 0.04, 10), a, { p: [0, -0.035, 0] });
      g.add(piece);
    });
  },
  slipper(g, c, a) {
    add(g, cyl(0.1, 0.1, 0.035, 18), c, { p: [0, 0.018, 0], s: [0.65, 1, 1.6], r: [0, 0.3, 0] });
    add(g, arch(0.06, 0.016), a, { p: [0.02, 0.035, -0.05], r: [0, 0.3, 0] });
  },
  battery(g, c, a) {
    add(g, cyl(0.05, 0.05, 0.17), c, { p: [0, 0.085, 0] });
    add(g, cyl(0.051, 0.051, 0.06), a, { p: [0, 0.14, 0], outline: false });
    add(g, cyl(0.02, 0.02, 0.02), '#C0C7D1', { p: [0, 0.18, 0] });
  },
  tube(g, c, a) {
    add(g, cyl(0.032, 0.032, 0.32, 10), c, { p: [-0.2, 0.035, 0], r: [0, 0, H] });
    add(g, cyl(0.032, 0.032, 0.2, 10), c, { p: [0.15, 0.035, 0.03], r: [0, 0.25, H] });
    add(g, cyl(0.037, 0.037, 0.04, 10), a, { p: [-0.37, 0.035, 0], r: [0, 0, H] });
    add(g, cyl(0.037, 0.037, 0.04, 10), a, { p: [0.25, 0.035, 0.055], r: [0, 0.25, H] });
    add(g, cyl(0.03, 0.03, 0.01, 3), c, { p: [0.01, 0.006, 0.09], r: [0, 0.5, 0] });
  },
  paintCan(g, c, a) {
    add(g, cyl(0.1, 0.1, 0.15), c, { p: [0, 0.075, 0] });
    add(g, cyl(0.101, 0.101, 0.05), a, { p: [0, 0.125, 0], outline: false });
    add(g, cyl(0.1, 0.1, 0.012), a, { p: [0, 0.156, 0] });
    add(g, arch(0.1, 0.008), '#5B6B80', { p: [0, 0.156, 0] });
  },
  sprayBottle(g, c, a) {
    add(g, cyl(0.07, 0.075, 0.2), c, { p: [0, 0.1, 0] });
    add(g, cyl(0.076, 0.076, 0.06), '#FFFFFF', { p: [0, 0.1, 0], outline: false });
    add(g, cyl(0.03, 0.07, 0.05), c, { p: [0, 0.225, 0] });
    add(g, box(0.06, 0.06, 0.1), a, { p: [0, 0.28, 0.02] });
    add(g, box(0.025, 0.025, 0.04), a, { p: [0, 0.29, 0.085] });
  },
  phone(g, c, a) {
    add(g, box(0.13, 0.024, 0.24), c, { p: [0, 0.012, 0], r: [0, 0.4, 0] });
    add(g, box(0.105, 0.004, 0.19), a, { p: [0, 0.026, 0], r: [0, 0.4, 0], outline: false, emissive: a });
  },
  thermometer(g, c, a) {
    add(g, cyl(0.02, 0.02, 0.42, 10), c, { p: [0, 0.025, 0], r: [0, 0.4, H] });
    add(g, ball(0.034), a, { p: [-0.19, 0.03, 0.08] });
    add(g, cyl(0.007, 0.007, 0.3, 6), a, { p: [0.015, 0.045, -0.006], r: [0, 0.4, H], outline: false });
  },
  // Fallback so a typo in the data shows a box instead of crashing the level.
  box(g, c) {
    add(g, box(0.25, 0.2, 0.25), c, { p: [0, 0.1, 0] });
  }
};

/** Build the 3D object for an item (a THREE.Group). */
export function buildItemModel(item) {
  const group = new THREE.Group();
  const build = SHAPES[item.shape] || SHAPES.box;
  if (!SHAPES[item.shape]) console.warn(`[models] No shape "${item.shape}" for ${item.id}; using a box.`);
  build(group, item.color, item.accent || item.color);
  return group;
}
