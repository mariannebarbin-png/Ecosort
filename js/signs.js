/**
 * signs.js - draws sign pictures on <canvas> for use as 3D textures.
 *
 * Why canvas instead of A-Frame's <a-text>? a-text downloads a font file
 * from the internet at runtime. Drawing on canvas uses the fonts we already
 * host, works offline, and looks like the rest of the cartoon UI.
 * Call these only after document.fonts has loaded Fredoka and Nunito.
 */
import { BIN_STYLE, binInfo } from './bins.js';
import { t } from './strings.js';

const INK = '#1B2B45';
const CREAM = '#FFF9E8';
const HEAD = 'Fredoka, "Trebuchet MS", sans-serif';
const BODY = 'Nunito, "Segoe UI", sans-serif';

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Shrinks the font until the text fits the width. */
function setFittedFont(ctx, text, maxWidth, size, weight, family) {
  let px = size;
  do {
    ctx.font = `${weight} ${px}px ${family}`;
    px -= 2;
  } while (ctx.measureText(text).width > maxWidth && px > 10);
}

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Simple icons drawn with paths, so color is never the only clue. */
function drawIcon(ctx, kind, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = size * 0.08;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = color;
  const s = size / 2;

  if (kind === 'leaf') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.7, s * 0.7);
    ctx.bezierCurveTo(-s * 0.9, -s * 0.5, s * 0.2, -s * 0.9, s * 0.8, -s * 0.8);
    ctx.bezierCurveTo(s * 0.8, -s * 0.1, s * 0.4, s * 0.8, -s * 0.7, s * 0.7);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.7, s * 0.7);
    ctx.lineTo(s * 0.45, -s * 0.45);
    ctx.stroke();
  } else if (kind === 'recycle') {
    // Three arrows chasing each other around a circle.
    for (let i = 0; i < 3; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.62, -Math.PI * 0.95, -Math.PI * 0.45);
      ctx.lineWidth = size * 0.16;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = size * 0.09;
      ctx.strokeStyle = color;
      ctx.stroke();
      const ax = Math.cos(-Math.PI * 0.45) * s * 0.62;
      const ay = Math.sin(-Math.PI * 0.45) * s * 0.62;
      ctx.beginPath();
      ctx.moveTo(ax + s * 0.22, ay - s * 0.02);
      ctx.lineTo(ax - s * 0.08, ay - s * 0.22);
      ctx.lineTo(ax - s * 0.05, ay + s * 0.2);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.lineWidth = size * 0.05;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (kind === 'bag') {
    // A plain trash can: the "no more use, just throw away" bin.
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, -s * 0.45);
    ctx.lineTo(s * 0.55, -s * 0.45);
    ctx.lineTo(s * 0.42, s * 0.85);
    ctx.lineTo(-s * 0.42, s * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    roundRect(ctx, -s * 0.72, -s * 0.72, s * 1.44, s * 0.24, s * 0.08);
    ctx.fill();
    ctx.stroke();
    roundRect(ctx, -s * 0.2, -s * 0.9, s * 0.4, s * 0.18, s * 0.06);
    ctx.stroke();
    ctx.strokeStyle = CREAM;
    for (const x of [-0.22, 0, 0.22]) {
      ctx.beginPath();
      ctx.moveTo(x * s, -s * 0.25);
      ctx.lineTo(x * s * 0.85, s * 0.65);
      ctx.stroke();
    }
  } else if (kind === 'hazard') {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.85);
    ctx.lineTo(s * 0.9, s * 0.75);
    ctx.lineTo(-s * 0.9, s * 0.75);
    ctx.closePath();
    ctx.fillStyle = '#FFD95A';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = `800 ${size * 0.7}px ${HEAD}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, s * 0.2);
  }
  ctx.restore();
}

/** Big board above each bin: name, icon, examples, color word. */
export function drawBinSign(binId) {
  const info = binInfo(binId);
  const style = BIN_STYLE[binId];
  const canvas = makeCanvas(512, 400);
  const ctx = canvas.getContext('2d');

  roundRect(ctx, 8, 8, 496, 384, 34);
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = style.hex;
  ctx.fillRect(0, 0, 512, 104);
  ctx.restore();
  ctx.lineWidth = 14;
  ctx.strokeStyle = INK;
  roundRect(ctx, 8, 8, 496, 384, 34);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(8, 104);
  ctx.lineTo(504, 104);
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setFittedFont(ctx, info.name.toUpperCase(), 450, 52, 700, HEAD);
  ctx.lineWidth = 8;
  ctx.strokeStyle = INK;
  ctx.strokeText(info.name.toUpperCase(), 256, 58);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(info.name.toUpperCase(), 256, 58);

  ctx.beginPath();
  ctx.arc(104, 206, 70, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  drawIcon(ctx, style.icon, 104, 206, 100, style.hex);

  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = `800 25px ${BODY}`;
  let y = 138;
  for (const example of info.examples) {
    for (const [index, line] of wrapLines(ctx, example, 290).entries()) {
      if (index === 0) {
        ctx.beginPath();
        ctx.arc(200, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillText(line, 214, y + 1);
      y += 30;
    }
    y += 4;
  }

  ctx.textAlign = 'center';
  ctx.font = `700 34px ${HEAD}`;
  ctx.fillStyle = style.dark;
  ctx.fillText(`${info.color} BIN`, 256, 340);
  ctx.font = `700 15px ${BODY}`;
  ctx.fillStyle = '#4A5A75';
  ctx.fillText(t('signs.footer'), 256, 372);
  return canvas;
}

/** Small label on the front of the bin body: icon + color word. */
export function drawBinFront(binId) {
  const style = BIN_STYLE[binId];
  const info = binInfo(binId);
  const canvas = makeCanvas(256, 256);
  const ctx = canvas.getContext('2d');
  roundRect(ctx, 10, 10, 236, 236, 30);
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = INK;
  ctx.stroke();
  drawIcon(ctx, style.icon, 128, 104, 120, style.hex);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setFittedFont(ctx, info.color, 200, 48, 700, HEAD);
  ctx.fillStyle = INK;
  ctx.fillText(info.color, 128, 206);
  return canvas;
}

/** Plain painted sign for buildings ("Sari-Sari Store", "Barangay Hall"). */
export function drawTextSign(text, { bg = '#FFD95A', fg = INK, width = 512, height = 128 } = {}) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  roundRect(ctx, 6, 6, width - 12, height - 12, 22);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setFittedFont(ctx, text, width - 60, height * 0.5, 700, HEAD);
  ctx.fillStyle = fg;
  ctx.fillText(text, width / 2, height / 2 + 2);
  return canvas;
}
