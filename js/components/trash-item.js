/**
 * trash-item - a piece of trash lying in the village.
 *
 *   <a-entity trash-item="itemId: banana-peel" interactive="kind: item; ref: banana-peel">
 *
 * Lives in one of four modes:
 *   ground   - bobs gently over a gold ring so kids can spot it
 *   carried  - floats in front of the camera (attached to the hold point)
 *   dropping - flies into the chosen bin
 *   gone     - sorted and hidden
 */
import { itemRegistry } from '../items.js';
import { buildItemModel, MODEL_FILES } from '../models.js';

const THREE = AFRAME.THREE;
const ITEM_SCALE = 1.35;
const CARRY_SCALE = 0.75;

AFRAME.registerComponent('trash-item', {
  schema: { itemId: { type: 'string' } },

  init() {
    const item = itemRegistry.get(this.data.itemId);
    this.item = item;
    this.mode = 'ground';
    this.hovered = false;
    this.phase = Math.random() * Math.PI * 2;
    this.home = null; // remembered on first pickup, so "Put back" returns it exactly

    // `spin` holds the model so it can bob and turn without moving the entity.
    this.spin = new THREE.Group();
    this.spin.scale.setScalar(ITEM_SCALE);
    if (MODEL_FILES[item.id]) {
      // A real .glb was provided: let A-Frame's gltf-model load it.
      const child = document.createElement('a-entity');
      child.setAttribute('gltf-model', MODEL_FILES[item.id]);
      this.el.appendChild(child);
    } else {
      this.spin.add(buildItemModel(item));
    }
    this.el.setObject3D('mesh', this.spin);

    const marker = new THREE.Group();
    this.ringMaterial = new THREE.MeshBasicMaterial({ color: '#FFD95A' });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 6, 32), this.ringMaterial);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.02;
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.18, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    marker.add(this.ring, shadow);
    this.marker = marker;
    this.el.setObject3D('marker', marker);
  },

  setHover(on) {
    this.hovered = on;
  },

  /** Attach to the hold point in front of the camera. */
  carry(holdEl) {
    if (!this.home) this.home = this.el.object3D.position.clone();
    this.mode = 'carried';
    this.marker.visible = false;
    holdEl.object3D.add(this.el.object3D);
    this.el.object3D.position.set(0, 0, 0);
    this.el.object3D.rotation.set(0.35, 0, 0);
    this.spin.scale.setScalar(CARRY_SCALE);
    this.spin.position.y = 0;
  },

  /** Back to the exact spot where it was found. */
  putBack() {
    this.mode = 'ground';
    this.el.sceneEl.object3D.add(this.el.object3D);
    this.el.object3D.position.copy(this.home);
    this.el.object3D.rotation.set(0, 0, 0);
    this.spin.scale.setScalar(ITEM_SCALE);
    this.marker.visible = true;
  },

  /** Fly from the hands into the bin opening, then hide. */
  dropInto(targetWorld, onDone) {
    const obj = this.el.object3D;
    const start = new THREE.Vector3();
    obj.getWorldPosition(start);
    this.el.sceneEl.object3D.add(obj);
    obj.position.copy(start);
    obj.rotation.set(0, 0, 0);
    this.drop = { start, end: targetWorld.clone(), t: 0, onDone };
    this.mode = 'dropping';
  },

  tick(time, delta) {
    const dt = Math.min(delta || 16, 50) / 1000;
    if (this.mode === 'ground') {
      this.spin.position.y = 0.06 + Math.sin(time / 500 + this.phase) * 0.04;
      this.spin.rotation.y += dt * (this.hovered ? 2.2 : 0.6);
      const pulse = this.hovered ? 1.15 + 0.08 * Math.sin(time / 90) : 1;
      this.ring.scale.setScalar(pulse);
      this.ringMaterial.color.set(this.hovered ? '#19B6A6' : '#FFD95A');
    } else if (this.mode === 'carried') {
      this.spin.rotation.y += dt * 1.2;
    } else if (this.mode === 'dropping') {
      const d = this.drop;
      d.t = Math.min(1, d.t + dt / 0.35);
      const pos = this.el.object3D.position;
      pos.lerpVectors(d.start, d.end, d.t);
      pos.y += Math.sin(d.t * Math.PI) * 0.4; // little arc into the bin
      this.spin.scale.setScalar(CARRY_SCALE * (1 - d.t * 0.7));
      if (d.t >= 1) {
        this.mode = 'gone';
        this.el.object3D.visible = false;
        d.onDone();
      }
    }
  }
});
