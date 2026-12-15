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
import { CONFIG } from './config.js';
import {
  SLIDE, SWINGS, SANDBOX, DOME, SEESAW, COURT, MERRY, FOUNTAIN, PLAYHOUSE,
  HEDGES, TREES, BENCHES, BUSHES, PATHS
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

export function shadow(ctx, x, y, rx, ry, a = 0.18) {
  ctx.fillStyle = `rgba(20, 60, 30, ${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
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

  ctx.fillStyle = '#bde3a0';
  ctx.fillRect(0, 0, W, H);
  // Mottled lawn
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(150, 205, 120, 0.35)' : 'rgba(210, 238, 180, 0.35)';
    ctx.beginPath();
    ctx.ellipse(rand() * W, rand() * H, 20 + rand() * 60, 12 + rand() * 30, rand() * 3, 0, TAU);
    ctx.fill();
  }
  // Grass tufts
  ctx.strokeStyle = 'rgba(95, 165, 85, 0.5)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const x = rand() * W, y = rand() * H;
    ctx.beginPath();
    ctx.moveTo(x - 2, y); ctx.lineTo(x - 3, y - 4);
    ctx.moveTo(x, y); ctx.lineTo(x, y - 5);
    ctx.moveTo(x + 2, y); ctx.lineTo(x + 3, y - 4);
    ctx.stroke();
  }

  // Footpaths
  for (const [width, color] of [[54, '#e3cfa2'], [44, '#f3e6c8']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    for (const p of PATHS) {
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      ctx.stroke();
    }
  }
  paintHopscotch(ctx, W / 2 - 60, 250);

  // Safety mats under the equipment
  ctx.fillStyle = '#ffd9b8';
  roundRect(ctx, 118, 70, 150, 390, 26); ctx.fill();
  roundRect(ctx, 610, 150, 400, 150, 26); ctx.fill();
  roundRect(ctx, SEESAW.x - 110, SEESAW.y - 40, 220, 80, 26); ctx.fill();
  ctx.fillStyle = '#fbe5a2';
  ctx.beginPath(); ctx.arc(DOME.x, DOME.y, DOME.r + 34, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(MERRY.x, MERRY.y, MERRY.r + 30, 0, TAU); ctx.fill();
  // Mat speckle
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  for (let i = 0; i < 260; i++) {
    const x = rand() * W, y = rand() * H;
    ctx.fillRect(x, y, 2, 2);
  }

  paintSandbox(ctx, rand);
  paintCourt(ctx);

  // Hedge fence around the whole playground
  ctx.fillStyle = '#3f8a52';
  ctx.fillRect(0, 0, W, WALL);
  ctx.fillRect(0, H - WALL, W, WALL);
  ctx.fillRect(0, 0, WALL, H);
  ctx.fillRect(W - WALL, 0, WALL, H);
  ctx.fillStyle = '#58a868';
  for (let x = 0; x <= W; x += 22) {
    ctx.beginPath(); ctx.arc(x, WALL, 13, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x, H - WALL, 13, 0, TAU); ctx.fill();
  }
  for (let y = 0; y <= H; y += 22) {
    ctx.beginPath(); ctx.arc(WALL, y, 13, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(W - WALL, y, 13, 0, TAU); ctx.fill();
  }

  // Flowers
  for (let i = 0; i < 140; i++) {
    const x = WALL + 10 + rand() * (W - WALL * 2 - 20), y = WALL + 10 + rand() * (H - WALL * 2 - 20);
    ctx.fillStyle = ['#ffffff', C.yellow5, '#ffb3c1', '#c8b6ff'][Math.floor(rand() * 4)];
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * TAU;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 2.4, y + Math.sin(a) * 2.4, 1.8, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = C.yellow8;
    ctx.beginPath(); ctx.arc(x, y, 1.3, 0, TAU); ctx.fill();
  }

  // Ground shadows for the tall things, baked in so they cost nothing per frame.
  for (const t of TREES) shadow(ctx, t.x + 6, t.y + 6, t.r * 1.05, t.r * 0.62, 0.2);
  shadow(ctx, DOME.x + 8, DOME.y + 10, DOME.r + 6, DOME.r * 0.7, 0.16);
  shadow(ctx, PLAYHOUSE.x + PLAYHOUSE.w / 2 + 6, PLAYHOUSE.y + PLAYHOUSE.h - 4, PLAYHOUSE.w * 0.62, 22, 0.18);

  return { canvas: cv, scale };
}

function paintHopscotch(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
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
  ctx.fillStyle = '#b97f4a';
  roundRect(ctx, s.x - 10, s.y - 10, s.w + 20, s.h + 20, 10); ctx.fill();
  ctx.fillStyle = '#d29a62';
  roundRect(ctx, s.x - 6, s.y - 6, s.w + 12, s.h + 12, 8); ctx.fill();
  ctx.fillStyle = '#f5d996';
  ctx.fillRect(s.x, s.y, s.w, s.h);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(210, 165, 90, 0.5)' : 'rgba(255, 240, 200, 0.6)';
    ctx.fillRect(s.x + rand() * s.w, s.y + rand() * s.h, 2, 2);
  }
  // Raked swirls and a sandcastle
  ctx.strokeStyle = 'rgba(200, 150, 80, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(s.x + 230, s.y + 160, 18 + i * 9, 3.6, 5.8); ctx.stroke();
  }
  const cx = s.x + 150, cy = s.y + 170;
  ctx.fillStyle = '#e8c27a';
  ctx.fillRect(cx - 18, cy - 14, 36, 18);
  ctx.fillRect(cx - 22, cy - 26, 12, 14);
  ctx.fillRect(cx + 10, cy - 26, 12, 14);
  ctx.fillRect(cx - 6, cy - 32, 12, 20);
  ctx.fillStyle = C.red5;
  ctx.beginPath(); ctx.moveTo(cx, cy - 32); ctx.lineTo(cx, cy - 44); ctx.lineTo(cx + 9, cy - 40); ctx.lineTo(cx, cy - 37); ctx.fill();
  // Bucket and spade
  ctx.fillStyle = '#4aa3df';
  ctx.beginPath(); ctx.moveTo(s.x + 40, s.y + 30); ctx.lineTo(s.x + 58, s.y + 30); ctx.lineTo(s.x + 55, s.y + 50); ctx.lineTo(s.x + 43, s.y + 50); ctx.fill();
  ctx.strokeStyle = C.red5; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s.x + 260, s.y + 40); ctx.lineTo(s.x + 280, s.y + 62); ctx.stroke();
}

function paintCourt(ctx) {
  const c = COURT;
  ctx.fillStyle = '#7fcca5';
  roundRect(ctx, c.x, c.y, c.w, c.h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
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
  add(FOUNTAIN.y + 6, FOUNTAIN.x, FOUNTAIN.y - 20, FOUNTAIN.r + 60, (ctx, t) => drawFountain(ctx, t));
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
  ctx.fillStyle = '#a8703f';
  for (const [x, y] of [[t.x, t.y], [t.x + t.w - 8, t.y], [t.x, t.y + t.h - 8], [t.x + t.w - 8, t.y + t.h - 8]]) {
    ctx.fillRect(x, y - hgt, 8, hgt + 8);
  }
  // Ladder up the back
  const l = SLIDE.ladder;
  ctx.strokeStyle = '#8a5a30';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(l.x + 4, l.y - 6); ctx.lineTo(l.x + 4, t.y - hgt + 6);
  ctx.moveTo(l.x + l.w - 4, l.y - 6); ctx.lineTo(l.x + l.w - 4, t.y - hgt + 6);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (let y = l.y - 4; y > t.y - hgt; y -= 10) {
    ctx.beginPath(); ctx.moveTo(l.x + 4, y); ctx.lineTo(l.x + l.w - 4, y); ctx.stroke();
  }
  // Deck
  ctx.fillStyle = '#e7b56d';
  roundRect(ctx, t.x - 4, t.y - hgt - 4, t.w + 8, t.h + 8, 6); ctx.fill();
  ctx.strokeStyle = '#c38d4a'; ctx.lineWidth = 2;
  for (let x = t.x + 10; x < t.x + t.w; x += 14) {
    ctx.beginPath(); ctx.moveTo(x, t.y - hgt - 2); ctx.lineTo(x, t.y + t.h - hgt + 2); ctx.stroke();
  }
  // Front face so the deck reads as raised
  ctx.fillStyle = '#c38d4a';
  ctx.fillRect(t.x - 4, t.y + t.h - hgt + 4, t.w + 8, 7);
  // Railing
  ctx.strokeStyle = C.primary6; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(t.x - 2, t.y + t.h - hgt); ctx.lineTo(t.x - 2, t.y - hgt - 18); ctx.lineTo(t.x + t.w + 2, t.y - hgt - 18); ctx.lineTo(t.x + t.w + 2, t.y + t.h - hgt);
  ctx.stroke();
  // Striped canopy in CoFee green
  const cy = t.y - hgt - 52;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : C.primary5;
    ctx.beginPath();
    const x0 = t.x - 10 + (i * (t.w + 20)) / 6;
    const x1 = t.x - 10 + ((i + 1) * (t.w + 20)) / 6;
    ctx.moveTo(t.x + t.w / 2, cy - 18);
    ctx.lineTo(x0, cy + 16);
    ctx.lineTo(x1, cy + 16);
    ctx.fill();
  }
  ctx.fillStyle = C.primary8;
  ctx.fillRect(t.x - 10, cy + 14, t.w + 20, 5);
}

function drawChute(ctx) {
  const c = SLIDE.chute;
  const topY = c.y - 46 + 8;
  const botY = c.y + c.h + 18;
  ctx.fillStyle = C.yellow7;
  ctx.beginPath();
  ctx.moveTo(c.x - 3, topY);
  ctx.bezierCurveTo(c.x - 3, topY + 80, c.x - 6, botY - 60, c.x - 8, botY);
  ctx.lineTo(c.x + c.w + 8, botY);
  ctx.bezierCurveTo(c.x + c.w + 6, botY - 60, c.x + c.w + 3, topY + 80, c.x + c.w + 3, topY);
  ctx.fill();
  ctx.fillStyle = C.yellow6;
  ctx.beginPath();
  ctx.moveTo(c.x + 4, topY);
  ctx.bezierCurveTo(c.x + 4, topY + 80, c.x + 1, botY - 60, c.x, botY - 4);
  ctx.lineTo(c.x + c.w, botY - 4);
  ctx.bezierCurveTo(c.x + c.w - 1, botY - 60, c.x + c.w - 4, topY + 80, c.x + c.w - 4, topY);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(c.x + 12, topY + 6); ctx.bezierCurveTo(c.x + 12, topY + 80, c.x + 10, botY - 60, c.x + 10, botY - 10);
  ctx.stroke();
}

function drawSwingFrame(ctx, t, state) {
  const s = SWINGS;
  const top = s.y - 74;
  ctx.strokeStyle = C.red5;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const x of s.posts) {
    ctx.beginPath();
    ctx.moveTo(x - 12, s.y + 4); ctx.lineTo(x, top); ctx.lineTo(x + 12, s.y + 4);
    ctx.stroke();
  }
  ctx.strokeStyle = C.red8;
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(s.x1 - 6, top); ctx.lineTo(s.x2 + 6, top); ctx.stroke();
  // Seats, swinging toward and away from the viewer. An occupied seat is
  // drawn here too; the student sits on it in students.js.
  s.seats.forEach((x, i) => {
    const seat = swingSeatPos(i, state.swingPhase[i], state.swingAmp[i]);
    const sy = seat.y - seat.z;
    ctx.strokeStyle = '#6b6b6b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 9, top); ctx.lineTo(x - 9, sy - 14);
    ctx.moveTo(x + 9, top); ctx.lineTo(x + 9, sy - 14);
    ctx.stroke();
    ctx.fillStyle = C.neutral10;
    roundRect(ctx, x - 12, sy - 17, 24, 6, 3); ctx.fill();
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
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  // Meridians
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    const rx = Math.abs(Math.cos(a)) * d.r;
    ctx.strokeStyle = colors[i % 4];
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, Math.max(rx, 1), hgt, 0, Math.PI, TAU);
    ctx.stroke();
  }
  // Parallels
  for (let j = 0; j < 4; j++) {
    const f = j / 4;
    const r = d.r * Math.cos(f * Math.PI * 0.5);
    const y = d.y - hgt * Math.sin(f * Math.PI * 0.5);
    ctx.strokeStyle = colors[(j + 1) % 4];
    ctx.beginPath();
    ctx.ellipse(d.x, y, r, r * 0.42, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = C.yellow6;
  ctx.beginPath(); ctx.arc(d.x, d.y - hgt, 6, 0, TAU); ctx.fill();
}

function drawSeesaw(ctx, tilt) {
  const s = SEESAW;
  shadow(ctx, s.x, s.y + 8, s.len / 2 + 6, 9, 0.14);
  ctx.fillStyle = '#7b7b7b';
  ctx.beginPath(); ctx.moveTo(s.x - 14, s.y + 6); ctx.lineTo(s.x, s.y - 14); ctx.lineTo(s.x + 14, s.y + 6); ctx.fill();
  const dy = Math.sin(tilt) * 16;
  const hx = s.len / 2;
  ctx.strokeStyle = C.primary7;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s.x - hx, s.y - 14 - dy); ctx.lineTo(s.x + hx, s.y - 14 + dy); ctx.stroke();
  ctx.strokeStyle = C.primary5;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(s.x - hx, s.y - 15 - dy); ctx.lineTo(s.x + hx, s.y - 15 + dy); ctx.stroke();
  ctx.fillStyle = C.yellow6;
  for (const side of [-1, 1]) {
    const x = s.x + side * (hx - 26);
    const y = s.y - 14 + side * dy * ((hx - 26) / hx);
    ctx.fillRect(x - 2, y - 12, 4, 10);
    ctx.fillRect(x - 7, y - 14, 14, 4);
  }
}

function drawHoop(ctx) {
  const c = COURT;
  ctx.fillStyle = '#5d6b73';
  ctx.fillRect(c.hoopX - 3, c.hoopY - 90, 6, 86);
  shadow(ctx, c.hoopX, c.hoopY, 14, 5, 0.2);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, c.hoopX - 46, c.hoopY - 112, 92, 54, 5); ctx.fill();
  ctx.strokeStyle = C.red5; ctx.lineWidth = 3;
  ctx.strokeRect(c.hoopX - 16, c.hoopY - 96, 32, 24);
  ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(c.hoopX, c.hoopY - 62, 15, 5, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(c.hoopX + i * 6, c.hoopY - 60); ctx.lineTo(c.hoopX + i * 4, c.hoopY - 46); ctx.stroke();
  }
}

function drawMerry(ctx, spin) {
  const m = MERRY;
  ctx.fillStyle = '#7b7b7b';
  ctx.beginPath(); ctx.ellipse(m.x, m.y + 6, m.r, m.r * 0.55, 0, 0, TAU); ctx.fill();
  const colors = [C.red5, C.yellow6, C.primary5, '#4aa3df', C.red5, C.yellow6];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.moveTo(m.x, m.y);
    ctx.ellipse(m.x, m.y, m.r, m.r * 0.55, 0, spin + (i / 6) * TAU, spin + ((i + 1) / 6) * TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#e6e6e6'; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = spin + (i / 3) * TAU + 0.5;
    const x = m.x + Math.cos(a) * m.r * 0.7, y = m.y + Math.sin(a) * m.r * 0.38;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 22); ctx.lineTo(m.x, m.y - 26); ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(m.x, m.y - 26, 5, 0, TAU); ctx.fill();
}

function drawFountain(ctx, t) {
  const f = FOUNTAIN;
  ctx.fillStyle = '#9aa7ad';
  ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#7fd0f2';
  ctx.beginPath(); ctx.ellipse(f.x, f.y - 2, f.r - 5, f.r * 0.42, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c4cdd1';
  ctx.fillRect(f.x - 3, f.y - 26, 6, 24);
  ctx.strokeStyle = 'rgba(127, 208, 242, 0.9)'; ctx.lineWidth = 2;
  const wob = Math.sin(t * 6) * 1.5;
  ctx.beginPath(); ctx.moveTo(f.x, f.y - 26); ctx.quadraticCurveTo(f.x + 10, f.y - 40 + wob, f.x + 14, f.y - 8); ctx.stroke();
}

function drawPlayhouse(ctx) {
  const p = PLAYHOUSE;
  const wallH = 40;
  // Walls rise from the footprint's front edge
  ctx.fillStyle = '#fff4dc';
  ctx.fillRect(p.x, p.y + p.h - wallH - p.h * 0.55, p.w, wallH + p.h * 0.55);
  ctx.fillStyle = '#efdcb5';
  ctx.fillRect(p.x, p.y + p.h - 8, p.w, 8);
  // Door and window
  ctx.fillStyle = C.primary8;
  roundRect(ctx, p.x + 14, p.y + p.h - 34, 20, 34, 8); ctx.fill();
  ctx.fillStyle = '#9fd8f5';
  ctx.fillRect(p.x + 52, p.y + p.h - 32, 26, 18);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.strokeRect(p.x + 52, p.y + p.h - 32, 26, 18);
  // Roof
  const roofY = p.y + p.h - wallH - p.h * 0.55;
  ctx.fillStyle = C.primary6;
  ctx.beginPath();
  ctx.moveTo(p.x - 10, roofY + 6); ctx.lineTo(p.x + p.w / 2, roofY - 34); ctx.lineTo(p.x + p.w + 10, roofY + 6);
  ctx.fill();
  ctx.fillStyle = C.primary8;
  ctx.fillRect(p.x - 10, roofY + 4, p.w + 20, 5);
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
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  roundRect(ctx, plateX + 1, plateY + 2, plateW, plateH, 4); ctx.fill();
  ctx.fillStyle = C.yellow6;
  roundRect(ctx, plateX, plateY, plateW, plateH, 4); ctx.fill();
  ctx.strokeStyle = C.primary8; ctx.lineWidth = 1.5;
  roundRect(ctx, plateX, plateY, plateW, plateH, 4); ctx.stroke();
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
  ctx.fillStyle = '#3f8a52';
  roundRect(ctx, h.x, h.y - hgt, h.w, h.h + hgt, 10); ctx.fill();
  ctx.fillStyle = '#58a868';
  const step = 16;
  if (h.w > h.h) {
    for (let x = h.x + 8; x < h.x + h.w; x += step) { ctx.beginPath(); ctx.arc(x, h.y - hgt + 6, 10, 0, TAU); ctx.fill(); }
  } else {
    for (let y = h.y - hgt + 8; y < h.y + h.h - 4; y += step) { ctx.beginPath(); ctx.arc(h.x + h.w / 2, y, 12, 0, TAU); ctx.fill(); }
  }
}

function drawBench(ctx, b) {
  ctx.fillStyle = '#8a5a30';
  const horizontal = b.w > b.h;
  if (horizontal) {
    ctx.fillRect(b.x + 4, b.y - 4, 5, b.h + 4);
    ctx.fillRect(b.x + b.w - 9, b.y - 4, 5, b.h + 4);
    ctx.fillStyle = '#c98d52';
    ctx.fillRect(b.x, b.y - 8, b.w, 6);
    ctx.fillRect(b.x, b.y, b.w, 6);
  } else {
    ctx.fillRect(b.x - 2, b.y + 4, b.w + 4, 5);
    ctx.fillRect(b.x - 2, b.y + b.h - 9, b.w + 4, 5);
    ctx.fillStyle = '#c98d52';
    ctx.fillRect(b.x, b.y - 6, 6, b.h);
    ctx.fillRect(b.x + 9, b.y - 6, 6, b.h);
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

function drawBushShape(ctx, b) {
  ctx.fillStyle = '#3f8a52';
  ctx.beginPath(); ctx.arc(b.x, b.y - 4, b.r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#58a868';
  ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.5, b.r * 0.6, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + b.r * 0.4, b.y - b.r * 0.4, b.r * 0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffb3c1';
  ctx.beginPath(); ctx.arc(b.x + 4, b.y - b.r * 0.7, 2.2, 0, TAU); ctx.fill();
}

function drawTree(ctx, t, state, sprite) {
  ctx.fillStyle = '#8a5a30';
  ctx.fillRect(t.x - 5, t.y - 26, 10, 30);
  // Let Latte show through a canopy she's standing under.
  const p = state.player;
  const under = p && Math.abs(p.x - t.x) < t.r && p.y < t.y && p.y > t.y - t.r * 1.6;
  if (under) ctx.globalAlpha = 0.45;
  stamp(ctx, sprite);
  ctx.globalAlpha = 1;
}

function drawCanopy(ctx, t) {
  const cy = t.y - t.r - 14;
  ctx.fillStyle = '#2f7a46';
  ctx.beginPath(); ctx.arc(t.x, cy + 6, t.r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3f9656';
  ctx.beginPath(); ctx.arc(t.x - t.r * 0.3, cy - t.r * 0.15, t.r * 0.72, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(t.x + t.r * 0.35, cy - t.r * 0.05, t.r * 0.62, 0, TAU); ctx.fill();
  ctx.fillStyle = '#56ad6a';
  ctx.beginPath(); ctx.arc(t.x - t.r * 0.25, cy - t.r * 0.35, t.r * 0.35, 0, TAU); ctx.fill();
}
