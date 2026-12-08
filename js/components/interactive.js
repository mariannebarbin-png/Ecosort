/**
 * interactive - makes an entity hoverable/clickable by the mouse cursor and
 * reports what happened on the event bus. The game decides what it means.
 *
 *   <a-entity interactive="kind: item; ref: banana-peel">
 *
 * The cursor's raycaster only tests entities with the "interactive" class,
 * so houses and trees never block or steal clicks.
 */
import { emit } from '../bus.js';

AFRAME.registerComponent('interactive', {
  schema: {
    kind: { type: 'string' },   // 'item' | 'bin'
    ref: { type: 'string' }     // item id or bin id
  },

  init() {
    this.onEnter = () => emit('pointer', { action: 'enter', kind: this.data.kind, ref: this.data.ref, el: this.el });
    this.onLeave = () => emit('pointer', { action: 'leave', kind: this.data.kind, ref: this.data.ref, el: this.el });
    this.onClick = () => emit('pointer', { action: 'click', kind: this.data.kind, ref: this.data.ref, el: this.el });
    this.el.classList.add('interactive');
    this.el.addEventListener('mouseenter', this.onEnter);
    this.el.addEventListener('mouseleave', this.onLeave);
    this.el.addEventListener('click', this.onClick);
  },

  remove() {
    this.el.classList.remove('interactive');
    this.el.removeEventListener('mouseenter', this.onEnter);
    this.el.removeEventListener('mouseleave', this.onLeave);
    this.el.removeEventListener('click', this.onClick);
  }
});
