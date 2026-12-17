// Game feel: particles, comic-book sound words, and the impact frames that
// flash on every bonk. Everything here is cosmetic; no gameplay state.

import { C } from './brand.js';

const TAU = Math.PI * 2;
const FONT = '"DM Sans", system-ui, -apple-system, sans-serif';

// Escalates with the combo: a lone bonk is a BONK, the fourth in a row is a KA-BOOM.
const HIT_WORDS = [
  ['BONK!', 'WHAM!', 'POW!', 'THWACK!', 'BOINK!', 'SMACK!'],
  ['KA-POW!', 'WHAMMO!', 'KER-SPLAT!'],
  ['KA-BOOM!', 'KRAKOOM!'],
  ['MEGA BONK!', 'ULTRA WHAM!']
];

const THUNDER_WORDS = ['KRA-KOOM!', 'ZZZAP!', 'KA-BLAM!', 'THOOOM!', 'KRZZT!'];
export const ZAP = '#5dffa0'; // CoFee green, overcharged
const ZAP_DEEP = '#00a657';

export function hitWord(combo, thunder = false) {
  if (thunder) return THUNDER_WORDS[Math.floor(Math.random() * THUNDER_WORDS.length)];
  const tier = HIT_WORDS[Math.min(HIT_WORDS.length - 1, Math.max(0, combo - 1))];
  return tier[Math.floor(Math.random() * tier.length)];
}

export class FX {
  constructor() {
    this.particles = [];
    this.words = [];
    this.rings = [];
    this.bolts = [];
    this.flash = null;
    this.impact = null;
  }

  clear() {
    this.particles.length = 0;
    this.words.length = 0;
    this.rings.length = 0;
    this.bolts.length = 0;
    this.flash = null;
    this.impact = null;
  }

  // ------------------------------------------------------------ spawners

  bonkBurst(x, y, combo) {
    // Coffee beans, stars and a dust ring
    for (let i = 0; i < 16 + combo * 3; i++) {
      const a = Math.random() * TAU;
      const s = 120 + Math.random() * 220;
      this.particles.push({
        kind: i % 3 === 0 ? 'star' : 'bean',
        x, y, z: 6,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 120 + Math.random() * 200,
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 18,
        life: 0.7 + Math.random() * 0.4, age: 0,
        color: i % 3 === 0 ? C.yellow6 : C.coffee, size: 4 + Math.random() * 3
      });
    }
    this.rings.push({ x, y, age: 0, life: 0.35, r0: 10, r1: 70 + combo * 8, color: '#ffffff' });
    this.rings.push({ x, y, age: -0.05, life: 0.4, r0: 6, r1: 50 + combo * 6, color: C.yellow6 });
  }

  // Magic sparkles: little stars that drift out and settle.
  sparkles(x, y, n = 6, { z = 6, speed = 90, colors = ['#b388ff', C.yellow6, '#ffffff'] } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        kind: 'star', x, y, z,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 40 + Math.random() * 90, gravity: 180,
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 10,
        life: 0.45 + Math.random() * 0.35, age: 0,
        color: colors[i % colors.length], size: 2 + Math.random() * 2.5
      });
    }
  }

  dust(x, y, n = 3) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        kind: 'puff', x: x + (Math.random() - 0.5) * 10, y, z: 2,
        vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 20, vz: 20 + Math.random() * 20,
        life: 0.4 + Math.random() * 0.2, age: 0, color: 'rgba(255,255,255,0.8)', size: 4 + Math.random() * 3
      });
    }
  }

  steam(x, y) {
    this.particles.push({
      kind: 'steam', x: x + (Math.random() - 0.5) * 8, y, z: 0,
      vx: (Math.random() - 0.5) * 10, vy: 0, vz: 34 + Math.random() * 14,
      life: 0.9, age: 0, color: 'rgba(255,255,255,0.75)', size: 3 + Math.random() * 2, gravity: 0
    });
  }

  sand(x, y) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
    const s = 60 + Math.random() * 80;
    this.particles.push({
      kind: 'puff', x, y, z: 2,
      vx: Math.cos(a) * s * 0.6, vy: (Math.random() - 0.5) * 20, vz: 80 + Math.random() * 90,
      life: 0.5, age: 0, color: '#e8c27a', size: 2.5 + Math.random() * 2
    });
  }

  drop(x, y) {
    this.particles.push({
      kind: 'drop', x: x + (Math.random() - 0.5) * 10, y, z: 20,
      vx: (Math.random() - 0.5) * 50, vy: 0, vz: 40 + Math.random() * 40,
      life: 0.5, age: 0, color: '#7fd0f2', size: 2.5
    });
  }

  sweat(x, y) {
    const side = Math.random() < 0.5 ? -1 : 1;
    this.particles.push({
      kind: 'drop', x: x + side * 9, y, z: 30,
      vx: side * (30 + Math.random() * 30), vy: 0, vz: 60 + Math.random() * 40,
      life: 0.5, age: 0, color: '#8fd3ff', size: 3
    });
  }

  hearts(x, y, n = 6) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        kind: 'heart', x: x + (Math.random() - 0.5) * 20, y, z: 30,
        vx: (Math.random() - 0.5) * 30, vy: 0, vz: 50 + Math.random() * 40,
        life: 1.2, age: -i * 0.08, color: C.red5, size: 5, gravity: 0
      });
    }
  }

  // A comic sound word. `big` gets the starburst; small ones are plain lettering.
  word(text, x, y, { big = false, color = C.yellow6, ink = C.neutral10, size = 1, life } = {}) {
    this.words.push({
      text, x, y, big, color, ink, size,
      rot: (Math.random() - 0.5) * 0.5,
      age: 0, life: life ?? (big ? 0.9 : 0.7),
      seed: Math.random() * 1000
    });
  }

  // Two frames of high-contrast silhouettes with speed lines, as in manga.
  // theme 'thunder' paints them in electric green with lightning instead.
  impactFrames(x, y, duration = 0.11, theme = 'ink') {
    this.impact = { x, y, age: 0, life: duration, theme };
  }

  // A lightning strike from the sky onto (x, y): a jagged, flickering bolt
  // with branches, a scorch ring and green sparks.
  lightning(x, y, { life = 0.32, height = 420, forks = 1 } = {}) {
    this.bolts.push({ x, y, age: 0, life, height, seed: (Math.random() * 1e9) | 0 });
    // Extra strikes landing around the main one, a beat apart.
    for (let i = 1; i < forks; i++) {
      const a = Math.random() * TAU, r = 40 + Math.random() * 50;
      this.bolts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.55, age: -0.04 * i, life: life * 0.8, height: height * 0.9, seed: (Math.random() * 1e9) | 0 });
    }
    this.rings.push({ x, y, r0: 6, r1: 70, age: 0, life: 0.4, color: ZAP });
    this.rings.push({ x, y, r0: 4, r1: 44, age: 0.05, life: 0.35, color: '#ffffff' });
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU;
      const sp = 90 + Math.random() * 220;
      this.particles.push({
        kind: 'spark', x, y, z: 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: 120 + Math.random() * 200,
        size: 2 + Math.random() * 2, color: Math.random() < 0.3 ? '#ffffff' : ZAP, age: 0, life: 0.35 + Math.random() * 0.3
      });
    }
  }

  // A full-screen colour flash that fades out (screen space, real time).
  screenFlash(color = ZAP, life = 0.3, alpha = 0.55, strike = false) {
    this.flash = { color, life, alpha, age: 0, strike };
  }

  // Little arcs crackling around a point (the hammer at rest, a pickup).
  zap(x, y, n = 3) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      this.particles.push({
        kind: 'spark', x: x + Math.cos(a) * 10, y, z: 20 + Math.random() * 30, vx: Math.cos(a) * 60, vy: Math.sin(a) * 30, vz: 40 + Math.random() * 60,
        size: 1.5 + Math.random() * 1.5, color: ZAP, age: 0, life: 0.25 + Math.random() * 0.2, gravity: 0
      });
    }
  }

  // ------------------------------------------------------------ update

  update(dt) {
    for (const p of this.particles) {
      p.age += dt;
      if (p.age < 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= (p.gravity ?? 520) * dt;
      if (p.z < 0 && p.gravity !== 0) {
        p.z = 0;
        p.vz *= -0.35;
        p.vx *= 0.6;
        p.vy *= 0.6;
      }
      if (p.rot !== undefined) p.rot += p.vr * dt;
    }
    prune(this.particles);
    for (const w of this.words) w.age += dt;
    prune(this.words);
    for (const r of this.rings) r.age += dt;
    prune(this.rings);
    for (const b of this.bolts) b.age += dt;
    prune(this.bolts);
  }

  // The impact frame runs on real time so it plays out during hit-stop.
  updateRealtime(dt) {
    if (this.flash) {
      this.flash.age += dt;
      if (this.flash.age >= this.flash.life) this.flash = null;
    }
    if (this.impact) {
      this.impact.age += dt;
      if (this.impact.age >= this.impact.life) this.impact = null;
    }
  }

  // ------------------------------------------------------------ draw (world space)

  drawWorld(ctx) {
    for (const r of this.rings) {
      if (r.age < 0) continue;
      const k = r.age / r.life;
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = 1 - k;
      ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r0 + (r.r1 - r.r0) * easeOut(k), (r.r0 + (r.r1 - r.r0) * easeOut(k)) * 0.55, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of this.particles) {
      if (p.age < 0) continue;
      const k = p.age / p.life;
      const x = p.x;
      const y = p.y - p.z;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      ctx.fillStyle = p.color;
      switch (p.kind) {
        case 'bean':
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(p.rot);
          ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.7, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#3d2414'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(-p.size * 0.7, 0); ctx.quadraticCurveTo(0, p.size * 0.4, p.size * 0.7, 0); ctx.stroke();
          ctx.restore();
          break;
        case 'star':
          drawStar(ctx, x, y, p.size + 1, p.rot);
          break;
        case 'puff':
        case 'steam':
          ctx.beginPath(); ctx.arc(x, y, p.size * (0.6 + k), 0, TAU); ctx.fill();
          break;
        case 'drop':
          ctx.beginPath(); ctx.moveTo(x, y - p.size * 1.6); ctx.quadraticCurveTo(x + p.size, y, x, y + p.size * 0.6); ctx.quadraticCurveTo(x - p.size, y, x, y - p.size * 1.6); ctx.fill();
          break;
        case 'heart':
          drawHeart(ctx, x, y, p.size);
          break;
        case 'spark':
          ctx.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
          break;
      }
    }
    ctx.globalAlpha = 1;
    for (const b of this.bolts) if (b.age >= 0) drawBolt(ctx, b);
    ctx.globalAlpha = 1;
    for (const w of this.words) drawWord(ctx, w);
  }

  // ------------------------------------------------------------ impact frames (screen space)

  // `drawSilhouettes(ctx)` paints the bonker and the bonked in world space;
  // they're flattened to one colour here.
  drawFlash(ctx) {
    const f = this.flash;
    if (!f) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const k = f.age / f.life;
    // A white strike, then the colour fading with a second flicker.
    const white = f.strike && k < 0.18;
    const flicker = f.strike && k > 0.4 && k < 0.48 ? 1.6 : 1;
    ctx.globalAlpha = Math.min(1, (white ? Math.min(0.9, f.alpha * 1.6) : f.alpha * (1 - k)) * flicker);
    ctx.fillStyle = white ? '#ffffff' : f.color;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }

  drawImpact(ctx, cam, deviceScale, drawSilhouettes, scratch) {
    const im = this.impact;
    if (!im) return;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const firstHalf = im.age < im.life / 2;
    const thunder = im.theme === 'thunder';
    const bg = thunder ? (firstHalf ? '#021a0c' : ZAP) : firstHalf ? '#0b0b0b' : '#ffffff';
    const fg = thunder ? (firstHalf ? ZAP : '#021a0c') : firstHalf ? '#ffffff' : '#0b0b0b';
    const p = cam.worldToScreen(im.x, im.y);
    const cx = p.x * deviceScale;
    const cy = p.y * deviceScale;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Speed lines: thin wedges converging on the hit, leaving a clear centre.
    ctx.fillStyle = fg;
    const reach = Math.hypot(W, H);
    const rand = seeded(Math.floor(im.x * 7 + im.y));
    ctx.beginPath();
    for (let i = 0; i < 70; i++) {
      const a = rand() * TAU;
      const spread = 0.008 + rand() * 0.02;
      const inner = (60 + rand() * 120) * deviceScale;
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a - spread) * reach, cy + Math.sin(a - spread) * reach);
      ctx.lineTo(cx + Math.cos(a + spread) * reach, cy + Math.sin(a + spread) * reach);
      ctx.closePath();
    }
    ctx.fill();

    // Storm hammer: forked lightning crackling out from the hit.
    if (thunder) {
      ctx.strokeStyle = firstHalf ? '#ffffff' : '#021a0c';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 7; i++) {
        const a = rand() * TAU;
        const len = reach * (0.35 + rand() * 0.4);
        ctx.lineWidth = (2 + rand() * 3) * deviceScale;
        ctx.beginPath();
        jagged(ctx, cx + Math.cos(a) * 30 * deviceScale, cy + Math.sin(a) * 30 * deviceScale, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 9, 26 * deviceScale, rand);
        ctx.stroke();
      }
    }

    // Silhouettes: draw the characters into scratch, then flood them with fg.
    const s = scratch.getContext('2d');
    if (scratch.width !== W || scratch.height !== H) { scratch.width = W; scratch.height = H; }
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, W, H);
    s.setTransform(cam.zoom * deviceScale, 0, 0, cam.zoom * deviceScale, -cam.left * cam.zoom * deviceScale, -cam.top * cam.zoom * deviceScale);
    drawSilhouettes(s);
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = fg;
    s.fillRect(0, 0, W, H);
    s.globalCompositeOperation = 'source-over';
    ctx.drawImage(scratch, 0, 0);
    ctx.restore();
  }
}

// ------------------------------------------------------------ helpers

// A jagged line from (x0, y0) to (x1, y1): `steps` kinks, each pushed
// sideways by up to `amp`. Adds to the current path.
export function jagged(ctx, x0, y0, x1, y1, steps, amp, rand = Math.random) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  ctx.moveTo(x0, y0);
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    const off = (rand() - 0.5) * 2 * amp * Math.sin(k * Math.PI);
    ctx.lineTo(x0 + dx * k + nx * off, y0 + dy * k + ny * off);
  }
  ctx.lineTo(x1, y1);
}

// Lightning from the sky: re-randomised every few frames so it flickers.
// Drop expired entries in place (no new array every frame).
function prune(list) {
  let n = 0;
  for (let i = 0; i < list.length; i++) if (list[i].age < list[i].life) list[n++] = list[i];
  list.length = n;
}

function drawBolt(ctx, b) {
  const k = b.age / b.life;
  const flick = Math.floor(b.age * 40);
  const rand = seeded(b.seed + flick * 7919);
  const topX = b.x + (rand() - 0.5) * 60;
  const topY = b.y - b.height;
  const alpha = (1 - k) * (flick % 3 === 1 ? 0.55 : 1);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath();
    jagged(ctx, topX, topY, b.x, b.y - 4, 12, 26, rand);
    // Two branches peeling off the main bolt
    for (let i = 0; i < 2; i++) {
      const t = 0.25 + rand() * 0.45;
      const sx = topX + (b.x - topX) * t, sy = topY + (b.y - topY) * t;
      jagged(ctx, sx, sy, sx + (rand() - 0.5) * 120, sy + 40 + rand() * 70, 5, 12, rand);
    }
  };
  // Glow, colour, hot white core.
  ctx.globalAlpha = alpha * 0.35; ctx.strokeStyle = ZAP; ctx.lineWidth = 16; path(); ctx.stroke();
  ctx.globalAlpha = alpha; ctx.strokeStyle = ZAP_DEEP; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = ZAP; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
  // Scorch glow on the ground
  ctx.globalAlpha = alpha * 0.6;
  const g = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, 46);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, ZAP); g.addColorStop(1, 'rgba(93,255,160,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(b.x, b.y, 46, 25, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

function easeOut(k) { return 1 - (1 - k) * (1 - k); }

// Overshooting pop, for lettering that slams in.
function popScale(k) {
  if (k < 0.18) { const t = k / 0.18; return 0.2 + 1.2 * t; }
  if (k < 0.3) { const t = (k - 0.18) / 0.12; return 1.4 - 0.4 * t; }
  return 1;
}

function seeded(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function drawStar(ctx, x, y, r, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i / 10) * TAU - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawHeart(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.7, y - s * 1.3, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.3, x + s * 1.6, y - s * 0.1, x, y + s * 0.9);
  ctx.fill();
}

// A comic sound word: big ones slam in over a halftone starburst, small ones
// float up. All lettering is heavy, outlined and slightly skewed.
function drawWord(ctx, w) {
  const k = w.age / w.life;
  const scale = popScale(k) * w.size;
  const alpha = k > 0.75 ? (1 - k) / 0.25 : 1;
  const rise = w.big ? -10 * easeOut(k) : -26 * easeOut(k);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(w.x, w.y + rise);
  ctx.rotate(w.rot);
  ctx.scale(scale, scale);
  ctx.transform(1, 0, -0.12, 1, 0, 0);

  const fontSize = w.big ? 26 : 13;
  ctx.font = `900 ${fontSize}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(w.text).width;

  if (w.big) {
    const rx = tw / 2 + 22;
    const ry = fontSize + 6;
    const rand = seeded(Math.floor(w.seed));
    const spikes = 16;
    const burst = () => {
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * TAU;
        const out = i % 2 === 0 ? 1.15 + rand() * 0.25 : 0.78;
        ctx.lineTo(Math.cos(a) * rx * out, Math.sin(a) * ry * out);
      }
      ctx.closePath();
    };
    // Red outer burst, then the yellow one with a heavy ink line
    ctx.fillStyle = C.red5;
    ctx.save(); ctx.scale(1.12, 1.18); burst(); ctx.fill(); ctx.restore();
    ctx.fillStyle = w.color;
    ctx.strokeStyle = w.ink;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    burst(); ctx.fill(); ctx.stroke();
    // Halftone dots, clipped to the burst
    ctx.save();
    burst(); ctx.clip();
    ctx.fillStyle = 'rgba(208, 120, 30, 0.35)';
    for (let gx = -rx; gx < rx; gx += 6) {
      for (let gy = -ry * 1.3; gy < ry * 1.3; gy += 6) {
        const d = Math.hypot(gx / rx, gy / ry);
        const dot = Math.max(0, (d - 0.35) * 2.4);
        if (dot > 0) { ctx.beginPath(); ctx.arc(gx + ((gy / 6) % 2 ? 3 : 0), gy, dot, 0, TAU); ctx.fill(); }
      }
    }
    ctx.restore();
  }

  // Lettering: drop shadow, thick ink outline, then fill.
  ctx.lineJoin = 'round';
  ctx.lineWidth = w.big ? 7 : 4;
  ctx.strokeStyle = w.ink;
  ctx.fillStyle = w.ink;
  ctx.fillText(w.text, 2.5, 3);
  ctx.strokeText(w.text, 0, 0);
  ctx.fillStyle = w.big ? '#ffffff' : w.color;
  ctx.fillText(w.text, 0, 0);
  if (w.big) {
    // A lighter top half, like printed lettering
    ctx.save();
    ctx.beginPath(); ctx.rect(-tw, -fontSize, tw * 2, fontSize * 0.9); ctx.clip();
    ctx.fillStyle = C.yellow2;
    ctx.fillText(w.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
