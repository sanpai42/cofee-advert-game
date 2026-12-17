// The street outside the playground's top fence, and the walkway around the
// other three hedges. Scenery only: the camera may rise past the top edge by
// the HUD's height, and drift a little past the others, so the HUD and the
// corner buttons never hide play; what shows up there is this.
//
// Two baked layers sandwich the traffic: the street itself (sidewalks, road,
// shopfronts), then the cars, then the railing in front of them. The walkway
// is three thin baked strips: left, right and bottom.

import { C, LOGO_MARK_SVG } from './brand.js';
import { INK, PAPER, dots, inked, inkLine, hardShadow } from './press.js';
import { CONFIG } from './config.js';
import { boundaryHedge } from './render.js';
import { drawCameos } from './cameos.js';

const { w: W, h: H, wall: WALL, street: STREET, edge: EDGE } = CONFIG.world;
// The top street runs past the corners, to meet the side walkways.
const X0 = -EDGE, X1 = W + EDGE;
const WALK = 34; // walkway width outside the hedges
const TAU = Math.PI * 2;
const LOGO_PATHS = [...LOGO_MARK_SVG.matchAll(/ d="([^"]+)"/g)].map((m) => new Path2D(m[1]));

// Bands, from the fence up (y is negative outside the playground).
const NEAR_WALK = -22;    // near sidewalk: NEAR_WALK..0
const FAR_KERB = -98;     // road: FAR_KERB..NEAR_WALK
const MID = (NEAR_WALK + FAR_KERB) / 2;
const SHOPS = -126;       // far sidewalk: SHOPS..FAR_KERB, shopfronts above
const FENCE_TOP = -40;    // the railing layer covers FENCE_TOP..WALL
// The school gate's pillars frame the top of the hopscotch path.
const GATE = [450, 514];

// Each lane loops the cars past at one speed, so they never bump.
const LOOP = W + 320;
const LANES = [
  { y: FAR_KERB + 22, dir: -1, speed: 52, cars: [
    { kind: 'car', color: C.yellow6, at: 0 },
    { kind: 'van', color: '#f7f1e3', at: 560 },
    { kind: 'car', color: '#ffffff', at: 1010 }
  ] },
  { y: NEAR_WALK - 10, dir: 1, speed: 68, cars: [
    { kind: 'bus', color: C.primary6, at: 0 },
    { kind: 'car', color: C.red5, at: 520 },
    { kind: 'car', color: '#5b8fd6', at: 930 }
  ] }
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function layer(scale, x0, x1, y0, y1, paint) {
  const c = document.createElement('canvas');
  c.width = Math.round((x1 - x0) * scale);
  c.height = Math.round((y1 - y0) * scale);
  const g = c.getContext('2d');
  g.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
  paint(g);
  return { canvas: c, scale, x0, x1, y0, y1 };
}

// ---------------------------------------------------------------- street

function paintRoad(ctx) {
  const rand = rng(11);
  // Far side first: shopfronts, then their sidewalk.
  paintShops(ctx);
  ctx.fillStyle = '#e4d8bb';
  ctx.fillRect(X0, SHOPS, X1 - X0, FAR_KERB - SHOPS);
  ctx.strokeStyle = 'rgba(27,27,27,0.35)';
  ctx.lineWidth = 1.2;
  for (let x = X0 + 18; x < X1; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, SHOPS); ctx.lineTo(x, FAR_KERB); ctx.stroke();
  }

  // Asphalt, with a darker dot screen and a few patches.
  ctx.fillStyle = '#5d6271';
  ctx.fillRect(X0, FAR_KERB, X1 - X0, NEAR_WALK - FAR_KERB);
  ctx.fillStyle = dots(ctx, '#474b58', { cell: 6, r: 1.5, angle: 0.3 });
  ctx.fillRect(X0, FAR_KERB, X1 - X0, NEAR_WALK - FAR_KERB);
  for (let i = 0; i < 6; i++) {
    const x = 40 + rand() * (W - 80), y = FAR_KERB + 10 + rand() * 56;
    ctx.beginPath(); ctx.ellipse(x, y, 16 + rand() * 18, 5 + rand() * 3, 0, 0, TAU);
    ctx.fillStyle = '#535866'; ctx.fill();
  }
  // Centre line, and the kerbs with their inked faces.
  ctx.fillStyle = C.yellow6;
  for (let x = X0 + 6; x < X1; x += 46) ctx.fillRect(x, MID - 2, 26, 4);
  for (const y of [FAR_KERB, NEAR_WALK]) {
    ctx.fillStyle = '#cfc3a5';
    ctx.fillRect(X0, y - 3, X1 - X0, 6);
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(X0, y + 3); ctx.lineTo(X1, y + 3); ctx.stroke();
  }
  // A zebra crossing in front of the school gate.
  ctx.fillStyle = '#f4f1e8';
  for (let y = FAR_KERB + 6; y < NEAR_WALK - 6; y += 12) ctx.fillRect(GATE[0], y, GATE[1] - GATE[0], 7);

  // Near sidewalk: paving slabs up to the railing.
  ctx.fillStyle = '#e9dfc4';
  ctx.fillRect(X0, NEAR_WALK + 3, X1 - X0, -NEAR_WALK - 3);
  ctx.fillStyle = dots(ctx, 'rgba(27,27,27,0.12)', { cell: 5, r: 1.1, angle: 0.9 });
  ctx.fillRect(X0, NEAR_WALK + 3, X1 - X0, -NEAR_WALK - 3);
  ctx.strokeStyle = 'rgba(27,27,27,0.35)';
  ctx.lineWidth = 1.2;
  for (let x = X0; x < X1; x += 44) {
    ctx.beginPath(); ctx.moveTo(x, NEAR_WALK + 3); ctx.lineTo(x, 0); ctx.stroke();
  }

  // Lamp posts and street trees along the far sidewalk.
  for (let x = 90; x < W; x += 260) lamp(ctx, x, SHOPS + 18);
  for (const x of [220, 610, 870]) streetTree(ctx, x, SHOPS + 16);
}

const FRONTS = [
  { w: 150, wall: '#c8553d', awning: C.red5, sign: 'BAKERY' },
  { w: 130, wall: '#f3d9a4', awning: '#5b8fd6', sign: 'BOOKS' },
  { w: 190, wall: C.primary2, awning: C.primary6, sign: 'CoFee', logo: true },
  { w: 140, wall: '#5b8fd6', awning: C.yellow6, sign: 'TOYS' },
  { w: 160, wall: '#c8553d', awning: '#f3d9a4', sign: 'PHARMACY' },
  { w: 150, wall: '#f3d9a4', awning: C.red5, sign: 'PIZZA' },
  { w: 180, wall: '#a9c7a0', awning: C.primary7, sign: 'STATIONERY' }
];

function paintShops(ctx) {
  const top = -STREET - 10;
  let x = X0 - 20;
  for (let i = 0; x < X1; i++) {
    const f = FRONTS[i % FRONTS.length];
    const base = SHOPS;
    // The wall, brick-screened, inked.
    ctx.beginPath(); ctx.rect(x, top, f.w, base - top);
    inked(ctx, f.wall, 2);
    ctx.fillStyle = dots(ctx, 'rgba(27,27,27,0.14)', { cell: 6, r: 1.3, angle: 0.5 });
    ctx.fill();
    // Shop window and door.
    const win = { x: x + 14, y: base - 34, w: f.w - 64, h: 26 };
    ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h);
    inked(ctx, '#1f3550', 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(win.x + 6, win.y + win.h - 5); ctx.lineTo(win.x + 16, win.y + 5); ctx.stroke();
    ctx.beginPath(); ctx.rect(x + f.w - 40, base - 36, 22, 36);
    inked(ctx, '#7a4a2a', 2);
    ctx.fillStyle = C.yellow6;
    ctx.beginPath(); ctx.arc(x + f.w - 23, base - 18, 1.8, 0, TAU); ctx.fill();
    // Striped awning over the window.
    const ay = base - 46;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x + 8, ay); ctx.lineTo(x + f.w - 50, ay); ctx.lineTo(x + f.w - 46, ay + 11); ctx.lineTo(x + 4, ay + 11); ctx.closePath();
    ctx.fillStyle = PAPER; ctx.fill();
    ctx.clip();
    ctx.fillStyle = f.awning;
    for (let s = x; s < x + f.w; s += 16) ctx.fillRect(s, ay, 8, 12);
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(x + 8, ay); ctx.lineTo(x + f.w - 50, ay); ctx.lineTo(x + f.w - 46, ay + 11); ctx.lineTo(x + 4, ay + 11); ctx.closePath();
    inked(ctx, null, 2);
    // Sign board.
    const sw = Math.min(f.w - 30, 22 + f.sign.length * 7.5);
    const sx = x + (f.w - sw) / 2, sy = ay - 20;
    roundRect(ctx, sx, sy, sw, 15, 3);
    inked(ctx, f.logo ? C.primary7 : PAPER, 2);
    ctx.fillStyle = f.logo ? '#ffffff' : INK;
    ctx.font = '800 10px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (f.logo) {
      ctx.fillText(f.sign, sx + sw / 2 + 6, sy + 8);
      ctx.save();
      ctx.translate(sx + 8, sy + 2.5);
      ctx.scale(0.36, 0.36);
      for (const p of LOGO_PATHS) ctx.fill(p);
      ctx.restore();
    } else {
      ctx.fillText(f.sign, sx + sw / 2, sy + 8);
    }
    // Upstairs windows peek in at the top.
    ctx.fillStyle = '#1f3550';
    for (let wx = x + 18; wx < x + f.w - 26; wx += 38) {
      ctx.beginPath(); ctx.rect(wx, top + 6, 20, sy - top - 14); inked(ctx, '#1f3550', 1.6);
    }
    x += f.w;
  }
  // A crisp ink line where the buildings meet the sidewalk.
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(X0, SHOPS); ctx.lineTo(X1, SHOPS); ctx.stroke();
}

function lamp(ctx, x, y) {
  hardShadow(ctx, x + 3, y + 1, 5, 2);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 48); ctx.quadraticCurveTo(x, y - 54, x + 8, y - 54);
  inkLine(ctx, '#2f7a46', 3, 1.2);
  ctx.beginPath(); ctx.ellipse(x + 11, y - 52, 7, 4, 0, 0, TAU);
  inked(ctx, C.yellow4, 1.8);
}

function streetTree(ctx, x, y) {
  hardShadow(ctx, x + 6, y + 2, 16, 5);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 18);
  inkLine(ctx, '#7a4a2a', 4, 1.2);
  ctx.beginPath();
  ctx.arc(x - 9, y - 26, 12, 0, TAU);
  ctx.arc(x + 9, y - 27, 12, 0, TAU);
  ctx.arc(x, y - 36, 13, 0, TAU);
  ctx.fillStyle = '#4fa565'; ctx.fill();
  ctx.fillStyle = dots(ctx, '#2f7a46', { cell: 5, r: 1.3, angle: 0.5 });
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
}

// ---------------------------------------------------------------- walkway

// The paved walkway that wraps the left, right and bottom hedges, its kerb,
// and a grass verge beyond. Painted in world coordinates; each strip layer
// keeps only its own part.
function paintWalk(ctx) {
  const rand = rng(23);
  // Paving everywhere first; the grass verge is laid over it, so the side
  // walkways run straight into the top sidewalk round a rounded corner.
  ctx.fillStyle = '#e9dfc4';
  ctx.fillRect(X0, 0, X1 - X0, H + EDGE);
  ctx.fillStyle = dots(ctx, 'rgba(27,27,27,0.12)', { cell: 5, r: 1.1, angle: 0.9 });
  ctx.fillRect(X0, 0, X1 - X0, H + EDGE);
  ctx.strokeStyle = 'rgba(27,27,27,0.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let y = 44; y < H; y += 44) { ctx.moveTo(-WALK, y); ctx.lineTo(0, y); ctx.moveTo(W, y); ctx.lineTo(W + WALK, y); }
  for (let x = 44; x < W; x += 44) { ctx.moveTo(x, H); ctx.lineTo(x, H + WALK); }
  ctx.stroke();

  // The verge's edge, `o` units into the verge: rounded where it turns down
  // from the top sidewalk, and round the walkway's bottom corners.
  const C = 8, RT = 14, R = 18;
  const verge = (o, closed) => {
    const l = -WALK - o, r = W + WALK + o, b = H + WALK + o, top = C + o, rt = Math.max(2, RT - o);
    ctx.beginPath();
    ctx.moveTo(X0 - 10, top);
    ctx.lineTo(l - rt, top); ctx.arcTo(l, top, l, top + rt, rt);
    ctx.lineTo(l, b - R); ctx.arcTo(l, b, l + R, b, R + o);
    ctx.lineTo(r - R, b); ctx.arcTo(r, b, r, b - R, R + o);
    ctx.lineTo(r, top + rt); ctx.arcTo(r, top, r + rt, top, rt);
    ctx.lineTo(X1 + 10, top);
    if (closed) { ctx.lineTo(X1 + 10, H + EDGE + 10); ctx.lineTo(X0 - 10, H + EDGE + 10); ctx.closePath(); }
  };
  verge(0, true);
  ctx.fillStyle = '#cfc3a5'; ctx.fill();
  verge(4, true);
  ctx.fillStyle = '#a9d98f'; ctx.fill();
  ctx.fillStyle = dots(ctx, '#86c672', { cell: 7, r: 1.7, angle: 0.5 });
  ctx.fill();
  ctx.strokeStyle = '#2f7a46'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const side = i % 3;
    const along = rand(), off = WALK + 12 + rand() * (EDGE - WALK - 14);
    const x = side === 0 ? -off : side === 1 ? W + off : along * W;
    const y = side === 2 ? H + off : 40 + along * (H - 40);
    ctx.beginPath();
    ctx.moveTo(x - 3, y); ctx.lineTo(x - 5, y - 6);
    ctx.moveTo(x, y); ctx.lineTo(x, y - 8);
    ctx.moveTo(x + 3, y); ctx.lineTo(x + 5, y - 6);
    ctx.stroke();
  }
  verge(4, false);
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  // Then the hedge's outer half.
  boundaryHedge(ctx);
}

// ---------------------------------------------------------------- railing

function paintRailing(ctx) {
  // A stone plinth along the top edge, then an iron railing on it.
  const base = 16;
  // Its ends tuck in behind the hedge ends at the corners.
  ctx.beginPath(); ctx.rect(WALL - 6, 8, W - (WALL - 6) * 2, 14);
  inked(ctx, '#d9cfb4', 2);
  ctx.fillStyle = dots(ctx, 'rgba(27,27,27,0.16)', { cell: 5, r: 1.2, angle: 0.9 });
  ctx.fill();
  ctx.strokeStyle = 'rgba(27,27,27,0.4)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(WALL - 6, 13); ctx.lineTo(W - WALL + 6, 13); ctx.stroke();

  // The school gate (between the taller pillars) arches up in the middle.
  const arch = (x) => (x > GATE[0] && x < GATE[1] ? Math.sin(Math.PI * (x - GATE[0]) / (GATE[1] - GATE[0])) * 12 : 0);
  for (let x = WALL + 2; x < W - WALL; x += 9) {
    const top = -16 - arch(x);
    ctx.beginPath(); ctx.moveTo(x, base - 6); ctx.lineTo(x, top);
    inkLine(ctx, '#2f7a46', 2, 1);
    ctx.beginPath(); ctx.moveTo(x - 3, top); ctx.lineTo(x, top - 6); ctx.lineTo(x + 3, top); ctx.closePath();
    inked(ctx, C.yellow6, 1.2);
  }
  for (const y of [-10, 4]) {
    ctx.beginPath(); ctx.moveTo(WALL, y); ctx.lineTo(W - WALL, y);
    inkLine(ctx, '#2f7a46', 3, 1.1);
  }
  ctx.beginPath();
  for (let x = GATE[0]; x <= GATE[1]; x += 2) ctx.lineTo(x, -12 - arch(x + 0.01));
  inkLine(ctx, '#2f7a46', 3, 1.1);
  // A gold emblem where the gate's two leaves meet.
  const gx = (GATE[0] + GATE[1]) / 2;
  ctx.beginPath(); ctx.arc(gx, -6, 6, 0, TAU); inked(ctx, C.yellow6, 1.6);
  ctx.beginPath(); ctx.moveTo(gx, -12); ctx.lineTo(gx, base - 6);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke();
  // Brick pillars, with the school gate's pair a little taller.
  // Pillars at the corners (on the hedge's end), along, and at the gate.
  for (const x of [WALL / 2, 275, GATE[0], GATE[1], 825, W - WALL / 2]) {
    pillar(ctx, x, 20, GATE.includes(x) ? 40 : 34);
  }
  // The hedge stands in front of its corner pillar (it's further down the
  // screen), so its rounded end hides the pillar's foot.
  hedgeEnd(ctx, 0);
  hedgeEnd(ctx, W - WALL);
}

// The top end of a side hedge, drawn over the corner pillar. It carries on
// down into the ground image's hedge, so its foot is left open (not inked).
function hedgeEnd(ctx, x0) {
  const a = x0 + 1, b = x0 + WALL - 1, top = 8, foot = WALL + 2, r = 9;
  const shape = (o) => {
    ctx.beginPath();
    ctx.moveTo(a + o, foot);
    ctx.lineTo(a + o, top + o + r); ctx.arcTo(a + o, top + o, a + o + r, top + o, r - o * 0.6);
    ctx.lineTo(b - o - r, top + o); ctx.arcTo(b - o, top + o, b - o, top + o + r, r - o * 0.6);
    ctx.lineTo(b - o, foot);
  };
  shape(0);
  ctx.fillStyle = '#3f8a52'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = dots(ctx, '#1e5a40', { cell: 5, r: 1.4, angle: 0.8 });
  ctx.fillRect(a, top, WALL, foot - top);
  ctx.restore();
  shape(5);
  ctx.fillStyle = '#58a868'; ctx.fill();
  ctx.strokeStyle = '#2f7a46'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  const x = x0 + WALL / 2;
  ctx.beginPath(); ctx.moveTo(x - 3, 21.5); ctx.quadraticCurveTo(x, 18, x + 3, 21.5); ctx.stroke();
  shape(0);
  inked(ctx, null, 2.4);
}

function pillar(ctx, x, y, h, half = 9) {
  ctx.beginPath(); ctx.rect(x - half, y - h, half * 2, h);
  inked(ctx, '#c8553d', 2);
  ctx.strokeStyle = 'rgba(27,27,27,0.35)'; ctx.lineWidth = 1;
  for (let by = y - h + 7; by < y; by += 7) {
    ctx.beginPath(); ctx.moveTo(x - half, by); ctx.lineTo(x + half, by); ctx.stroke();
  }
  ctx.beginPath(); ctx.rect(x - half - 2, y - h - 6, half * 2 + 4, 7);
  inked(ctx, '#e9dfc4', 2);
}

// ---------------------------------------------------------------- cars

// Each vehicle is painted once, facing right, wheels on y = 0.
function vehicle(kind, color, scale, dir) {
  const L = kind === 'bus' ? 128 : kind === 'van' ? 82 : 64;
  const H = kind === 'bus' ? 44 : kind === 'van' ? 38 : 30;
  const pad = 6;
  const c = document.createElement('canvas');
  c.width = Math.ceil((L + pad * 2) * scale);
  c.height = Math.ceil((H + pad * 2) * scale);
  const g = c.getContext('2d');
  g.setTransform(scale * dir, 0, 0, scale, (L / 2 + pad) * scale, (H + pad) * scale);
  // Words stay readable whichever way the vehicle faces.
  const label = (text, x, y) => { g.save(); g.scale(dir, 1); g.fillText(text, x * dir, y); g.restore(); };
  g.fillStyle = dots(g, '#1e2a3a', { cell: 4.5, r: 1.35, angle: 0.8 });
  g.beginPath(); g.ellipse(4, 1, L / 2 + 2, 4, 0, 0, TAU); g.fill();

  const glass = '#bfe3f2';
  if (kind === 'bus') {
    roundRect(g, -L / 2, -H, L, H - 4, 7);
    inked(g, color, 2.2);
    g.fillStyle = C.yellow6; g.fillRect(-L / 2 + 2, -11, L - 4, 3);
    for (let x = -L / 2 + 10; x < L / 2 - 26; x += 20) { g.beginPath(); g.rect(x, -H + 6, 15, 13); inked(g, glass, 1.6); }
    g.beginPath(); g.rect(L / 2 - 20, -H + 6, 14, 28); inked(g, glass, 1.6);
    g.fillStyle = '#ffffff';
    // The livery sits on the panel between the windows and the stripe.
    g.font = '800 10px "DM Sans", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    label('CoFee', 2, -17.5);
    g.save(); g.translate(-27 * dir, -22.5); g.scale(0.34 * dir, 0.34); for (const p of LOGO_PATHS) g.fill(p); g.restore();
  } else if (kind === 'van') {
    g.beginPath();
    g.moveTo(-L / 2, -6); g.lineTo(-L / 2, -H + 4); g.quadraticCurveTo(-L / 2, -H, -L / 2 + 4, -H);
    g.lineTo(L / 2 - 22, -H); g.lineTo(L / 2 - 4, -H + 16); g.lineTo(L / 2, -H + 18); g.lineTo(L / 2, -6); g.closePath();
    inked(g, color, 2.2);
    g.fillStyle = '#f49ac1'; g.fillRect(-L / 2 + 2, -14, L - 4, 5);
    g.beginPath(); g.moveTo(L / 2 - 20, -H + 4); g.lineTo(L / 2 - 7, -H + 16); g.lineTo(L / 2 - 20, -H + 16); g.closePath(); inked(g, glass, 1.6);
    // An ice-cream cone on the roof, for the kids across the road.
    g.beginPath(); g.moveTo(-16, -H - 4); g.lineTo(-6, -H - 4); g.lineTo(-11, -H + 4); g.closePath(); inked(g, '#e0a96d', 1.6);
    g.beginPath(); g.arc(-11, -H - 7, 6, 0, TAU); inked(g, '#f49ac1', 1.6);
    g.beginPath(); g.rect(-L / 2 + 10, -H + 8, 30, 14); inked(g, '#1f3550', 1.6);
    g.font = '800 7px "DM Sans", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; label('ICE', -L / 2 + 25, -H + 15);
  } else {
    roundRect(g, -L / 2, -17, L, 12, 5);
    inked(g, color, 2.2);
    g.beginPath();
    g.moveTo(-L / 2 + 10, -16); g.lineTo(-L / 2 + 18, -H + 1); g.lineTo(L / 2 - 22, -H + 1); g.lineTo(L / 2 - 11, -16); g.closePath();
    inked(g, color, 2.2);
    g.beginPath(); g.moveTo(-L / 2 + 17, -17); g.lineTo(-L / 2 + 22, -H + 5); g.lineTo(-3, -H + 5); g.lineTo(-3, -17); g.closePath(); inked(g, glass, 1.5);
    g.beginPath(); g.moveTo(2, -17); g.lineTo(2, -H + 5); g.lineTo(L / 2 - 24, -H + 5); g.lineTo(L / 2 - 16, -17); g.closePath(); inked(g, glass, 1.5);
    g.fillStyle = dots(g, 'rgba(27,27,27,0.25)', { cell: 4, r: 1, angle: 0.8 });
    g.fillRect(-L / 2 + 2, -10, L - 4, 4);
  }
  // Lights.
  g.beginPath(); g.ellipse(L / 2 - 2, -12, 2.4, 2.8, 0, 0, TAU); inked(g, C.yellow4, 1.2);
  g.beginPath(); g.rect(-L / 2, -14, 3, 5); inked(g, C.red6, 1.2);
  // Wheels.
  const r = kind === 'bus' ? 8 : 6.5;
  for (const wx of kind === 'bus' ? [-L / 2 + 20, L / 2 - 24] : [-L / 2 + 14, L / 2 - 14]) {
    g.beginPath(); g.arc(wx, -r + 2, r, 0, TAU); g.fillStyle = INK; g.fill();
    g.beginPath(); g.arc(wx, -r + 2, r * 0.42, 0, TAU); g.fillStyle = '#bfbfbf'; g.fill();
  }
  return { canvas: c, w: L + pad * 2, h: H + pad * 2, ox: L / 2 + pad, oy: H + pad, len: L };
}

// ---------------------------------------------------------------- public

export function paintStreet(scale) {
  const k = Math.min(scale, 2);
  const road = layer(k, X0, X1, -STREET, 0, paintRoad);
  const rail = layer(k, 0, W, FENCE_TOP, WALL, paintRailing);
  const walks = [
    // Each strip reaches 2 units into the hedge, so no seam shows where it
    // meets the ground image.
    [X0, 2, 0, H + EDGE], [W - 2, X1, 0, H + EDGE], [0, W, H - 2, H + EDGE]
  ].map(([x0, x1, y0, y1]) => layer(k, x0, x1, y0, y1, paintWalk));
  const sprites = new Map();
  for (const lane of LANES) {
    for (const car of lane.cars) {
      const key = `${car.kind}|${car.color}|${lane.dir}`;
      if (!sprites.has(key)) sprites.set(key, vehicle(car.kind, car.color, 3, lane.dir));
      car.sprite = sprites.get(key);
    }
  }
  return { road, rail, walks };
}

function slice(ctx, lay, cam) {
  const y0 = Math.max(lay.y0, cam.top), y1 = Math.min(lay.y1, cam.top + cam.viewH);
  const x0 = Math.max(lay.x0, cam.left), x1 = Math.min(lay.x1, cam.left + cam.viewW);
  if (y1 <= y0 || x1 <= x0) return;
  const s = lay.scale;
  ctx.drawImage(lay.canvas, (x0 - lay.x0) * s, (y0 - lay.y0) * s, (x1 - x0) * s, (y1 - y0) * s, x0, y0, x1 - x0, y1 - y0);
}

// Draw the walkway, the street, its traffic and the railing: call after the
// ground, before anything that stands on the playground.
export function drawStreet(ctx, street, cam, t) {
  for (const w of street.walks) slice(ctx, w, cam);
  drawCameos(ctx, cam, 'walk', t);
  if (cam.top >= WALL) return;
  slice(ctx, street.road, cam);
  drawCameos(ctx, cam, 'far', t);
  for (const lane of LANES) {
    for (const car of lane.cars) {
      const sp = car.sprite;
      const run = (((car.at + lane.speed * t) % LOOP) + LOOP) % LOOP - 160;
      const x = lane.dir > 0 ? run : W - run;
      if (x + sp.w < cam.left || x - sp.w > cam.left + cam.viewW) continue;
      const bob = Math.sin(t * 9 + car.at) * 0.4;
      ctx.drawImage(sp.canvas, x - sp.ox, lane.y - sp.oy + bob, sp.w, sp.h);
    }
  }
  drawCameos(ctx, cam, 'near', t);
  slice(ctx, street.rail, cam);
}
