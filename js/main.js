/**
 * main.js - starts EcoSort.
 *
 * Order matters:
 *  1. register our A-Frame components (imports below)
 *  2. load fonts (canvas signs need them) and the game content (API or /data)
 *  3. create the <a-scene> in code, so every component exists before any
 *     entity uses it
 *  4. build the village and bins, then hand over to the Game
 */
import './components/interactive.js';
import './components/bounds.js';
import './components/game-clock.js';
import './components/eco-bin.js';
import './components/trash-item.js';
import { CONFIG } from './config.js';
import { t } from './strings.js';
import { ui } from './ui.js';
import { api } from './api-client.js';
import { registerItems } from './items.js';
import { createVillage } from './village.js';
import { createInput } from './input.js';
import { Game } from './game.js';
import { BIN_IDS, binPosition } from './bins.js';

function attrs(node, map) {
  for (const [key, value] of Object.entries(map)) node.setAttribute(key, value);
  return node;
}

/** Canvas signs are drawn once, so make sure the fonts are ready first. */
async function loadFonts() {
  if (!document.fonts) return;
  const wanted = ['700 48px Fredoka', '600 32px Fredoka', '800 24px Nunito', '700 16px Nunito'];
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
  await Promise.race([Promise.all(wanted.map((f) => document.fonts.load(f))), timeout]);
}

function buildScene() {
  const scene = attrs(document.createElement('a-scene'), {
    renderer: 'antialias: true; colorManagement: true; maxCanvasWidth: 1920; maxCanvasHeight: 1200',
    'vr-mode-ui': 'enabled: false',
    'loading-screen': 'enabled: false',
    'device-orientation-permission-ui': 'enabled: false',
    background: 'color: #A9A595',
    fog: 'type: linear; color: #A9A595; near: 12; far: 38',
    'game-clock': ''
  });

  // The player: camera + mouse-drag look + WASD walking + walking limits.
  // Pointer lock is OFF so dragging works inside embedded frames too.
  // `bounds` is added after `wasd-controls` on purpose (see bounds.js).
  const player = attrs(document.createElement('a-entity'), {
    id: 'player',
    camera: 'fov: 72; near: 0.05; far: 120',
    position: `${CONFIG.spawn.x} ${CONFIG.playerHeight} ${CONFIG.spawn.z}`,
    'look-controls': 'pointerLockEnabled: false; magicWindowTrackingEnabled: false; touchEnabled: false',
    'wasd-controls': `acceleration: ${CONFIG.walkAcceleration}`,
    bounds: `half: 6; radius: ${CONFIG.playerRadius}`,
    cursor: 'rayOrigin: mouse; fuse: false',
    raycaster: 'objects: .interactive; far: 30; interval: 40'
  });
  player.appendChild(attrs(document.createElement('a-entity'), { id: 'hold-point', position: '0.3 -0.32 -0.85' }));
  scene.appendChild(player);

  scene.appendChild(attrs(document.createElement('a-entity'), { id: 'hemi-light', light: 'type: hemisphere; color: #FFFFFF; groundColor: #6F8A55; intensity: 2.2' }));
  scene.appendChild(attrs(document.createElement('a-entity'), { id: 'sun-light', light: 'type: directional; color: #FFF4DC; intensity: 2.4', position: '-6 12 8' }));

  // The four bins at the plaza sorting station.
  for (const binId of BIN_IDS) {
    const { x, z } = binPosition(binId);
    scene.appendChild(attrs(document.createElement('a-entity'), {
      id: `bin-${binId}`,
      position: `${x} 0 ${z}`,
      'eco-bin': `bin: ${binId}`,
      interactive: `kind: bin; ref: ${binId}`
    }));
  }

  document.getElementById('scene-root').appendChild(scene);
  return scene;
}

function whenLoaded(scene) {
  return scene.hasLoaded ? Promise.resolve() : new Promise((resolve) => scene.addEventListener('loaded', resolve, { once: true }));
}

async function boot() {
  ui.applyStaticText();
  if (!window.AFRAME) {
    ui.setLoadingText(t('app.loadFailed'));
    return;
  }
  try {
    const [, content] = await Promise.all([loadFonts(), api.loadContent()]);
    registerItems(content.items);

    const scene = buildScene();
    await whenLoaded(scene);
    const village = createVillage(scene);
    village.attachLights(
      document.getElementById('hemi-light').getObject3D('light'),
      document.getElementById('sun-light').getObject3D('light')
    );

    let game = null;
    const input = createInput({ onKey: (e) => game && game.onKey(e) });
    game = new Game({ sceneEl: scene, village, content, input });
    ui.hide('screen-loading');
    game.showTitle();

    // Test hooks for automated browser tests, only with ?debug in the URL.
    if (new URLSearchParams(location.search).has('debug')) exposeDebug(game, scene);
  } catch (err) {
    console.error('[boot] EcoSort failed to start:', err);
    ui.setLoadingText(t('app.loadFailed'));
  }
}

function exposeDebug(game, scene) {
  const THREE = AFRAME.THREE;
  window.EcoSortDebug = {
    game,
    /** Screen position (CSS pixels) of an entity, for clicking it in tests. */
    project(el) {
      const v = new THREE.Vector3();
      el.object3D.getWorldPosition(v);
      v.y += 0.15;
      v.project(scene.camera);
      const rect = scene.canvas.getBoundingClientRect();
      return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
    },
    /** Stand at (x, z) and look at a world point. */
    standAndLook(x, z, target) {
      const cam = game.camera;
      cam.object3D.position.set(x, 1.5, z);
      const dx = target.x - x;
      const dz = target.z - z;
      const dy = (target.y ?? 0.2) - 1.5;
      const look = cam.components['look-controls'];
      look.yawObject.rotation.y = Math.atan2(-dx, -dz);
      look.pitchObject.rotation.x = Math.atan2(dy, Math.hypot(dx, dz));
    }
  };
}

boot();
