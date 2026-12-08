/**
 * bus.js - a tiny event bus.
 * A-Frame components (3D side) announce things like "this item was clicked"
 * and the game logic listens. This keeps the components dumb and reusable:
 * they never need to import the game.
 */
const target = new EventTarget();

export function emit(type, detail = {}) {
  target.dispatchEvent(new CustomEvent(type, { detail }));
}

export function on(type, handler) {
  const listener = (event) => handler(event.detail);
  target.addEventListener(type, listener);
  return () => target.removeEventListener(type, listener);
}
