/**
 * village.js - builds Barangay Bagong Sibol and makes it look cleaner as
 * the player sorts correctly.
 *
 * Layout (top view, meters, north = -z). Each level opens a bigger square
 * around the same center: Level 1 = 12 m wide, Level 2 = 20 m, Level 3 = 28 m.
 *   Level 1  home yard: your house, garden, the sorting station (plaza)
 *   Level 2  sari-sari store (east), market stalls (south), river bank (north)
 *   Level 3  creek + footbridge, barangay hall (west), more houses, far bank
 *
 * The big static scenery uses A-Frame primitives (<a-box>, <a-cone>...).
 * Things built many times (fence posts, flowers, trash bags) use plain
 * three.js groups to keep the page light.
 */
import { CONFIG } from './config.js';
import { STATION, BIN_IDS } from './bins.js';
import { drawTextSign } from './signs.js';
import { t } from './strings.js';

const THREE = AFRAME.THREE;
const INK = '#1B2B45';

// ---------------------------------------------------------------- layout data

const HOUSES = [
  { x: -3.6, z: -4.4, w: 3.4, d: 2.6, h: 2.4, wall: '#F6C177', roof: '#D9534F' },   // your home (L1)
  { x: -8.0, z: 3.2, w: 2.8, d: 2.6, h: 2.3, wall: '#9AD0EC', roof: '#2F80ED' },    // neighbor (L2)
  { x: -11.6, z: -4.2, w: 3.8, d: 3.6, h: 3.0, wall: '#FFF3C4', roof: '#19B6A6', sign: 'hall' }, // hall (L3)
  { x: -8.5, z: 12.1, w: 3.0, d: 2.4, h: 2.3, wall: '#F7A8B8', roof: '#8E5BD6' },   // south (L3)
  { x: 8.5, z: 12.1, w: 3.0, d: 2.4, h: 2.3, wall: '#B8E0A8', roof: '#E07A3F' },    // south (L3)
  { x: 12.0, z: 3.2, w: 2.6, d: 3.0, h: 2.3, wall: '#FFE0A3', roof: '#D9534F' }     // east (L3)
];
const STORE = { x: 7.8, z: -1.6, w: 3.0, d: 2.4, h: 2.5, wall: '#FFB347', roof: '#3BB273' };
const STALLS = [
  { x: 2.6, z: 7.3, canopy: '#19B6A6' },
  { x: 5.1, z: 7.3, canopy: '#FF7A59' },
  { x: 7.6, z: 7.3, canopy: '#FFD95A' }
];
const TREES = [
  [4.3, -3.9], [-4.7, 3.9],                                      // L1
  [-7.5, -6.6], [-3.2, -8.4], [6.2, -7.6], [9.2, 4.6], [-8.6, 8.4], // L2
  [-12.6, -9.4], [12.6, -9.1], [-13.0, 8.0], [13.0, 8.2], [-3.8, 12.9], [3.6, 13.0], // L3
  [-6.0, -13.3], [6.2, -13.3], [11.2, -13.3], [-11.0, -13.4]     // far bank
];
const ROCKS = [[-5.6, -9.2], [2.6, -9.4], [7.6, -9.0], [-13.0, 1.0], [13.2, -5.6], [4.6, 2.6]];
const REEDS = [[-1.8, -9.6], [4.8, -9.6], [-8.2, -9.4], [9.0, -9.7]];
const CREEK = { minZ: -12.6, maxZ: -11.0, halfWidth: 16, bridgeHalf: 0.8 };
const ROAD = { z: 9.1, width: 1.6 };
const TRUCK = { startX: 24, stopX: 3, seconds: 3.6, wheelRadius: 0.38 };

// Trash bag piles: each disappears once the village is clean enough.
// Thresholds follow the cleanliness stages (L1 0-0.4, L2 0.4-0.7, L3 0.7-1).
const PILES = [
  { x: -5.3, z: -2.6, at: 0.1 }, { x: 2.6, z: -4.9, at: 0.22 }, { x: -1.9, z: 4.8, at: 0.34 },
  { x: 6.3, z: 0.6, at: 0.48 }, { x: -6.4, z: -8.6, at: 0.58 }, { x: 9.4, z: 8.4, at: 0.66 },
  { x: -10.6, z: -1.4, at: 0.76 }, { x: 11.4, z: 6.0, at: 0.86 }, { x: -2.6, z: -13.4, at: 0.95 }
];

// Dirty -> clean colors for the whole scene.
const SKY = ['#A9A595', '#8FD3FF'];
const GROUND = ['#8E8A62', '#7CCB5E'];
const WATER = ['#6B6A3A', '#3FB8E8'];
const GRIME = new THREE.Color('#7D7468');

// ------------------------------------------------------------------- helpers

function el(parent, tag, attrs = {}) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.appendChild(node);
  return node;
}

const mat = (color) => `color: ${color}; roughness: 1; metalness: 0; flatShading: true`;

function signMesh(canvas, width, height) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true }));
}

function lerpHex(a, b, k) {
  return new THREE.Color(a).lerp(new THREE.Color(b), k);
}

// ------------------------------------------------------------------- village

export function createVillage(sceneEl) {
  const tintables = [];   // { el, clean: THREE.Color }
  const obstacles = [];   // solid for the player
  const scatterAvoid = []; // extra spots items should not land on
  const root = el(sceneEl, 'a-entity', { id: 'village' });

  const tint = (node, color) => tintables.push({ el: node, clean: new THREE.Color(color) });

  // Ground, plaza, road, creek
  const ground = el(root, 'a-plane', { width: 70, height: 70, rotation: '-90 0 0', material: mat(GROUND[1]) });
  el(root, 'a-plane', { width: 7.2, height: 2.8, rotation: '-90 0 0', position: `0 0.01 ${STATION.z}`, material: mat('#D8D2C0') });
  const road = el(root, 'a-plane', { width: 34, height: ROAD.width, rotation: '-90 0 0', position: `0 0.012 ${ROAD.z}`, material: mat('#8E96A3') });
  tint(road, '#8E96A3');
  for (let x = -15; x <= 15; x += 2.5) {
    el(root, 'a-plane', { width: 1.1, height: 0.12, rotation: '-90 0 0', position: `${x} 0.016 ${ROAD.z}`, material: mat('#FFF9E8') });
  }
  const creekZ = (CREEK.minZ + CREEK.maxZ) / 2;
  const water = el(root, 'a-plane', {
    width: CREEK.halfWidth * 2, height: CREEK.maxZ - CREEK.minZ, rotation: '-90 0 0',
    position: `0 0.02 ${creekZ}`, material: mat(WATER[1])
  });
  obstacles.push(
    { type: 'box', minX: -CREEK.halfWidth, maxX: -CREEK.bridgeHalf, minZ: CREEK.minZ, maxZ: CREEK.maxZ },
    { type: 'box', minX: CREEK.bridgeHalf, maxX: CREEK.halfWidth, minZ: CREEK.minZ, maxZ: CREEK.maxZ }
  );
  // Footbridge
  el(root, 'a-box', { width: 1.7, height: 0.12, depth: 2.6, position: `0 0.1 ${creekZ}`, material: mat('#B07A45') });
  for (const x of [-0.85, 0.85]) {
    el(root, 'a-box', { width: 0.08, height: 0.5, depth: 2.6, position: `${x} 0.4 ${creekZ}`, material: mat('#8A5A2E') });
  }

  // Houses (the hall gets a sign)
  for (const h of [...HOUSES, STORE]) {
    const wall = el(root, 'a-box', { width: h.w, height: h.h, depth: h.d, position: `${h.x} ${h.h / 2} ${h.z}`, material: mat(h.wall) });
    tint(wall, h.wall);
    // A 4-sided cone makes a simple pyramid roof.
    const roof = el(root, 'a-cone', {
      'radius-bottom': Math.max(h.w, h.d) * 0.78, 'radius-top': 0.05, height: 1.3, 'segments-radial': 4,
      position: `${h.x} ${h.h + 0.65} ${h.z}`, rotation: '0 45 0', scale: `${h.w / Math.max(h.w, h.d)} 1 ${h.d / Math.max(h.w, h.d)}`,
      material: mat(h.roof)
    });
    tint(roof, h.roof);
    // Door and window face the plaza (whichever side points to the center).
    const faceX = Math.abs(h.x) > Math.abs(h.z);
    const sx = faceX ? -Math.sign(h.x) : 0;
    const sz = faceX ? 0 : -Math.sign(h.z);
    const doorPos = faceX ? `${h.x + sx * (h.w / 2 + 0.01)} 0.75 ${h.z}` : `${h.x} 0.75 ${h.z + sz * (h.d / 2 + 0.01)}`;
    el(root, 'a-box', { width: faceX ? 0.04 : 0.8, height: 1.5, depth: faceX ? 0.8 : 0.04, position: doorPos, material: mat('#8A5A2E') });
    const winOffset = 0.9;
    const winPos = faceX ? `${h.x + sx * (h.w / 2 + 0.01)} 1.45 ${h.z + winOffset}` : `${h.x + winOffset} 1.45 ${h.z + sz * (h.d / 2 + 0.01)}`;
    el(root, 'a-box', { width: faceX ? 0.04 : 0.7, height: 0.6, depth: faceX ? 0.7 : 0.04, position: winPos, material: mat('#BFE7FF') });
    obstacles.push({ type: 'box', minX: h.x - h.w / 2, maxX: h.x + h.w / 2, minZ: h.z - h.d / 2, maxZ: h.z + h.d / 2 });
    if (h.sign === 'hall') {
      const sign = el(root, 'a-entity', { position: `${h.x + h.w / 2 + 0.03} ${h.h - 0.35} ${h.z}`, rotation: '0 90 0' });
      sign.setObject3D('mesh', signMesh(drawTextSign(t('signs.hall'), { bg: '#FFF9E8' }), 2.4, 0.6));
    }
  }

  // Sari-sari store: awning, counter and painted sign facing the plaza (west)
  el(root, 'a-box', { width: 0.9, height: 0.06, depth: 2.6, position: `${STORE.x - STORE.w / 2 - 0.4} 2.0 ${STORE.z}`, rotation: '0 0 -15', material: mat('#FF7A59') });
  el(root, 'a-box', { width: 0.5, height: 0.9, depth: 1.8, position: `${STORE.x - STORE.w / 2 - 0.2} 0.45 ${STORE.z}`, material: mat('#8A5A2E') });
  const storeSign = el(root, 'a-entity', { position: `${STORE.x - STORE.w / 2 - 0.03} 2.35 ${STORE.z}`, rotation: '0 -90 0' });
  storeSign.setObject3D('mesh', signMesh(drawTextSign(t('signs.store')), 2.2, 0.55));
  obstacles.push({ type: 'box', minX: STORE.x - STORE.w / 2 - 0.5, maxX: STORE.x - STORE.w / 2, minZ: STORE.z - 0.9, maxZ: STORE.z + 0.9 });

  // Market stalls
  for (const s of STALLS) {
    el(root, 'a-box', { width: 2.0, height: 0.85, depth: 1.0, position: `${s.x} 0.425 ${s.z}`, material: mat('#B07A45') });
    for (const [dx, dz] of [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.45], [0.95, 0.45]]) {
      el(root, 'a-cylinder', { radius: 0.04, height: 2.1, position: `${s.x + dx} 1.05 ${s.z + dz}`, material: mat('#8A5A2E') });
    }
    const canopy = el(root, 'a-box', { width: 2.3, height: 0.08, depth: 1.4, position: `${s.x} 2.15 ${s.z}`, rotation: '-8 0 0', material: mat(s.canopy) });
    tint(canopy, s.canopy);
    obstacles.push({ type: 'box', minX: s.x - 1.0, maxX: s.x + 1.0, minZ: s.z - 0.5, maxZ: s.z + 0.5 });
  }

  // Trees, rocks, reeds
  for (const [x, z] of TREES) {
    el(root, 'a-cylinder', { radius: 0.18, height: 1.2, 'segments-radial': 6, position: `${x} 0.6 ${z}`, material: mat('#8A5A2E') });
    const crown1 = el(root, 'a-cone', { 'radius-bottom': 1.0, 'radius-top': 0.2, height: 1.4, 'segments-radial': 7, position: `${x} 1.7 ${z}`, material: mat('#3E9E4F') });
    const crown2 = el(root, 'a-cone', { 'radius-bottom': 0.7, 'radius-top': 0.05, height: 1.1, 'segments-radial': 7, position: `${x} 2.5 ${z}`, material: mat('#58B95F') });
    tint(crown1, '#3E9E4F');
    tint(crown2, '#58B95F');
    obstacles.push({ type: 'circle', x, z, r: 0.45 });
  }
  for (const [x, z] of ROCKS) {
    el(root, 'a-dodecahedron', { radius: 0.45, position: `${x} 0.2 ${z}`, scale: '1 0.6 0.9', material: mat('#9AA3AD') });
    obstacles.push({ type: 'circle', x, z, r: 0.45 });
  }
  for (const [x, z] of REEDS) {
    for (let i = 0; i < 5; i += 1) {
      el(root, 'a-cylinder', { radius: 0.025, height: 0.9 + (i % 3) * 0.2, position: `${x + (i - 2) * 0.12} 0.5 ${z + (i % 2) * 0.1}`, rotation: `${(i - 2) * 6} 0 ${(i - 2) * 5}`, material: mat('#5D9E3E') });
    }
  }

  // Home garden plot and water drum (Level 1 details)
  el(root, 'a-box', { width: 1.8, height: 0.18, depth: 1.1, position: '3.9 0.09 1.0', material: mat('#7A5530') });
  for (let i = 0; i < 4; i += 1) el(root, 'a-sphere', { radius: 0.14, position: `${3.3 + i * 0.4} 0.3 1.0`, material: mat('#58B95F') });
  obstacles.push({ type: 'box', minX: 3.0, maxX: 4.8, minZ: 0.45, maxZ: 1.55 });
  el(root, 'a-cylinder', { radius: 0.35, height: 0.9, position: '-1.4 0.45 -4.5', material: mat('#2F80ED') });
  obstacles.push({ type: 'circle', x: -1.4, z: -4.5, r: 0.35 });

  // Welcome board by the road: the story's rule in the world itself
  const board = el(root, 'a-entity', { position: '-3.2 0 7.9' });
  el(board, 'a-cylinder', { radius: 0.05, height: 1.9, position: '-1.1 0.95 -0.05', material: mat('#8A5A2E') });
  el(board, 'a-cylinder', { radius: 0.05, height: 1.9, position: '1.1 0.95 -0.05', material: mat('#8A5A2E') });
  const boardFace = el(board, 'a-entity', { position: '0 1.55 0', rotation: '0 180 0' });
  boardFace.setObject3D('mesh', signMesh(drawTextSign(t('signs.welcome'), { bg: '#FFF9E8', width: 768, height: 160 }), 2.6, 0.54));
  const ruleFace = el(board, 'a-entity', { position: '0 1.0 0', rotation: '0 180 0' });
  ruleFace.setObject3D('mesh', signMesh(drawTextSign(t('signs.rule'), { bg: '#FFD95A', width: 768, height: 140 }), 2.4, 0.44));
  obstacles.push({ type: 'box', minX: -4.4, maxX: -2.0, minZ: 7.8, maxZ: 8.0 });

  // Sorting station: solid for the player, and items never spawn near it
  const stationBox = {
    type: 'box', minX: STATION.xs[0] - STATION.width / 2 - 0.1, maxX: STATION.xs[STATION.xs.length - 1] + STATION.width / 2 + 0.1,
    minZ: STATION.z - STATION.depth / 2 - 0.2, maxZ: STATION.z + STATION.depth / 2
  };
  obstacles.push(stationBox);
  scatterAvoid.push({ ...stationBox, minX: stationBox.minX - 1, maxX: stationBox.maxX + 1, minZ: stationBox.minZ - 0.6, maxZ: stationBox.maxZ + 1.2 });

  // Trash bag piles (three.js groups)
  const pileObjects = PILES.map((p) => {
    const holder = el(root, 'a-entity', { position: `${p.x} 0 ${p.z}` });
    holder.setObject3D('mesh', buildPile());
    scatterAvoid.push({ type: 'circle', x: p.x, z: p.z, r: 0.6 });
    return { ...p, holder, scale: 1 };
  });

  // Flowers appear as the village gets cleaner
  const flowerRoot = el(root, 'a-entity', { id: 'flowers' });
  const flowerGroup = new THREE.Group();
  flowerRoot.setObject3D('mesh', flowerGroup);
  const flowers = [];

  // Zone fence for the current level
  const fenceRoot = el(root, 'a-entity', { id: 'zone-fence' });

  // The garbage truck (hidden until the Village Hero ending)
  const truckRoot = el(root, 'a-entity', { id: 'garbage-truck', position: `${TRUCK.startX} 0 ${ROAD.z}` });
  const truck = buildTruck(t('signs.truck'));
  truckRoot.setObject3D('mesh', truck.group);
  truckRoot.object3D.visible = false;
  let drive = null;

  // ------------------------------------------------------- cleanliness look
  let shown = 1;   // what the scene currently shows (0 dirty .. 1 clean)
  let target = 0;
  let hemi = null;
  let sun = null;

  function apply(k) {
    const sky = lerpHex(SKY[0], SKY[1], k);
    // Change the background color in place (cheaper than setAttribute every frame).
    if (sceneEl.object3D.background && sceneEl.object3D.background.isColor) sceneEl.object3D.background.copy(sky);
    else sceneEl.setAttribute('background', 'color', `#${sky.getHexString()}`);
    if (sceneEl.object3D.fog) {
      sceneEl.object3D.fog.color.copy(sky);
      sceneEl.object3D.fog.near = 12 + k * 18;
      sceneEl.object3D.fog.far = 38 + k * 40;
    }
    setMeshColor(ground, lerpHex(GROUND[0], GROUND[1], k));
    setMeshColor(water, lerpHex(WATER[0], WATER[1], k));
    for (const item of tintables) {
      setMeshColor(item.el, item.clean.clone().lerp(GRIME, 0.5 * (1 - k)));
    }
    if (hemi) hemi.intensity = 1.6 + k * 0.9;
    if (sun) sun.intensity = 1.6 + k * 1.2;
  }

  function setMeshColor(node, color) {
    const mesh = node.getObject3D('mesh');
    if (mesh && mesh.material && mesh.material.color) mesh.material.color.copy(color);
  }

  return {
    obstacles,
    scatterAvoid: [...obstacles, ...scatterAvoid],

    attachLights(hemiLight, sunLight) {
      hemi = hemiLight;
      sun = sunLight;
    },

    /** 0 = buried in trash, 1 = sparkling clean. Animates smoothly. */
    setCleanliness(value, { instant = false } = {}) {
      target = Math.max(0, Math.min(1, value));
      if (instant) {
        shown = target;
        apply(shown);
        for (const pile of pileObjects) {
          pile.scale = shown >= pile.at ? 0 : 1;
          pile.holder.object3D.scale.setScalar(pile.scale);
          pile.holder.object3D.visible = pile.scale > 0.01;
        }
      }
    },

    /** Pop flowers in random free spots inside the given square. */
    addFlowers(count, half) {
      const colors = ['#FF7AB6', '#FFD95A', '#FFFFFF', '#FF7A59', '#B98CFF'];
      for (let i = 0; i < count; i += 1) {
        for (let tries = 0; tries < 40; tries += 1) {
          const x = (Math.random() * 2 - 1) * (half - 0.5);
          const z = (Math.random() * 2 - 1) * (half - 0.5);
          const blocked = this.scatterAvoid.some((o) => (o.type === 'circle'
            ? Math.hypot(x - o.x, z - o.z) < o.r + 0.3
            : x > o.minX - 0.3 && x < o.maxX + 0.3 && z > o.minZ - 0.3 && z < o.maxZ + 0.3));
          if (blocked || Math.hypot(x - CONFIG.spawn.x, z - CONFIG.spawn.z) < 1) continue;
          const flower = buildFlower(colors[Math.floor(Math.random() * colors.length)]);
          flower.position.set(x, 0, z);
          flower.scale.setScalar(0.01);
          flowerGroup.add(flower);
          flowers.push({ obj: flower, grow: 0 });
          break;
        }
      }
    },

    clearFlowers() {
      for (const f of flowers) flowerGroup.remove(f.obj);
      flowers.length = 0;
    },

    /** Fence posts and a gold rope marking the edge of this level's zone. */
    buildFence(half) {
      const group = new THREE.Group();
      const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.9, 6);
      const postMat = new THREE.MeshToonMaterial({ color: '#8A5A2E' });
      const ropeMat = new THREE.MeshToonMaterial({ color: '#FFD95A' });
      const edge = half + 0.15;
      const step = 2;
      for (let s = -edge; s < edge - 0.01; s += step) {
        for (const [ax, az, horizontal] of [[s, -edge, true], [s, edge, true], [-edge, s, false], [edge, s, false]]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(ax, 0.45, az);
          group.add(post);
          const len = Math.min(step, edge - s);
          const rope = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? len : 0.04, 0.05, horizontal ? 0.04 : len), ropeMat);
          rope.position.set(horizontal ? ax + len / 2 : ax, 0.75, horizontal ? az : az + len / 2);
          group.add(rope);
        }
      }
      fenceRoot.setObject3D('mesh', group);
    },

    hideFence() {
      fenceRoot.setObject3D('mesh', new THREE.Group());
    },

    /**
     * Village Hero ending: the truck drives in along the road and stops
     * in front of the plaza. onArrive runs once when it has stopped.
     */
    driveTruck(onArrive) {
      truckRoot.object3D.visible = true;
      truckRoot.object3D.position.set(TRUCK.startX, 0, ROAD.z);
      drive = { t: 0, onArrive };
    },

    hideTruck() {
      drive = null;
      truckRoot.object3D.visible = false;
    },

    tick(dtMs) {
      const dt = dtMs / 1000;
      if (drive) {
        const before = truckRoot.object3D.position.x;
        drive.t = Math.min(1, drive.t + dt / TRUCK.seconds);
        const eased = 1 - (1 - drive.t) ** 3; // slows down smoothly as it parks
        const x = TRUCK.startX + (TRUCK.stopX - TRUCK.startX) * eased;
        truckRoot.object3D.position.x = x;
        for (const wheel of truck.wheels) wheel.rotation.z += (before - x) / TRUCK.wheelRadius;
        if (drive.t >= 1) {
          const done = drive.onArrive;
          drive = null;
          if (done) done();
        }
      }
      if (Math.abs(target - shown) > 0.001) {
        shown += (target - shown) * (1 - Math.exp(-dt * 2.5));
        apply(shown);
      }
      for (const pile of pileObjects) {
        const goal = shown >= pile.at ? 0 : 1;
        if (Math.abs(goal - pile.scale) > 0.001) {
          pile.scale += (goal - pile.scale) * (1 - Math.exp(-dt * 4));
          pile.holder.object3D.scale.setScalar(Math.max(pile.scale, 0.001));
          pile.holder.object3D.visible = pile.scale > 0.01;
        }
      }
      for (const f of flowers) {
        if (f.grow < 1) {
          f.grow = Math.min(1, f.grow + dt * 2.5);
          const k = f.grow;
          // A little overshoot ("pop") before settling at full size.
          f.obj.scale.setScalar(Math.max(0.01, k < 0.7 ? k * 1.5 : 1.05 - (k - 0.7) * 0.17));
        }
      }
    }
  };
}

// ------------------------------------------------------------ small builders

function outlinedMesh(geometry, color) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshToonMaterial({ color }));
  const hull = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  hull.scale.setScalar(1.08);
  mesh.add(hull);
  return mesh;
}

/**
 * A friendly garbage truck: teal cab and a cargo box with four colored
 * panels (green, blue, black, red), one compartment per bin. It faces -x,
 * the way it drives along the road.
 */
function buildTruck(label) {
  const group = new THREE.Group();
  const wheels = [];
  const cab = outlinedMesh(new THREE.BoxGeometry(1.5, 1.4, 1.7), '#19B6A6');
  cab.position.set(-1.9, 1.05, 0);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 1.4), new THREE.MeshToonMaterial({ color: '#BFE7FF' }));
  windshield.position.set(-2.66, 1.35, 0);
  const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 1.72), new THREE.MeshToonMaterial({ color: '#BFE7FF' }));
  sideWindow.position.set(-1.85, 1.38, 0);
  const cargo = outlinedMesh(new THREE.BoxGeometry(3.4, 1.9, 1.9), '#FFF9E8');
  cargo.position.set(0.6, 1.3, 0);
  group.add(cab, windshield, sideWindow, cargo);

  // Four compartments, shown as colored panels on both sides.
  ['#3BB273', '#2F80ED', '#3A3F4B', '#E5484D'].forEach((color, i) => {
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.8, 0.04), new THREE.MeshToonMaterial({ color }));
      panel.position.set(-0.6 + i * 0.8, 0.95, side * 0.97);
      group.add(panel);
    }
  });
  for (const side of [-1, 1]) {
    const sign = signMesh(drawTextSign(label, { bg: '#FFD95A', width: 640, height: 120 }), 2.9, 0.54);
    sign.position.set(0.6, 1.83, side * 0.975);
    if (side < 0) sign.rotation.y = Math.PI;
    group.add(sign);
  }

  const wheelGeo = new THREE.CylinderGeometry(TRUCK.wheelRadius, TRUCK.wheelRadius, 0.3, 14);
  for (const x of [-1.9, 1.5]) {
    for (const z of [-0.9, 0.9]) {
      const wheel = new THREE.Group(); // spins around z (the axle)
      const tire = outlinedMesh(wheelGeo, '#2B3445');
      tire.rotation.x = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 8), new THREE.MeshToonMaterial({ color: '#C0C7D1' }));
      hub.rotation.x = Math.PI / 2;
      wheel.add(tire, hub);
      wheel.position.set(x, TRUCK.wheelRadius, z);
      wheels.push(wheel);
      group.add(wheel);
    }
  }
  for (const z of [-0.55, 0.55]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.3), new THREE.MeshBasicMaterial({ color: '#FFD95A' }));
    lamp.position.set(-2.67, 0.65, z);
    group.add(lamp);
  }
  return { group, wheels };
}

function buildPile() {
  const group = new THREE.Group();
  const bag = new THREE.SphereGeometry(0.32, 10, 8);
  const knot = new THREE.ConeGeometry(0.08, 0.16, 6);
  [[0, 0, '#3A3F4B'], [0.42, 0.12, '#5B6B80'], [-0.3, 0.3, '#2B3445'], [0.1, 0.4, '#4A5568']].forEach(([x, z, color], i) => {
    const b = outlinedMesh(bag, color);
    b.position.set(x, 0.26, z);
    b.scale.set(1, 0.85 + (i % 2) * 0.1, 1);
    const k = new THREE.Mesh(knot, new THREE.MeshToonMaterial({ color }));
    k.position.y = 0.32;
    b.add(k);
    group.add(b);
  });
  return group;
}

const flowerStem = new THREE.CylinderGeometry(0.015, 0.015, 0.3, 5);
const flowerHead = new THREE.SphereGeometry(0.07, 8, 6);
const flowerStemMat = new THREE.MeshToonMaterial({ color: '#3E9E4F' });
const flowerCenterMat = new THREE.MeshToonMaterial({ color: '#FFD95A' });

function buildFlower(color) {
  const group = new THREE.Group();
  const stem = new THREE.Mesh(flowerStem, flowerStemMat);
  stem.position.y = 0.15;
  const head = new THREE.Mesh(flowerHead, new THREE.MeshToonMaterial({ color }));
  head.position.y = 0.32;
  head.scale.set(1.3, 0.6, 1.3);
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), flowerCenterMat);
  center.position.y = 0.36;
  group.add(stem, head, center);
  return group;
}

export { BIN_IDS };
