// Playground art. The flat ground is painted once into an offscreen canvas;
// equipment with height is drawn every frame, depth-sorted with the
// characters so Latte can walk behind the dome and in front of the slide.
// Equipment that never moves is painted once more, into a small bitmap
// ("sprite"), and stamped: one drawImage instead of dozens of vector paths,
// which also spares the browser re-rasterising every path whenever the
// camera zoom changes. Only the swings, see-saw, roundabout and fountain
// animate, so only they are drawn as vectors every frame.
//
// View is top-down with a slight 3/4 tilt: things rise toward the top of
// the screen from the footprint their collision shape covers.

import { C, LOGO_MARK_SVG } from './brand.js';
import { INK, PAPER, SHADE, dots, inked, inkLine, hardShadow, brickPillar } from './press.js';
import { CONFIG } from './config.js';
import {
  SLIDE, SWINGS, SANDBOX, DOME, SEESAW, COURT, MERRY, FOUNTAIN, PLAYHOUSE, DOOR,
  HEDGES, TREES, BENCHES, BUSHES, PATHS, EDGE_GATES
} from './world.js';

const { w: W, h: H, wall: WALL } = CONFIG.world;
const TAU = Math.PI * 2;

const LOGO_PATHS = [...LOGO_MARK_SVG.matchAll(/ d="([^"]+)"/g)].map((m) => new Path2D(m[1]));

// Seeded random, so the grass looks the same on every replay.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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

// ---------------------------------------------------------------- sprites

let probe = null;
// Paint `draw` (world coordinates) into a bitmap at `scale` px per world
// unit. `hint` is a generous box around it; a coarse probe finds the real
// extent first, so each sprite is only as big as its drawing.
function bake(draw, hint, scale) {
  const k = 0.5;
  if (!probe) probe = document.createElement('canvas');
  probe.width = Math.ceil(hint.w * k);
  probe.height = Math.ceil(hint.h * k);
  const p = probe.getContext('2d', { willReadFrequently: true });
  p.setTransform(k, 0, 0, k, -hint.x * k, -hint.y * k);
  draw(p);
  const { data, width, height } = p.getImageData(0, 0, probe.width, probe.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const pad = 3;
  const box = {
    x: hint.x + x0 / k - pad, y: hint.y + y0 / k - pad,
    w: (x1 - x0 + 1) / k + pad * 2, h: (y1 - y0 + 1) / k + pad * 2
  };
  const c = document.createElement('canvas');
  c.width = Math.ceil(box.w * scale);
  c.height = Math.ceil(box.h * scale);
  const g = c.getContext('2d');
  g.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale);
  draw(g);
  return { canvas: c, ...box };
}

function stamp(ctx, sp) {
  if (sp) ctx.drawImage(sp.canvas, sp.x, sp.y, sp.w, sp.h);
}

export function shadow(ctx, x, y, rx, ry) {
  hardShadow(ctx, x, y, rx, ry);
}

// ---------------------------------------------------------------- ground

export function paintGround(maxPixels = 7e6) {
  const scale = Math.min(2, Math.sqrt(maxPixels / (W * H)));
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * scale);
  cv.height = Math.round(H * scale);
  const ctx = cv.getContext('2d');
  ctx.scale(scale, scale);
  const rand = rng(7);

  // Lawn: CoFee's light green, printed as a green dot screen.
  ctx.fillStyle = '#bde3a0';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = dots(ctx, '#8fcf7c', { cell: 7, r: 1.7, angle: 0.5 });
  ctx.fillRect(0, 0, W, H);
  // A few inked grass clumps, placed in drifts rather than sprinkled evenly.
  ctx.strokeStyle = '#2f7a46';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let d = 0; d < 26; d++) {
    const dx = WALL + 30 + rand() * (W - WALL * 2 - 60), dy = WALL + 30 + rand() * (H - WALL * 2 - 60);
    for (let i = 0; i < 5; i++) {
      const x = dx + (rand() - 0.5) * 50, y = dy + (rand() - 0.5) * 26;
      ctx.beginPath();
      ctx.moveTo(x - 3, y); ctx.lineTo(x - 5, y - 6);
      ctx.moveTo(x, y); ctx.lineTo(x, y - 8);
      ctx.moveTo(x + 3, y); ctx.lineTo(x + 5, y - 6);
      ctx.stroke();
    }
  }

  // Dream School's shadow goes down first, so the doorstep path reads over it.
  shadow(ctx, PLAYHOUSE.x + PLAYHOUSE.w / 2 + 8, PLAYHOUSE.y + PLAYHOUSE.h - 2, PLAYHOUSE.w * 0.62, 20);

  // Footpaths: paper with an ink edge and a light yellow screen.
  const pathStroke = (width, style) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const p of PATHS) {
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      ctx.stroke();
    }
  };
  pathStroke(50, INK);
  pathStroke(46, PAPER);
  pathStroke(46, dots(ctx, '#e8cf8f', { cell: 8, r: 1.3, angle: 0.26 }));
  paintHopscotch(ctx, W / 2 - 60, 250);

  // Safety mats under the equipment: flat colour, a dot screen, an ink line.
  const mat = (path, bg, dot) => {
    path(); ctx.fillStyle = bg; ctx.fill();
    path(); ctx.fillStyle = dots(ctx, dot, { cell: 6, r: 1.5, angle: 0.4 }); ctx.fill();
    path(); inked(ctx, null, 2.4);
  };
  const salmon = ['#ffd9b8', '#f2a477'], butter = ['#fbe5a2', '#e9c34f'];
  mat(() => roundRect(ctx, 118, 70, 150, 350, 26), ...salmon);
  mat(() => roundRect(ctx, 610, 150, 400, 150, 26), ...salmon);
  mat(() => roundRect(ctx, SEESAW.x - 110, SEESAW.y - 40, 220, 80, 26), ...salmon);
  mat(() => { ctx.beginPath(); ctx.arc(DOME.x, DOME.y, DOME.r + 34, 0, TAU); }, ...butter);
  mat(() => { ctx.beginPath(); ctx.arc(MERRY.x, MERRY.y, MERRY.r + 30, 0, TAU); }, ...butter);

  paintSandbox(ctx, rand);
  paintCourt(ctx);

  // The hedge around the playground (the top side is an iron railing onto
  // the street instead: street.js).
  boundaryHedge(ctx);

  // Ground shadows for the tall things, baked in so they cost nothing per frame.
  for (const t of TREES) shadow(ctx, t.x + 8, t.y + 6, t.r * 1.05, t.r * 0.6);
  shadow(ctx, DOME.x + 8, DOME.y + 10, DOME.r + 6, DOME.r * 0.66);
  shadow(ctx, FOUNTAIN.x + 6, FOUNTAIN.y + 4, FOUNTAIN.r + 4, FOUNTAIN.r * 0.62);

  return { canvas: cv, scale };
}

function paintHopscotch(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.font = '700 11px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cells = [[0, 1], [0, 2], [-1, 3], [1, 4], [0, 5], [-1, 6], [1, 7], [0, 8]];
  let row = 0;
  for (const [col, n] of cells) {
    if (n === 4 || n === 7) row--;
    const cx = x + col * 12 - 9, cy = y - row * 20;
    ctx.strokeRect(cx, cy, 18, 18);
    ctx.fillText(String(n), cx + 9, cy + 10);
    row++;
  }
  ctx.restore();
}

function paintSandbox(ctx, rand) {
  const s = SANDBOX;
  roundRect(ctx, s.x - 10, s.y - 10, s.w + 20, s.h + 20, 10); inked(ctx, '#c8632f', 2.6);
  ctx.fillStyle = '#f5d996';
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.fillStyle = dots(ctx, '#d9a54a', { cell: 5, r: 1.2, angle: 0.9 });
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.beginPath(); ctx.rect(s.x, s.y, s.w, s.h); inked(ctx, null, 2);
  // Raked swirls and a sandcastle
  ctx.strokeStyle = '#b07a2e';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(s.x + 230, s.y + 160, 18 + i * 9, 3.6, 5.8); ctx.stroke();
  }
  const cx = s.x + 150, cy = s.y + 170;
  ctx.beginPath();
  ctx.rect(cx - 18, cy - 14, 36, 18); ctx.rect(cx - 22, cy - 26, 12, 14); ctx.rect(cx + 10, cy - 26, 12, 14); ctx.rect(cx - 6, cy - 32, 12, 20);
  inked(ctx, '#e8c27a', 1.6);
  ctx.beginPath(); ctx.moveTo(cx, cy - 32); ctx.lineTo(cx, cy - 44); ctx.lineTo(cx + 9, cy - 40); ctx.lineTo(cx, cy - 37); inked(ctx, C.red5, 1.2);
  // Bucket and spade
  ctx.beginPath(); ctx.moveTo(s.x + 40, s.y + 30); ctx.lineTo(s.x + 58, s.y + 30); ctx.lineTo(s.x + 55, s.y + 50); ctx.lineTo(s.x + 43, s.y + 50); ctx.closePath(); inked(ctx, '#4aa3df', 1.6);
  ctx.beginPath(); ctx.moveTo(s.x + 260, s.y + 40); ctx.lineTo(s.x + 280, s.y + 62); inkLine(ctx, C.red5, 3, 1.2);
}

function paintCourt(ctx) {
  const c = COURT;
  roundRect(ctx, c.x, c.y, c.w, c.h, 14); ctx.fillStyle = '#7fcca5'; ctx.fill();
  ctx.fillStyle = dots(ctx, '#55b386', { cell: 6, r: 1.5, angle: 0.5 }); ctx.fill();
  inked(ctx, null, 2.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  roundRect(ctx, c.x + 12, c.y + 12, c.w - 24, c.h - 24, 6); ctx.stroke();
  ctx.strokeRect(c.hoopX - 50, c.y + 12, 100, 120);
  ctx.beginPath(); ctx.arc(c.hoopX, c.y + 132, 40, 0, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(c.hoopX, c.y + 30, 160, 0.15, Math.PI - 0.15); ctx.stroke();
  // CoFee's mark painted at centre court
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.translate(c.hoopX - 33, c.y + 210);
  ctx.scale(3, 3);
  ctx.fillStyle = '#ffffff';
  for (const p of LOGO_PATHS) ctx.fill(p);
  ctx.restore();
}

// ---------------------------------------------------------------- props

// Each prop draws itself at its footprint; `y` is its depth-sort key, and
// (cx, cy, r) a generous bounding circle, so off-screen props are skipped.
// `spriteScale` is the bitmap resolution for the static ones (px per world
// unit; about the most the screen will ever show).
export function buildProps(state, spriteScale = 2.5) {
  const props = [];
  const add = (y, cx, cy, r, draw) => props.push({ y, cx, cy, r, draw });
  // A static prop: baked once, stamped every frame. `paint(ctx, sprite)`
  // can add per-frame touches (transparency, a rustle) around the stamp.
  const sprites = [];
  const addStatic = (y, cx, cy, r, drawFn, paint = stamp) => {
    const entry = { drawFn, hint: { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, sprite: null };
    entry.sprite = bake(drawFn, entry.hint, spriteScale);
    sprites.push(entry);
    add(y, cx, cy, r, (ctx, t) => paint(ctx, entry.sprite, t));
  };
  const ch = SLIDE.chute, tw = SLIDE.tower;
  addStatic(ch.y + ch.h, ch.x + ch.w / 2, ch.y + ch.h / 2 - 20, ch.h / 2 + 60, drawChute);
  addStatic(tw.y + tw.h, tw.x + tw.w / 2, tw.y + tw.h / 2 - 40, 140, drawTower);
  add(SWINGS.y, (SWINGS.x1 + SWINGS.x2) / 2, SWINGS.y - 30, (SWINGS.x2 - SWINGS.x1) / 2 + 90, (ctx, t) => drawSwingFrame(ctx, t, state));
  addStatic(DOME.y + DOME.r * 0.35, DOME.x, DOME.y - 20, DOME.r + 70, drawDome);
  add(SEESAW.y + 6, SEESAW.x, SEESAW.y - 20, SEESAW.len / 2 + 60, (ctx) => drawSeesaw(ctx, state.seesawTilt));
  addStatic(COURT.hoopY, COURT.hoopX, COURT.hoopY - 40, 120, drawHoop, (ctx, sp) => {
    // See-through while Latte walks behind the backboard, like a canopy.
    const p = state.player;
    const behind = p && Math.abs(p.x - COURT.hoopX) < 56 && p.y < COURT.hoopY && p.y > COURT.hoopY - 80;
    if (behind) ctx.globalAlpha = 0.45;
    stamp(ctx, sp);
    ctx.globalAlpha = 1;
  });
  add(MERRY.y + 10, MERRY.x, MERRY.y - 10, MERRY.r + 60, (ctx) => drawMerry(ctx, state.merryAngle));
  add(FOUNTAIN.y + 6, FOUNTAIN.x, FOUNTAIN.y - 24, FOUNTAIN.r + 60, (ctx, t) => drawFountain(ctx, t));
  const ph = PLAYHOUSE;
  addStatic(ph.y + ph.h, ph.x + ph.w / 2, ph.y, 160, drawPlayhouse);
  for (const h of HEDGES) addStatic(h.y + h.h, h.x + h.w / 2, h.y + h.h / 2 - 10, Math.max(h.w, h.h) / 2 + 60, (ctx) => drawHedgeShape(ctx, h), (ctx, sp, t) => drawHedge(ctx, h, state, t, sp));
  for (const b of BENCHES) addStatic(b.y + b.h, b.x + b.w / 2, b.y, Math.max(b.w, b.h) / 2 + 40, (ctx) => drawBench(ctx, b));
  for (const b of BUSHES) addStatic(b.y + b.r * 0.5, b.x, b.y - 6, b.r + 40, (ctx) => drawBushShape(ctx, b), (ctx, sp, t) => drawBush(ctx, b, state, t, sp));
  for (const t of TREES) addStatic(t.y + 4, t.x, t.y - t.r, t.r * 2 + 50, (ctx) => drawCanopy(ctx, t), (ctx, sp) => drawTree(ctx, t, state, sp));
  // The Dream School sign is text: paint it again once DM Sans has loaded.
  document.fonts?.ready.then(() => {
    for (const e of sprites) e.sprite = bake(e.drawFn, e.hint, spriteScale);
  });
  return props;
}

function drawTower(ctx) {
  const t = SLIDE.tower;
  const hgt = 46;
  // Posts
  for (const [x, y] of [[t.x, t.y], [t.x + t.w - 8, t.y], [t.x, t.y + t.h - 8], [t.x + t.w - 8, t.y + t.h - 8]]) {
    ctx.beginPath(); ctx.rect(x, y - hgt, 8, hgt + 8); inked(ctx, '#c8632f', 1.8);
  }
  // Ladder up the back
  const l = SLIDE.ladder;
  ctx.beginPath();
  ctx.moveTo(l.x + 4, l.y - 6); ctx.lineTo(l.x + 4, t.y - hgt + 6);
  ctx.moveTo(l.x + l.w - 4, l.y - 6); ctx.lineTo(l.x + l.w - 4, t.y - hgt + 6);
  inkLine(ctx, '#8a5a30', 3.4, 1.2);
  for (let y = l.y - 4; y > t.y - hgt; y -= 10) {
    ctx.beginPath(); ctx.moveTo(l.x + 4, y); ctx.lineTo(l.x + l.w - 4, y); inkLine(ctx, '#8a5a30', 2.4, 1);
  }
  // Deck, with a front face so it reads as raised
  ctx.beginPath(); ctx.rect(t.x - 4, t.y + t.h - hgt + 2, t.w + 8, 9); inked(ctx, '#a4501f', 2);
  roundRect(ctx, t.x - 4, t.y - hgt - 4, t.w + 8, t.h + 8, 6); inked(ctx, '#e7b56d', 2.4);
  ctx.strokeStyle = '#b5773a'; ctx.lineWidth = 1.6;
  for (let x = t.x + 10; x < t.x + t.w; x += 14) {
    ctx.beginPath(); ctx.moveTo(x, t.y - hgt - 2); ctx.lineTo(x, t.y + t.h - hgt + 2); ctx.stroke();
  }
  // Railing
  ctx.beginPath();
  ctx.moveTo(t.x - 2, t.y + t.h - hgt); ctx.lineTo(t.x - 2, t.y - hgt - 18); ctx.lineTo(t.x + t.w + 2, t.y - hgt - 18); ctx.lineTo(t.x + t.w + 2, t.y + t.h - hgt);
  inkLine(ctx, C.primary6, 3.4, 1.3);
  // Striped canopy in CoFee green
  const cy = t.y - hgt - 52;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    const x0 = t.x - 10 + (i * (t.w + 20)) / 6;
    const x1 = t.x - 10 + ((i + 1) * (t.w + 20)) / 6;
    ctx.moveTo(t.x + t.w / 2, cy - 18);
    ctx.lineTo(x0, cy + 16);
    ctx.lineTo(x1, cy + 16);
    ctx.closePath();
    inked(ctx, i % 2 ? '#ffffff' : C.primary5, 1.6);
  }
  ctx.beginPath(); ctx.rect(t.x - 10, cy + 14, t.w + 20, 6); inked(ctx, C.primary8, 1.8);
}

function drawChute(ctx) {
  const c = SLIDE.chute;
  const topY = c.y - 46 + 8;
  const botY = c.y + c.h + 18;
  ctx.beginPath();
  ctx.moveTo(c.x - 3, topY);
  ctx.bezierCurveTo(c.x - 3, topY + 80, c.x - 6, botY - 60, c.x - 8, botY);
  ctx.lineTo(c.x + c.w + 8, botY);
  ctx.bezierCurveTo(c.x + c.w + 6, botY - 60, c.x + c.w + 3, topY + 80, c.x + c.w + 3, topY);
  ctx.closePath();
  inked(ctx, C.yellow7, 2.4);
  ctx.beginPath();
  ctx.moveTo(c.x + 4, topY);
  ctx.bezierCurveTo(c.x + 4, topY + 80, c.x + 1, botY - 60, c.x, botY - 4);
  ctx.lineTo(c.x + c.w, botY - 4);
  ctx.bezierCurveTo(c.x + c.w - 1, botY - 60, c.x + c.w - 4, topY + 80, c.x + c.w - 4, topY);
  ctx.closePath();
  ctx.fillStyle = C.yellow6; ctx.fill();
  // Shade down the right of the chute, as a red-orange dot screen
  ctx.save(); ctx.clip();
  ctx.fillStyle = dots(ctx, '#e0892f', { cell: 5, r: 1.4, angle: 0.3 });
  ctx.fillRect(c.x + c.w * 0.55, topY, c.w, botY - topY);
  ctx.restore();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(c.x + 10, topY + 6); ctx.bezierCurveTo(c.x + 10, topY + 80, c.x + 8, botY - 60, c.x + 8, botY - 10);
  ctx.stroke();
}

function drawSwingFrame(ctx, t, state) {
  const s = SWINGS;
  const top = s.y - 74;
  for (const x of s.posts) {
    ctx.beginPath();
    ctx.moveTo(x - 12, s.y + 4); ctx.lineTo(x, top); ctx.lineTo(x + 12, s.y + 4);
    inkLine(ctx, C.red5, 5, 1.4);
  }
  ctx.beginPath(); ctx.moveTo(s.x1 - 6, top); ctx.lineTo(s.x2 + 6, top); inkLine(ctx, C.red8, 6, 1.4);
  // Seats, swinging toward and away from the viewer. An occupied seat is
  // drawn here too; the student sits on it in students.js.
  s.seats.forEach((x, i) => {
    const seat = swingSeatPos(i, state.swingPhase[i], state.swingAmp[i]);
    const sy = seat.y - seat.z;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - 9, top); ctx.lineTo(x - 9, sy - 14);
    ctx.moveTo(x + 9, top); ctx.lineTo(x + 9, sy - 14);
    ctx.stroke();
    roundRect(ctx, x - 12, sy - 17, 24, 6, 3); inked(ctx, C.neutral10, 1.4);
  });
}

// amp: 1 while someone's swinging, easing to 0 once they jump off.
// A pendulum: the seat sweeps toward and away from the viewer (y, on the
// ground, where its shadow is) and rises at both ends of the arc (z).
export function swingSeatPos(i, phase, amp = 1) {
  const a = Math.sin(phase) * 0.8 * amp; // rope angle, radians
  return { x: SWINGS.seats[i], y: SWINGS.y + 30 + Math.sin(a) * 30, z: (1 - Math.cos(a)) * 62 };
}

function drawDome(ctx) {
  const d = DOME;
  const hgt = d.r * 0.95;
  const colors = [C.red5, C.yellow6, C.primary5, '#4aa3df'];
  // Meridians
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    const rx = Math.abs(Math.cos(a)) * d.r;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, Math.max(rx, 1), hgt, 0, Math.PI, TAU);
    inkLine(ctx, colors[i % 4], 3.2, 1.1);
  }
  // Parallels
  for (let j = 0; j < 4; j++) {
    const f = j / 4;
    const r = d.r * Math.cos(f * Math.PI * 0.5);
    const y = d.y - hgt * Math.sin(f * Math.PI * 0.5);
    ctx.beginPath();
    ctx.ellipse(d.x, y, r, r * 0.42, 0, 0, TAU);
    inkLine(ctx, colors[(j + 1) % 4], 3.2, 1.1);
  }
  ctx.beginPath(); ctx.arc(d.x, d.y - hgt, 6, 0, TAU); inked(ctx, C.yellow6, 1.8);
}

function drawSeesaw(ctx, tilt) {
  const s = SEESAW;
  shadow(ctx, s.x, s.y + 8, s.len / 2 + 6, 9);
  ctx.beginPath(); ctx.moveTo(s.x - 14, s.y + 6); ctx.lineTo(s.x, s.y - 14); ctx.lineTo(s.x + 14, s.y + 6); ctx.closePath(); inked(ctx, '#7b7b7b', 1.8);
  const dy = Math.sin(tilt) * 16;
  const hx = s.len / 2;
  ctx.beginPath(); ctx.moveTo(s.x - hx, s.y - 14 - dy); ctx.lineTo(s.x + hx, s.y - 14 + dy); inkLine(ctx, C.primary5, 8, 1.5);
  ctx.strokeStyle = C.primary7; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(s.x - hx, s.y - 11.5 - dy); ctx.lineTo(s.x + hx, s.y - 11.5 + dy); ctx.stroke();
  for (const side of [-1, 1]) {
    const x = s.x + side * (hx - 26);
    const y = s.y - 14 + side * dy * ((hx - 26) / hx);
    ctx.beginPath(); ctx.rect(x - 2, y - 12, 4, 10); ctx.rect(x - 7, y - 14, 14, 4); inked(ctx, C.yellow6, 1.2);
  }
}

function drawHoop(ctx) {
  const c = COURT;
  shadow(ctx, c.hoopX, c.hoopY, 14, 5);
  ctx.beginPath(); ctx.rect(c.hoopX - 3, c.hoopY - 90, 6, 86); inked(ctx, '#5d6b73', 1.6);
  roundRect(ctx, c.hoopX - 46, c.hoopY - 112, 92, 54, 5); inked(ctx, '#ffffff', 2.4);
  ctx.strokeStyle = C.red5; ctx.lineWidth = 3;
  ctx.strokeRect(c.hoopX - 16, c.hoopY - 96, 32, 24);
  ctx.beginPath(); ctx.ellipse(c.hoopX, c.hoopY - 62, 15, 5, 0, 0, TAU); inkLine(ctx, '#ff8a3d', 2.6, 1);
  ctx.strokeStyle = INK; ctx.lineWidth = 0.9;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(c.hoopX + i * 6, c.hoopY - 60); ctx.lineTo(c.hoopX + i * 4, c.hoopY - 46); ctx.stroke();
  }
}

function drawMerry(ctx, spin) {
  const m = MERRY;
  ctx.beginPath(); ctx.ellipse(m.x, m.y + 6, m.r, m.r * 0.55, 0, 0, TAU); inked(ctx, '#7b7b7b', 2.4);
  const colors = [C.red5, C.yellow6, C.primary5, '#4aa3df', C.red5, C.yellow6];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.moveTo(m.x, m.y);
    ctx.ellipse(m.x, m.y, m.r, m.r * 0.55, 0, spin + (i / 6) * TAU, spin + ((i + 1) / 6) * TAU);
    ctx.closePath();
    ctx.fill();
    inked(ctx, null, 1.4);
  }
  ctx.beginPath(); ctx.ellipse(m.x, m.y, m.r, m.r * 0.55, 0, 0, TAU); inked(ctx, null, 2.4);
  for (let i = 0; i < 3; i++) {
    const a = spin + (i / 3) * TAU + 0.5;
    const x = m.x + Math.cos(a) * m.r * 0.7, y = m.y + Math.sin(a) * m.r * 0.38;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 22); ctx.lineTo(m.x, m.y - 26); inkLine(ctx, '#e6e6e6', 2.4, 1);
  }
  ctx.beginPath(); ctx.arc(m.x, m.y - 26, 5, 0, TAU); inked(ctx, '#ffffff', 1.6);
}

function drawFountain(ctx, t) {
  // A round stone basin with a pedestal and a small top bowl; water spills
  // from the bowl in two arcs and rings out across the pool.
  const { x, y, r: R } = FOUNTAIN;
  const ry = R * 0.55, lip = 9; // basin ellipse depth, wall height
  const stone = '#c9d2d6', stoneLit = '#e6ecee', water = '#6cc6ee';
  // Basin wall: the front of the cylinder between rim and ground.
  ctx.beginPath();
  ctx.moveTo(x - R, y - lip);
  ctx.lineTo(x - R, y);
  ctx.ellipse(x, y, R, ry, 0, Math.PI, 0, true);
  ctx.lineTo(x + R, y - lip);
  ctx.ellipse(x, y - lip, R, ry, 0, 0, Math.PI, true);
  ctx.closePath();
  inked(ctx, stone, 2.4);
  ctx.save(); ctx.clip();
  ctx.fillStyle = dots(ctx, '#8d9aa0', { cell: 5, r: 1.4, angle: 0.5 });
  ctx.fillRect(x + R * 0.25, y - lip, R, ry + lip + 2);
  ctx.restore();
  // Rim, then the pool inside it.
  ctx.beginPath(); ctx.ellipse(x, y - lip, R, ry, 0, 0, TAU); inked(ctx, stoneLit, 2.2);
  ctx.beginPath(); ctx.ellipse(x, y - lip + 1, R - 5, ry - 4, 0, 0, TAU); inked(ctx, water, 1.4);
  ctx.save(); ctx.clip();
  ctx.fillStyle = dots(ctx, '#a9e2f7', { cell: 5, r: 1.3, angle: 0.3 });
  ctx.fillRect(x - R, y - lip - ry, R * 0.9, ry * 2);
  // Ripples where the water lands, spreading and fading.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
  for (const side of [-1, 1]) {
    const k = (t * 0.9 + (side > 0 ? 0.5 : 0)) % 1;
    ctx.globalAlpha = 1 - k;
    ctx.beginPath(); ctx.ellipse(x + side * R * 0.5, y - lip + 2, 3 + k * 7, (3 + k * 7) * 0.45, 0, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Pedestal, tapering up to the top bowl.
  const bowlY = y - lip - 22;
  ctx.beginPath();
  ctx.moveTo(x - 6, y - lip + 1); ctx.lineTo(x - 4, bowlY + 3); ctx.lineTo(x + 4, bowlY + 3); ctx.lineTo(x + 6, y - lip + 1);
  ctx.closePath();
  inked(ctx, stone, 1.8);
  // Top bowl and its water.
  ctx.beginPath();
  ctx.moveTo(x - 12, bowlY); ctx.quadraticCurveTo(x, bowlY + 12, x + 12, bowlY);
  ctx.ellipse(x, bowlY, 12, 4.5, 0, 0, Math.PI, true);
  ctx.closePath();
  inked(ctx, stone, 1.8);
  ctx.beginPath(); ctx.ellipse(x, bowlY, 12, 4.5, 0, 0, TAU); inked(ctx, stoneLit, 1.6);
  ctx.beginPath(); ctx.ellipse(x, bowlY + 0.5, 9, 3, 0, 0, TAU); ctx.fillStyle = water; ctx.fill();
  // The jet and the two arcs falling into the pool.
  const wob = Math.sin(t * 6) * 1.2;
  const topY = bowlY - 12 + wob;
  const stream = (w, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, bowlY - 1); ctx.lineTo(x, topY); ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(x, topY);
      ctx.quadraticCurveTo(x + side * R * 0.45, topY - 4, x + side * R * 0.5, y - lip + 1);
      ctx.stroke();
    }
  };
  stream(4.4, INK);
  stream(2.8, water);
  stream(1, '#ffffff');
}

function drawPlayhouse(ctx) {
  const p = PLAYHOUSE;
  const wallH = 40;
  // Walls rise from the footprint's front edge
  ctx.beginPath(); ctx.rect(p.x, p.y + p.h - wallH - p.h * 0.55, p.w, wallH + p.h * 0.55); inked(ctx, '#fff4dc', 2.6);
  // Shade down the right-hand wall
  ctx.fillStyle = dots(ctx, '#d9b97a', { cell: 5, r: 1.3, angle: 0.6 });
  ctx.fillRect(p.x + p.w - 22, p.y + p.h - wallH - p.h * 0.55 + 2, 20, wallH + p.h * 0.55 - 4);
  ctx.beginPath(); ctx.rect(p.x, p.y + p.h - 8, p.w, 8); inked(ctx, '#efdcb5', 2);
  // Window, and the door on the right (centred on DOOR.x)
  roundRect(ctx, DOOR.x - 10, p.y + p.h - 34, 20, 34, 8); inked(ctx, C.primary8, 2);
  ctx.beginPath(); ctx.rect(p.x + 14, p.y + p.h - 32, 26, 18); inked(ctx, '#9fd8f5', 2);
  ctx.beginPath(); ctx.moveTo(p.x + 27, p.y + p.h - 32); ctx.lineTo(p.x + 27, p.y + p.h - 14); ctx.moveTo(p.x + 14, p.y + p.h - 23); ctx.lineTo(p.x + 40, p.y + p.h - 23); ctx.lineWidth = 1.4; ctx.stroke();
  // Roof
  const roofY = p.y + p.h - wallH - p.h * 0.55;
  ctx.beginPath();
  ctx.moveTo(p.x - 10, roofY + 6); ctx.lineTo(p.x + p.w / 2, roofY - 34); ctx.lineTo(p.x + p.w + 10, roofY + 6);
  ctx.closePath();
  inked(ctx, C.primary6, 2.6);
  ctx.save(); ctx.clip();
  ctx.fillStyle = dots(ctx, C.primary8, { cell: 5, r: 1.4, angle: 0.6 });
  ctx.fillRect(p.x + p.w / 2, roofY - 34, p.w, 44);
  ctx.restore();
  ctx.beginPath(); ctx.rect(p.x - 10, roofY + 4, p.w + 20, 6); inked(ctx, C.primary8, 2);
  // Dream School, where the fees are due: a name board on the wall
  // front, sized to its text and kept inside the wall.
  const label = 'DREAM SCHOOL';
  let size = 10;
  ctx.font = `800 ${size}px "DM Sans", system-ui, sans-serif`;
  while (size > 7 && ctx.measureText(label).width > p.w - 24) {
    size -= 0.5;
    ctx.font = `800 ${size}px "DM Sans", system-ui, sans-serif`;
  }
  const plateW = Math.min(p.w - 10, Math.ceil(ctx.measureText(label).width) + 14);
  const plateH = size + 8;
  const plateX = p.x + (p.w - plateW) / 2;
  const plateY = roofY + 14;
  ctx.fillStyle = INK;
  roundRect(ctx, plateX + 2, plateY + 2, plateW, plateH, 3); ctx.fill();
  roundRect(ctx, plateX, plateY, plateW, plateH, 3); inked(ctx, C.yellow6, 1.6);
  ctx.fillStyle = C.neutral10;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, p.x + p.w / 2, plateY + plateH / 2 + 0.5);
}

function drawHedge(ctx, h, state, t, sprite) {
  // Like a bush: see-through and rustling while Latte pushes through it.
  const p = state.player;
  const inside = p && p.x > h.x && p.x < h.x + h.w && p.y > h.y && p.y < h.y + h.h;
  ctx.save();
  if (inside) {
    ctx.globalAlpha = 0.5;
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.sin(t * 22) * 0.025);
    ctx.translate(-p.x, -p.y);
  }
  stamp(ctx, sprite);
  ctx.restore();
}

function drawHedgeShape(ctx, h) {
  const hgt = 22;
  roundRect(ctx, h.x, h.y - hgt, h.w, h.h + hgt, 10); inked(ctx, '#3f8a52', 2.4);
  ctx.save(); ctx.clip();
  ctx.fillStyle = dots(ctx, '#1e5a40', { cell: 5, r: 1.4, angle: 0.8 });
  ctx.fillRect(h.x, h.y + h.h * 0.45, h.w, h.h);
  ctx.restore();
  const step = 16;
  if (h.w > h.h) {
    for (let x = h.x + 8; x < h.x + h.w; x += step) { ctx.beginPath(); ctx.arc(x, h.y - hgt + 6, 10, Math.PI, TAU); inked(ctx, '#58a868', 1.6); }
  } else {
    for (let y = h.y - hgt + 8; y < h.y + h.h - 4; y += step) { ctx.beginPath(); ctx.arc(h.x + h.w / 2, y, 12, Math.PI * 0.9, Math.PI * 2.1); inked(ctx, '#58a868', 1.6); }
  }
}

function drawBench(ctx, b) {
  const horizontal = b.w > b.h;
  const r = (x, y, w, h, fill) => { ctx.beginPath(); ctx.rect(x, y, w, h); inked(ctx, fill, 1.6); };
  if (horizontal) {
    r(b.x + 4, b.y - 4, 5, b.h + 4, '#8a5a30');
    r(b.x + b.w - 9, b.y - 4, 5, b.h + 4, '#8a5a30');
    r(b.x, b.y - 8, b.w, 6, '#c8632f');
    r(b.x, b.y, b.w, 6, '#c8632f');
  } else {
    r(b.x - 2, b.y + 4, b.w + 4, 5, '#8a5a30');
    r(b.x - 2, b.y + b.h - 9, b.w + 4, 5, '#8a5a30');
    r(b.x, b.y - 6, 6, b.h, '#c8632f');
    r(b.x + 9, b.y - 6, 6, b.h, '#c8632f');
  }
}

function drawBush(ctx, b, state, t, sprite) {
  // See-through while Latte is inside, and it rustles.
  const p = state.player;
  const inside = p && (p.x - b.x) ** 2 + (p.y - b.y) ** 2 < b.r * b.r;
  ctx.save();
  if (inside) {
    ctx.globalAlpha = 0.5;
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.sin(t * 22) * 0.04);
    ctx.translate(-b.x, -b.y);
  }
  stamp(ctx, sprite);
  ctx.restore();
}

// The boundary hedge: one neatly trimmed strip down the left, along the
// bottom and up the right, a lighter clipped top over darker dotted sides.
// It's drawn by stroking its centre line, so where a footpath reaches the
// edge it stops either side of a gate with a rounded end. It straddles the
// world's edge, so street.js paints the same hedge on the walkway side too.
const MID = WALL / 2, HEDGE_TOP = 20, GATE_GAP = 41;
const U = [[MID, HEDGE_TOP], [MID, H - MID], [W - MID, H - MID], [W - MID, HEDGE_TOP]];
const U_SIDE = H - MID - HEDGE_TOP, U_BASE = W - WALL, U_TOTAL = U_SIDE * 2 + U_BASE;
const U_AT = [0, U_SIDE, U_SIDE + U_BASE, U_TOTAL];

// The point at distance s along the hedge, and a gate's distance.
function uAt(s) {
  for (let i = 1; i < U.length; i++) {
    if (s <= U_AT[i] || i === U.length - 1) {
      const k = (s - U_AT[i - 1]) / (U_AT[i] - U_AT[i - 1]);
      return [U[i - 1][0] + (U[i][0] - U[i - 1][0]) * k, U[i - 1][1] + (U[i][1] - U[i - 1][1]) * k];
    }
  }
}
function gateS(g) {
  if (g.side === 'left') return g.at - HEDGE_TOP;
  if (g.side === 'bottom') return U_SIDE + g.at - MID;
  return U_SIDE + U_BASE + (H - MID - g.at);
}
function uPiece(s0, s1) {
  const pts = [uAt(s0)];
  for (let i = 1; i < U.length - 1; i++) if (U_AT[i] > s0 && U_AT[i] < s1) pts.push(U[i]);
  pts.push(uAt(s1));
  return { s0, s1, pts };
}
const GATE_SPANS = EDGE_GATES.map((g) => gateS(g)).sort((a, b) => a - b);
const HEDGE_PIECES = (() => {
  const out = [];
  let s = 0;
  for (const g of GATE_SPANS) { out.push(uPiece(s, g - GATE_GAP)); s = g + GATE_GAP; }
  out.push(uPiece(s, U_TOTAL));
  return out;
})();

function strokePieces(ctx, pieces, width, style) {
  ctx.strokeStyle = style; ctx.lineWidth = width;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const p of pieces) {
    ctx.beginPath();
    ctx.moveTo(p.pts[0][0], p.pts[0][1]);
    for (let i = 1; i < p.pts.length; i++) ctx.lineTo(p.pts[i][0], p.pts[i][1]);
    ctx.stroke();
  }
}

function hedgeStrip(ctx, pieces) {
  strokePieces(ctx, pieces, WALL + 0.4, INK);
  strokePieces(ctx, pieces, WALL - 4.4, '#3f8a52');
  strokePieces(ctx, pieces, WALL - 4.4, dots(ctx, '#1e5a40', { cell: 5, r: 1.4, angle: 0.8 }));
  strokePieces(ctx, pieces, 13, '#58a868');
  // Tidy leaf marks down the clipped top.
  ctx.strokeStyle = '#2f7a46'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const p of pieces) {
    for (let s = p.s0 + 12, i = 0; s < p.s1 - 10; s += 18, i++) {
      const [x0, y0] = uAt(s), [x1, y1] = uAt(s + 1);
      const side = i % 2 ? 2.5 : -2.5;
      const x = x0 + (y1 - y0) * side, y = y0 + (x1 - x0) * side;
      ctx.moveTo(x - 3, y + 1.5); ctx.quadraticCurveTo(x, y - 2, x + 3, y + 1.5);
    }
  }
  ctx.stroke();
}

// A closed iron gate between two brick pillars where a path meets the hedge.
function edgeGate(ctx, g) {
  const s = gateS(g);
  if (g.side === 'bottom') {
    // Faces us, like the school gate at the top: arched bars, a gold emblem.
    const c = g.at, y = H - 4, x0 = c - 34, x1 = c + 34;
    const arch = (x) => Math.sin(Math.PI * (x - x0) / (x1 - x0)) * 8;
    for (let x = x0 + 8; x < x1 - 4; x += 8.5) {
      const top = y - 24 - arch(x);
      ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x, top); inkLine(ctx, '#2f7a46', 2, 1);
      ctx.beginPath(); ctx.moveTo(x - 3, top); ctx.lineTo(x, top - 6); ctx.lineTo(x + 3, top); ctx.closePath(); inked(ctx, C.yellow6, 1.2);
    }
    ctx.beginPath(); ctx.moveTo(x0, y - 6); ctx.lineTo(x1, y - 6); inkLine(ctx, '#2f7a46', 3, 1.1);
    ctx.beginPath(); for (let x = x0; x <= x1; x += 2) ctx.lineTo(x, y - 20 - arch(x)); inkLine(ctx, '#2f7a46', 3, 1.1);
    ctx.beginPath(); ctx.arc(c, y - 13, 5, 0, TAU); inked(ctx, C.yellow6, 1.4);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(c, y - 18); ctx.lineTo(c, y - 2); ctx.stroke();
    brickPillar(ctx, x0, y, 34);
    brickPillar(ctx, x1, y, 34);
    return;
  }
  // On a side we look down along the gate: its top rail, a row of gold
  // spear tips, and its shadow on the path. The hedge below stands in front
  // of the lower pillar, so its rounded end hides that pillar's foot.
  const x = g.side === 'left' ? MID : W - MID, c = g.at;
  const yTop = c - 26, yBot = c + 36, rise = 10;
  const shade = g.side === 'left' ? 1 : -1;
  ctx.fillStyle = 'rgba(30,90,64,0.35)';
  ctx.fillRect(x + shade * 3 - 2, yTop, 4, yBot - yTop - 4);
  brickPillar(ctx, x, yTop, 30);
  ctx.beginPath(); ctx.moveTo(x, yTop - rise + 2); ctx.lineTo(x, yBot - rise - 4);
  inkLine(ctx, '#2f7a46', 3.4, 1.2);
  for (let y = yTop - rise + 6; y < yBot - rise - 4; y += 6) {
    ctx.beginPath(); ctx.arc(x, y, 1.7, 0, TAU); inked(ctx, C.yellow6, 0.9);
  }
  ctx.beginPath(); ctx.arc(x, c + 4 - rise, 3, 0, TAU); inked(ctx, C.yellow6, 1.2);
  brickPillar(ctx, x, yBot, 30);
  ctx.save();
  ctx.beginPath(); ctx.rect(x - 20, yBot - 12, 40, 26); ctx.clip();
  const below = g.side === 'left' ? uPiece(s + GATE_GAP, s + GATE_GAP + 40) : uPiece(s - GATE_GAP - 40, s - GATE_GAP);
  hedgeStrip(ctx, [below]);
  ctx.restore();
}

export function boundaryHedge(ctx) {
  hedgeStrip(ctx, HEDGE_PIECES);
  for (const g of EDGE_GATES) edgeGate(ctx, g);
}

// One leafy clump: an irregular lobed outline (not a circle), shaded on its
// lower-right with a dot screen and lit on its upper-left.
function clump(ctx, x, y, r, seed, base, lit) {
  const rand = rng(seed);
  const n = 9;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand() * 0.3;
    const k = 0.86 + rand() * 0.22;
    pts.push([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * 0.92]);
  }
  const outline = () => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n];
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      const ox = (mx - x) * 0.28, oy = (my - y) * 0.28;
      if (i === 0) ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(mx + ox, my + oy, x1, y1);
    }
    ctx.closePath();
  };
  outline(); ctx.fillStyle = base; ctx.fill();
  ctx.save(); outline(); ctx.clip();
  ctx.fillStyle = dots(ctx, '#1e5a40', { cell: 5, r: 1.5, angle: 0.8 });
  ctx.beginPath(); ctx.arc(x + r * 0.55, y + r * 0.5, r * 1.05, 0, TAU); ctx.fill();
  ctx.fillStyle = lit;
  ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.42, r * 0.24, -0.5, 0, TAU); ctx.fill();
  ctx.restore();
  outline(); inked(ctx, null, 2.4);
  // A couple of inked leaf marks inside
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(x - r * 0.15, y + r * 0.1, r * 0.3, 3.6, 5.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + r * 0.35, y - r * 0.15, r * 0.22, 3.6, 5.2); ctx.stroke();
}

function drawBushShape(ctx, b) {
  clump(ctx, b.x, b.y - 4, b.r, Math.round(b.x * 7 + b.y), '#3f9656', '#8fd18a');
}

function drawTree(ctx, t, state, sprite) {
  ctx.beginPath(); ctx.rect(t.x - 5, t.y - 26, 10, 30); inked(ctx, '#8a5a30', 1.8);
  // Let Latte show through a canopy she's standing under.
  const p = state.player;
  const under = p && Math.abs(p.x - t.x) < t.r && p.y < t.y && p.y > t.y - t.r * 1.6;
  if (under) ctx.globalAlpha = 0.45;
  stamp(ctx, sprite);
  ctx.globalAlpha = 1;
}

function drawCanopy(ctx, t) {
  const cy = t.y - t.r - 14;
  clump(ctx, t.x, cy, t.r * 1.05, Math.round(t.x * 13 + t.y), '#2f8a4a', '#7cc96a');
}
