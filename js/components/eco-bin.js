/**
 * eco-bin - one sorting bin: body, opening lid, front label and a sign board
 * with the bin name and examples (drawn on canvas, see signs.js).
 *
 *   <a-entity eco-bin="bin: biodegradable" interactive="kind: bin; ref: biodegradable">
 *
 * Reactions (called by the game):
 *   setAimed(true)  -> glows, grows ~10% and opens its lid (carried item aimed at it)
 *   showHint(ms)    -> pulses gold so the player can find the right bin
 */
import { BIN_STYLE } from '../bins.js';
import { drawBinSign, drawBinFront } from '../signs.js';

const THREE = AFRAME.THREE;
const INK = '#1B2B45';

function canvasMaterial(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // Basic (unlit) so the sign stays readable whatever the lighting is.
  return new THREE.MeshBasicMaterial({ map: texture, transparent: true });
}

function outlined(geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  const hull = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  hull.scale.setScalar(1.04);
  mesh.add(hull);
  return mesh;
}

AFRAME.registerComponent('eco-bin', {
  schema: { bin: { type: 'string' } },

  init() {
    const style = BIN_STYLE[this.data.bin];
    this.color = new THREE.Color(style.hex);
    this.gold = new THREE.Color('#FFD95A');

    const root = new THREE.Group();
    // Everything that grows when aimed lives in `body`; the sign stays put.
    this.body = new THREE.Group();
    root.add(this.body);

    this.bodyMaterial = new THREE.MeshToonMaterial({ color: style.hex, emissive: '#000000' });
    const shell = outlined(new THREE.BoxGeometry(0.95, 1.0, 0.8), this.bodyMaterial);
    shell.position.y = 0.5;
    this.body.add(shell);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.12, 0.82), new THREE.MeshToonMaterial({ color: style.dark }));
    band.position.y = 0.08;
    this.body.add(band);

    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), canvasMaterial(drawBinFront(this.data.bin)));
    front.position.set(0, 0.56, 0.402);
    this.body.add(front);

    // The lid turns around a hinge at its back edge.
    this.hinge = new THREE.Group();
    this.hinge.position.set(0, 1.0, -0.4);
    this.lidMaterial = new THREE.MeshToonMaterial({ color: style.dark, emissive: '#000000' });
    const lid = outlined(new THREE.BoxGeometry(1.0, 0.08, 0.84), this.lidMaterial);
    lid.position.set(0, 0.04, 0.42);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.08), new THREE.MeshToonMaterial({ color: INK }));
    handle.position.set(0, 0.1, 0.72);
    this.hinge.add(lid, handle);
    this.body.add(this.hinge);

    // Sign board on two posts behind the bin.
    const postMaterial = new THREE.MeshToonMaterial({ color: '#8A5A2E' });
    for (const x of [-0.5, 0.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 8), postMaterial);
      post.position.set(x, 1.2, -0.5);
      root.add(post);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.0), canvasMaterial(drawBinSign(this.data.bin)));
    sign.position.set(0, 1.95, -0.46);
    root.add(sign);

    // Soft shadow and the hint ring on the ground.
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.18, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    root.add(shadow);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: '#FFD95A' }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.03;
    this.ring.visible = false;
    root.add(this.ring);

    this.el.setObject3D('mesh', root);
    this.aimed = false;
    this.hintUntil = 0;
    this.lidAngle = 0;
    this.scale = 1;
  },

  setAimed(aimed) {
    this.aimed = aimed;
  },

  showHint(ms) {
    this.hintUntil = performance.now() + ms;
  },

  tick(time, delta) {
    const dt = Math.min(delta || 16, 50) / 1000;
    const hinting = performance.now() < this.hintUntil;
    const ease = 1 - Math.exp(-dt * 14); // smooth, frame-rate independent

    this.scale += ((this.aimed ? 1.1 : 1) - this.scale) * ease;
    this.body.scale.setScalar(this.scale);
    this.lidAngle += ((this.aimed ? -1.05 : 0) - this.lidAngle) * ease;
    this.hinge.rotation.x = this.lidAngle;

    let glow = 0;
    let glowColor = this.color;
    if (hinting) {
      glow = 0.45 + 0.35 * Math.sin(time / 120);
      glowColor = this.gold;
    } else if (this.aimed) {
      glow = 0.35;
    }
    this.bodyMaterial.emissive.copy(glowColor);
    this.bodyMaterial.emissiveIntensity = glow;
    this.lidMaterial.emissive.copy(glowColor);
    this.lidMaterial.emissiveIntensity = glow;
    this.ring.visible = hinting;
    if (hinting) this.ring.scale.setScalar(1 + 0.08 * Math.sin(time / 120));
  }
});
