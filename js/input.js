/**
 * input.js - mouse and keyboard helpers.
 *
 * The same mouse button both drags the view AND clicks things. A-Frame's
 * cursor fires "click" even after a drag, so we measure how far the mouse
 * moved while the button was down: more than a few pixels means "I was
 * looking around", and the click is ignored.
 */
const DRAG_PIXELS = 6;

export function createInput({ onKey }) {
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let dragged = false;

  // A-Frame's cursor re-emits its own "mousedown"/"mouseup" CustomEvents that
  // bubble up to window WITHOUT mouse coordinates. Only real mouse events may
  // reset or update the drag tracking, or a drag could count as a click.
  const isRealMouse = (e) => e instanceof MouseEvent;

  window.addEventListener('mousedown', (e) => {
    if (!isRealMouse(e)) return;
    downX = e.clientX;
    downY = e.clientY;
    dragged = false;
  }, true); // capture phase: runs before A-Frame's own handlers

  window.addEventListener('mousemove', (e) => {
    if (!isRealMouse(e)) return;
    lastX = e.clientX;
    lastY = e.clientY;
    if ((e.buttons & 1) && Math.hypot(lastX - downX, lastY - downY) > DRAG_PIXELS) dragged = true;
  }, true);

  window.addEventListener('keydown', (e) => {
    // Typing a nickname must not trigger game keys.
    const target = e.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    onKey(e);
  });

  return {
    wasDrag: () => dragged,
    mouse: () => ({ x: lastX, y: lastY })
  };
}
