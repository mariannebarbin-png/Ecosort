/**
 * game-clock - hands A-Frame's per-frame tick to the game logic.
 * Put on <a-scene>. Using A-Frame's own loop (instead of setInterval) means
 * the game clock stops automatically when the browser tab is hidden.
 */
let handler = null;

export function setClockHandler(fn) {
  handler = fn;
}

AFRAME.registerComponent('game-clock', {
  tick(time, delta) {
    // Clamp long frames (e.g. after a tab switch) so timers never jump.
    if (handler) handler(Math.min(delta || 0, 100), time);
  }
});
