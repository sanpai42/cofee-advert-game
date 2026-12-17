// Four-colour press: the comic-print look shared by the playground, the
// characters and the HUD. Heavy ink outlines, flat colour, halftone dots for
// shading, and hard-edged shadows instead of soft see-through blurs. The
// CoFee greens stay as they are; the press only changes how things are drawn.

export const INK = '#1b1b1b';
export const PAPER = '#f6ecd2';
// Shadows are a dot screen in deep green, so they read on grass and on paths.
export const SHADE = '#1e5a40';

const TAU = Math.PI * 2;
const cache = new Map();

// A halftone pattern: `fg` dots of radius r on a `cell` grid, rotated, over an
// optional `bg`. Built at 4x so it stays crisp when the camera zooms in.
export function dots(ctx, fg, { bg = null, cell = 6, r = 1.6, angle = 0.5 } = {}) {
  const key = `${fg}|${bg}|${cell}|${r}|${angle}`;
  let pat = cache.get(key);
  if (pat) return pat;
  const k = 4;
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(cell * k);
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = fg;
  // A centre dot plus four quarter dots at the corners: a staggered screen.
  for (const [x, y] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) {
    g.beginPath(); g.arc(x * c.width, y * c.height, r * k * (x === 0.5 ? 1 : 0.7), 0, TAU); g.fill();
  }
  pat = ctx.createPattern(c, 'repeat');
  if (pat && pat.setTransform && typeof DOMMatrix !== 'undefined') {
    pat.setTransform(new DOMMatrix().rotateSelf(angle * 57.3).scaleSelf(1 / k, 1 / k));
  }
  cache.set(key, pat);
  return pat;
}

// Fill the current path, then ink its outline.
export function inked(ctx, fill, w = 2.2) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.strokeStyle = INK;
  ctx.lineWidth = w;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

// Stroke the current path as an inked tube: a wide ink line, colour inside.
export function inkLine(ctx, color, w, edge = 1.4) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = w + edge * 2;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

// A hard-edged cast shadow, offset down-right (light from the top-left).
// Characters and moving props call this every frame, so each size is painted
// once into a small bitmap and stamped; pattern fills cost far more per frame.
const shadowSprites = new Map();
export function hardShadow(ctx, x, y, rx, ry) {
  const qx = Math.max(1, Math.round(rx)), qy = Math.max(1, Math.round(ry * 2) / 2);
  const key = `${qx}x${qy}`;
  let sp = shadowSprites.get(key);
  if (!sp) {
    const k = 4; // px per world unit: crisp at any zoom the game uses
    const c = document.createElement('canvas');
    c.width = Math.ceil(qx * 2 * k + 2);
    c.height = Math.ceil(qy * 2 * k + 2);
    const g = c.getContext('2d');
    g.scale(k, k);
    g.translate(qx + 0.25, qy + 0.25);
    g.fillStyle = dots(g, SHADE, { cell: 4.5, r: 1.35, angle: 0.8 });
    g.beginPath(); g.ellipse(0, 0, qx, qy, 0, 0, TAU); g.fill();
    sp = { c, w: c.width / k, h: c.height / k };
    shadowSprites.set(key, sp);
  }
  ctx.drawImage(sp.c, x + rx * 0.18 - sp.w / 2, y + ry * 0.25 - sp.h / 2, sp.w, sp.h);
}

// A brick gate pillar with a stone cap, standing on (x, y), h tall.
export function brickPillar(ctx, x, y, h, half = 9) {
  ctx.beginPath(); ctx.rect(x - half, y - h, half * 2, h);
  inked(ctx, '#c8553d', 2);
  ctx.strokeStyle = 'rgba(27,27,27,0.35)'; ctx.lineWidth = 1;
  for (let by = y - h + 7; by < y; by += 7) {
    ctx.beginPath(); ctx.moveTo(x - half, by); ctx.lineTo(x + half, by); ctx.stroke();
  }
  ctx.beginPath(); ctx.rect(x - half - 2, y - h - 6, half * 2 + 4, 7);
  inked(ctx, '#e9dfc4', 2);
}
