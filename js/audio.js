/**
 * audio.js - sound effects made in code with the Web Audio API.
 *
 * Why no sound files: nothing to download, nothing to license, and it works
 * offline. Each effect is a few short beeps shaped by an envelope.
 *
 * Browsers only allow sound after the player clicks or presses a key, so
 * unlock() is called on the first gesture; before that, play() stays silent.
 */
const VOLUME = 0.35;

let ctx = null;
let master = null;
let enabled = true;

/** One note: a tone that fades in quickly and fades out (no clicks). */
function tone(start, { freq, to, dur, type = 'sine', vol = 0.8, attack = 0.01 }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + dur);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

/** Several notes one after another (a little tune). */
function tune(start, freqs, { gap = 0.09, dur = 0.18, type = 'triangle', vol = 0.7 } = {}) {
  freqs.forEach((freq, i) => tone(start + i * gap, { freq, dur, type, vol }));
}

// Notes in Hz: C5 523, E5 659, G5 784, C6 1047.
const SOUNDS = {
  pickup: (t) => tone(t, { freq: 420, to: 720, dur: 0.12, vol: 0.6 }),
  putBack: (t) => tone(t, { freq: 620, to: 380, dur: 0.14, vol: 0.45 }),
  aim: (t) => tone(t, { freq: 880, dur: 0.06, type: 'triangle', vol: 0.2 }),
  correct: (t) => tune(t, [523, 659, 784], { gap: 0.08, dur: 0.22 }),
  wrong: (t) => tone(t, { freq: 260, to: 170, dur: 0.28, type: 'triangle', vol: 0.6 }),
  heart: (t) => tone(t, { freq: 150, to: 90, dur: 0.32, vol: 0.9 }),
  hint: (t) => tune(t, [1047, 1319, 1568, 2093], { gap: 0.05, dur: 0.12, type: 'sine', vol: 0.35 }),
  pass: (t) => tune(t, [523, 659, 784, 1047], { gap: 0.12, dur: 0.3 }),
  fail: (t) => tune(t, [440, 392, 330], { gap: 0.16, dur: 0.3, vol: 0.45 }),
  tick: (t) => tone(t, { freq: 1200, dur: 0.04, type: 'square', vol: 0.12 }),
  edge: (t) => tone(t, { freq: 210, dur: 0.09, vol: 0.35 }),
  click: (t) => tone(t, { freq: 700, dur: 0.04, vol: 0.18 }),
  horn: (t) => {
    // Two short "beep beep" honks, two notes each, like a real truck horn.
    for (const delay of [0, 0.36]) {
      tone(t + delay, { freq: 330, dur: 0.28, type: 'square', vol: 0.3 });
      tone(t + delay, { freq: 415, dur: 0.28, type: 'square', vol: 0.25 });
    }
  },
  hero: (t) => tune(t, [523, 659, 784, 1047, 784, 1047], { gap: 0.13, dur: 0.32 })
};

export const audio = {
  /** Create/resume the audio engine. Call from a click or key press. */
  unlock() {
    try {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return; // very old browser: play silently
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = enabled ? VOLUME : 0;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      ctx = null; // audio blocked: the game simply stays quiet
    }
  },

  setEnabled(on) {
    enabled = on;
    if (master) master.gain.value = on ? VOLUME : 0;
  },

  isEnabled() {
    return enabled;
  },

  play(name) {
    if (!enabled || !ctx || ctx.state !== 'running' || !SOUNDS[name]) return;
    try {
      SOUNDS[name](ctx.currentTime + 0.01);
    } catch {
      /* a missed sound effect must never break the game */
    }
  }
};
