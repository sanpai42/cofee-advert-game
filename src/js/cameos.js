// Passers-by outside the fence, each busy with something on a loop: famous
// faces on their day off. Scenery only; drawn live (they move), and only
// the ones in view. Feet are at (0, 0); `band` says what they stand behind:
// 'near' is the top sidewalk (behind the railing, in front of the traffic),
// 'walk' is the walkway round the other three sides.

import { C } from './brand.js';
import { INK, inked, inkLine, hardShadow } from './press.js';
import { CONFIG } from './config.js';

const { w: W, h: H } = CONFIG.world;
const TAU = Math.PI * 2;
const SKIN = ['#f1c7a5', '#c98b5e', '#8d5a3b', '#e8b38c'];
const RED = '#d4282c';
const BLUE = '#2b4fb8';

const cyc = (t, period, offset = 0) => (((t + offset) % period) + period) % period;
const font = (px) => `800 ${px}px "DM Sans", system-ui, sans-serif`;

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function circle(g, x, y, r, fill, w = 1.8) { g.beginPath(); g.arc(x, y, r, 0, TAU); inked(g, fill, w); }
function box(g, x, y, w, h, fill, lw = 1.6) { g.beginPath(); g.rect(x, y, w, h); inked(g, fill, lw); }
function dot(g, x, y, r, fill = INK) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function line(g, x0, y0, x1, y1, color = INK, w = 1.2) {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
}
function limb(g, x0, y0, x1, y1, color, w = 2.6) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); inkLine(g, color, w, 1); }
function star(g, x, y, r, fill) {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2, k = i % 2 ? r * 0.4 : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.closePath(); inked(g, fill, 1);
}
function word(g, text, x, y, px, fill) {
  g.font = font(px); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 3; g.strokeText(text, x, y);
  g.fillStyle = fill; g.fillText(text, x, y);
}
// Two legs; `phase` swings them for a walk.
function legs(g, color, phase = null, x = 0) {
  const s = phase === null ? 0 : Math.sin(phase) * 1.8;
  box(g, x - 5 + s, -10, 4, 10, color, 1.5);
  box(g, x + 1 - s, -10, 4, 10, color, 1.5);
}
function eyes(g, y, dx = 0, x = 0) { dot(g, x - 2.6 + dx, y, 1.1); dot(g, x + 2.6 + dx, y, 1.1); }

export const CAMEOS = [
  // ---- top sidewalk ---------------------------------------------------
  // Clark, mid-change in a phone booth: it rattles, the cape won't stay in.
  { band: 'near', x: 300, y: -6, r: 34, draw(g, t) {
    const shake = cyc(t, 3.2) < 0.8 ? Math.sin(t * 42) * 0.7 : 0;
    hardShadow(g, 4, 1, 12, 3);
    // His glasses and tie, already off.
    g.strokeStyle = INK; g.lineWidth = 1.1;
    for (const ex of [-17, -11]) { g.beginPath(); g.arc(ex, -1, 2.2, 0, TAU); g.stroke(); }
    line(g, -14.8, -1, -13.2, -1, INK, 1.1);
    g.beginPath(); g.moveTo(14, 1); g.lineTo(22, -2); g.lineTo(23, 0); g.lineTo(15, 2.5); g.closePath(); inked(g, '#2b3a55', 1);
    g.save(); g.translate(shake, 0);
    const w = Math.sin(t * 7) * 2.5;
    g.beginPath(); g.moveTo(10, -28); g.quadraticCurveTo(20 + w, -27, 19 + w, -16); g.quadraticCurveTo(24 + w, -11, 21 + w * 0.5, -5); g.lineTo(10, -10); g.closePath(); inked(g, RED, 1.6);
    box(g, -10, -44, 20, 44, '#bfe3f2', 2);
    // A blue arm and a red boot, glimpsed through the glass.
    g.fillStyle = BLUE; g.fillRect(-6, -27, 5, 10);
    g.fillStyle = RED; g.fillRect(1, -9, 6, 8);
    line(g, -10, -30, 10, -30, '#8a8f99', 2); line(g, -10, -14, 10, -14, '#8a8f99', 2); line(g, 0, -44, 0, 0, '#8a8f99', 2);
    box(g, -10, -44, 20, 44, null, 2);
    box(g, -8, -49, 16, 6, '#8a8f99', 1.4);
    g.restore();
  } },
  // Harry, at the stop for platform nine and three-quarters, practising
  // charms on the bus that won't stop. Hedwig keeps an eye on the road.
  { band: 'near', x: 690, y: -5, r: 34, draw(g, t) {
    g.beginPath(); g.moveTo(-18, 0); g.lineTo(-18, -44); inkLine(g, '#8a8f99', 2.4, 1);
    rr(g, -27, -56, 18, 13, 3); inked(g, '#5b8fd6', 1.6);
    g.fillStyle = '#ffffff'; g.font = font(7); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('9¾', -18, -49.5);
    const look = cyc(t, 5) < 1.4 ? 1.2 : 0;
    g.beginPath(); g.ellipse(-18, -61, 4.5, 5, 0, 0, TAU); inked(g, '#ffffff', 1.4);
    g.fillStyle = 'rgba(27,27,27,0.35)'; for (const [sx, sy] of [[-19.5, -58], [-16.5, -58.5], [-18, -57]]) { g.fillRect(sx, sy, 1.2, 0.8); }
    dot(g, -19.6 + look, -62, 0.9); dot(g, -16.4 + look, -62, 0.9);
    dot(g, -18 + look * 0.6, -60.3, 0.7, C.yellow7);
    hardShadow(g, 3, 1, 10, 3);
    g.beginPath(); g.moveTo(-9, 0); g.lineTo(-6, -22); g.lineTo(6, -22); g.lineTo(9, 0); g.closePath(); inked(g, '#24212b', 1.8);
    // House scarf.
    box(g, -6, -23, 12, 4, '#a3262a', 1.2);
    box(g, -5, -20, 4, 10, '#a3262a', 1.2);
    g.fillStyle = C.yellow6; g.fillRect(-4.6, -17, 3.2, 1.6); g.fillRect(-4.6, -13, 3.2, 1.6);
    // The wand: a flick every couple of seconds, and sparks.
    const c = cyc(t, 2.4);
    const a = -0.5 - Math.sin(Math.min(c, 0.8) / 0.8 * Math.PI) * 0.9;
    g.save(); g.translate(5, -19); g.rotate(a);
    limb(g, 0, 0, 7, 0, '#24212b', 3);
    line(g, 7, 0, 16, 0, '#6b4a2a', 1.4);
    if (c > 0.3 && c < 1.3) {
      const k = (c - 0.3) / 1;
      for (let i = 0; i < 3; i++) { const aa = i * 2.1 + c * 4; star(g, 17 + Math.cos(aa) * k * 8, Math.sin(aa) * k * 8, 2.4 * (1 - k) + 0.6, C.yellow4); }
    }
    g.restore();
    circle(g, 0, -28, 7, SKIN[0]);
    g.beginPath();
    g.moveTo(-7.5, -27); g.lineTo(-7.2, -33); g.lineTo(-4, -36.5); g.lineTo(-1, -34.6); g.lineTo(1.2, -37.2);
    g.lineTo(4, -34.8); g.lineTo(7.2, -35); g.lineTo(7.5, -28); g.lineTo(5, -31); g.lineTo(1, -30.6); g.lineTo(-3, -31.2); g.lineTo(-5, -29.5);
    g.closePath(); inked(g, '#1b1b1b', 1.2);
    g.strokeStyle = INK; g.lineWidth = 1.1;
    for (const ex of [-2.8, 2.8]) { g.beginPath(); g.arc(ex, -27, 2.2, 0, TAU); g.stroke(); }
    line(g, -0.6, -27, 0.6, -27, INK, 1.1);
    g.strokeStyle = '#c0392b'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(1.2, -31.6); g.lineTo(2.6, -30.4); g.lineTo(1.6, -30.2); g.lineTo(2.8, -28.8); g.stroke();
  } },
  // His neighbour from the forest, waiting at the same stop with his umbrella.
  { band: 'near', x: 742, y: -4, r: 40, draw(g, t) {
    hardShadow(g, 3, 1, 14, 3.5);
    g.save(); g.translate(0, -Math.abs(Math.sin(t * 2.2)) * 1.4);
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 4, -33); g.lineTo(s * 7, -43); g.lineTo(s * 10, -31); g.closePath(); inked(g, '#7d848c', 1.6); }
    g.beginPath(); g.ellipse(0, -17, 13, 17, 0, 0, TAU); inked(g, '#8f969e', 2);
    g.beginPath(); g.ellipse(0, -11, 9, 10, 0, 0, TAU); g.fillStyle = '#efe6cf'; g.fill();
    g.strokeStyle = '#7d848c'; g.lineWidth = 1.2;
    for (const [cx, cy] of [[-4, -16], [0, -17], [4, -16]]) { g.beginPath(); g.moveTo(cx - 1.6, cy + 1); g.lineTo(cx, cy - 0.8); g.lineTo(cx + 1.6, cy + 1); g.stroke(); }
    const blink = cyc(t, 4.3) < 0.16;
    for (const s of [-1, 1]) {
      if (blink) line(g, s * 4.5 - 2, -27, s * 4.5 + 2, -27, INK, 1.2);
      else { circle(g, s * 4.5, -27, 2.4, '#ffffff', 1.1); dot(g, s * 4.5, -27, 1.1); }
    }
    dot(g, 0, -25, 1.1);
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) line(g, s * 6.5, -24 + k, s * 12, -24.5 + k * 2, INK, 0.7);
    line(g, 10, -18, 10, -47, '#3a3a3a', 1.4);
    g.beginPath(); g.ellipse(-11.5, -14, 3.2, 6, 0.3, 0, TAU); inked(g, '#8f969e', 1.4);
    g.beginPath(); g.ellipse(11, -18, 3.2, 6, -0.3, 0, TAU); inked(g, '#8f969e', 1.4);
    g.beginPath();
    g.moveTo(-6, -47); g.quadraticCurveTo(10, -63, 26, -47);
    for (let x = 26; x > -6; x -= 8) g.quadraticCurveTo(x - 4, -50, x - 8, -47);
    g.closePath(); inked(g, '#2b2b2b', 1.6);
    g.restore();
    for (let i = 0; i < 3; i++) {
      const c = cyc(t, 1.9, i * 0.63);
      if (c < 0.45) { const k = c / 0.45; dot(g, -2 + i * 12 + (i - 1) * k * 7, -60 + k * k * 18 - k * 8, 1.2, '#9fd3ef'); }
    }
  } },

  // ---- left walkway ---------------------------------------------------
  // Three kids in a trench coat, trying to look like one grown-up.
  { band: 'walk', x: -17, y: 430, r: 36, draw(g, t) {
    hardShadow(g, 3, 1, 11, 3);
    for (const lx of [-8, -2, 4]) box(g, lx, -3, 4, 3, INK, 1);
    g.save(); g.rotate(Math.sin(t * 2.4) * 0.05);
    g.beginPath(); g.moveTo(-10, -2); g.lineTo(-9, -46); g.lineTo(9, -46); g.lineTo(10, -2); g.closePath(); inked(g, '#b89160', 1.8);
    g.fillStyle = '#8a6a43'; g.fillRect(-9.5, -26, 19, 3);
    g.fillStyle = INK; g.fillRect(-1, -40, 2, 30);
    const peek = Math.sin(t * 1.3) * 1.2;
    dot(g, -2.2 + peek, -18, 1.6, '#ffffff'); dot(g, 2.2 + peek, -18, 1.6, '#ffffff');
    dot(g, -2.2 + peek * 1.3, -18, 0.8); dot(g, 2.2 + peek * 1.3, -18, 0.8);
    circle(g, 0, -52, 7, SKIN[1]);
    g.fillStyle = INK; g.fillRect(-6, -54, 12, 3);
    g.strokeStyle = '#4a2f1d'; g.lineWidth = 2; g.beginPath(); g.moveTo(-3, -48); g.quadraticCurveTo(0, -50, 3, -48); g.stroke();
    g.beginPath(); g.ellipse(0, -58, 10, 2.5, 0, 0, TAU); inked(g, '#4a3a2a', 1.4);
    rr(g, -6, -64, 12, 7, 2); inked(g, '#4a3a2a', 1.4);
    g.restore();
  } },
  // A cardboard box that creeps along when nobody is looking.
  { band: 'walk', x: -17, y: 500, r: 40, move(t) {
    const cyc6 = cyc(t, 6), steps = Math.floor(t / 6) * 5 + Math.max(0, cyc6 - 1);
    return [-17, 500 + Math.sin(steps * 0.45) * 18, 1];
  }, draw(g, t) {
    hardShadow(g, 3, 1, 12, 3);
    box(g, -11, -16, 22, 16, '#c9995f', 1.8);
    g.beginPath(); g.moveTo(-11, -16); g.lineTo(-7, -20); g.lineTo(15, -20); g.lineTo(11, -16); g.closePath(); inked(g, '#ddb27a', 1.6);
    g.fillStyle = INK; g.fillRect(-6, -9, 12, 3);
    dot(g, -2.5, -7.5, 1, '#ffffff'); dot(g, 2.5, -7.5, 1, '#ffffff');
    const c = cyc(t, 6);
    if (c < 1) {
      const pop = Math.min(1, c / 0.12);
      g.save(); g.translate(0, -28); g.scale(pop, pop);
      rr(g, -4, -6, 8, 11, 2); inked(g, C.red5, 1.4);
      g.fillStyle = '#ffffff'; g.font = font(9); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 0, 0);
      g.restore();
    }
  } },
  // The child, hovering in his pram, using the Force on a pebble.
  { band: 'walk', x: -18, y: 1165, r: 30, draw(g, t) {
    const h = 7 + Math.sin(t * 2) * 1.6;
    hardShadow(g, 2, 1, 10 - h * 0.3, 2.6);
    const c = cyc(t, 4.5), force = c < 2;
    if (force) {
      const k = Math.min(1, c / 1.2);
      dot(g, 12, -2 - k * 14 + Math.sin(t * 9) * 0.6, 1.8, '#9aa0a8');
    } else dot(g, 12, -2, 1.8, '#9aa0a8');
    g.save(); g.translate(0, -h);
    g.beginPath(); g.moveTo(-11, -10); g.quadraticCurveTo(0, 7, 11, -10); g.closePath(); inked(g, '#c9ced6', 1.8);
    g.beginPath(); g.ellipse(0, -10, 11, 3, 0, 0, TAU); inked(g, '#aab0b9', 1.4);
    g.beginPath(); g.ellipse(0, -11, 6, 3, 0, 0, TAU); inked(g, '#a07c55', 1.3);
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(s * 4.5, -18.5); g.quadraticCurveTo(s * 12, -22, s * 16, -17.5); g.quadraticCurveTo(s * 10, -15, s * 4.5, -15); g.closePath(); inked(g, '#9bc48a', 1.3);
    }
    g.beginPath(); g.ellipse(0, -17, 6, 5.2, 0, 0, TAU); inked(g, '#9bc48a', 1.5);
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 2.4, -17, 1.4, 1.8, 0, 0, TAU); g.fillStyle = INK; g.fill(); dot(g, s * 2.4 + 0.4, -17.6, 0.45, '#ffffff'); }
    if (force) limb(g, 6, -12, 10, -18, '#9bc48a', 1.8);
    g.restore();
  } },

  // ---- right walkway --------------------------------------------------
  // The alien girl's ride, parked with a ticket; its lights chase round.
  { band: 'walk', x: W + 27, y: 250, r: 30, draw(g, t) {
    hardShadow(g, 4, 2, 22, 5);
    for (const lx of [-12, 12]) limb(g, lx, -6, lx * 1.3, 0, '#8a8f99', 2);
    g.beginPath(); g.ellipse(0, -18, 10, 9, 0, Math.PI, 0); inked(g, '#d9c8ff', 1.8);
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(-4, -22, 2, 3, -0.5, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(0, -11, 24, 7, 0, 0, TAU); inked(g, '#bfc4cf', 2);
    const on = Math.floor(t * 6) % 5;
    for (let i = -2; i <= 2; i++) dot(g, i * 8, -10, i + 2 === on ? 2.2 : 1.5, i + 2 === on ? C.yellow4 : '#b388ff');
    g.save(); g.translate(4, -22); g.rotate(0.3 + Math.sin(t * 3) * 0.08); box(g, -3, -4, 6, 8, C.yellow4, 1); g.restore();
  } },
  // A plumber, popping up out of a manhole for a coin: the cover slides
  // aside, up he comes, and back down he goes.
  { band: 'walk', x: W + 17, y: 318, r: 40, draw(g, t) {
    const c = cyc(t, 5);
    // Cover: slides off (0-0.3), stays off, slides back (2.4-2.7).
    const off = c < 0.3 ? c / 0.3 : c < 2.4 ? 1 : c < 2.7 ? 1 - (c - 2.4) / 0.3 : 0;
    const up = c < 0.3 ? 0 : c < 0.65 ? (c - 0.3) / 0.35 : c < 2 ? 1 : c < 2.35 ? 1 - (c - 2) / 0.35 : 0;
    // The hole and its rim.
    g.beginPath(); g.ellipse(0, 0, 11, 5.5, 0, 0, TAU); inked(g, '#8a8f99', 1.8);
    g.beginPath(); g.ellipse(0, 0.6, 8.6, 4, 0, 0, TAU); g.fillStyle = '#1f2430'; g.fill();
    if (up > 0) {
      // Clip to everything above the hole's middle, plus the hole itself.
      g.save();
      g.beginPath(); g.rect(-16, -80, 32, 80); g.ellipse(0, 0.6, 8.6, 4, 0, 0, Math.PI); g.clip();
      g.translate(0, (1 - up) * 34);
      rr(g, -7, -15, 14, 15, 4); inked(g, '#e53935', 1.6);
      box(g, -6, -9, 12, 9, '#3b5fc0', 1.3);
      line(g, -4, -15, -4, -9, '#3b5fc0', 2); line(g, 4, -15, 4, -9, '#3b5fc0', 2);
      dot(g, -4, -10.5, 0.9, C.yellow6); dot(g, 4, -10.5, 0.9, C.yellow6);
      // Elbows on the rim once he's up.
      if (up > 0.9) { dot(g, -9, -2, 2.6, '#ffffff'); dot(g, 9, -2, 2.6, '#ffffff'); g.strokeStyle = INK; g.lineWidth = 1.2; for (const sx of [-9, 9]) { g.beginPath(); g.arc(sx, -2, 2.6, 0, TAU); g.stroke(); } }
      circle(g, 0, -21, 7, SKIN[0]);
      eyes(g, -20.5, 0.6);
      dot(g, 0.6, -18.6, 1.8, '#e8a07c');
      g.beginPath(); g.ellipse(0.6, -16.8, 4.4, 1.5, 0, 0, TAU); g.fillStyle = '#3a2414'; g.fill();
      g.beginPath(); g.arc(0, -23.4, 7.4, Math.PI, 0); g.lineTo(10, -23.4); g.lineTo(10, -22); g.lineTo(-7.4, -22); g.closePath(); inked(g, '#e53935', 1.4);
      dot(g, 0, -26.5, 2, '#ffffff');
      g.restore();
      // The rim's front edge, over him.
      g.beginPath(); g.ellipse(0, 0, 11, 5.5, 0, 0.1, Math.PI - 0.1); g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke();
      if (c > 0.65 && c < 2) {
        const k = (c - 0.65) / 1.35;
        const cy = -38 - Math.sin(k * Math.PI) * 12;
        g.beginPath(); g.ellipse(0, cy, 3.2 * Math.abs(Math.cos(t * 9)) + 0.6, 3.6, 0, 0, TAU); inked(g, C.yellow6, 1.2);
      }
    }
    // The cast-iron cover, slid aside (and lifted a touch while it moves).
    const cx = off * 13, lift = off > 0 && off < 1 ? 2 : 0;
    g.beginPath(); g.ellipse(cx, -lift, 10, 5, 0, 0, TAU); inked(g, '#6f7480', 1.6);
    g.strokeStyle = 'rgba(27,27,27,0.45)'; g.lineWidth = 0.8;
    g.beginPath();
    for (const k of [-4, 0, 4]) { g.moveTo(cx + k, -lift - 4.2 + Math.abs(k) * 0.15); g.lineTo(cx + k, -lift + 4.2 - Math.abs(k) * 0.15); }
    for (const k of [-2, 2]) { g.moveTo(cx - 8.6, -lift + k); g.lineTo(cx + 8.6, -lift + k); }
    g.stroke();
  } },
  // A kid in a dinosaur suit, roaring at the traffic.
  { band: 'walk', x: W + 15, y: 1010, r: 30, draw(g, t) {
    hardShadow(g, 3, 1, 12, 3);
    const c = cyc(t, 3.6), roar = c < 1.1;
    const wag = Math.sin(t * 4) * 2;
    g.beginPath(); g.moveTo(6, -8); g.quadraticCurveTo(16, -6 + wag, 22, -1 + wag); g.lineTo(6, -3); g.closePath(); inked(g, '#4fa565', 1.6);
    legs(g, '#4fa565');
    rr(g, -8, -26, 16, 18, 5); inked(g, '#4fa565', 1.8);
    g.beginPath(); g.ellipse(0, -16, 4, 6, 0, 0, TAU); g.fillStyle = C.yellow4; g.fill();
    if (roar) { limb(g, -7, -22, -12, -31, '#4fa565', 2.6); limb(g, 7, -22, 12, -31, '#4fa565', 2.6); }
    else { limb(g, -7, -22, -9, -14, '#4fa565', 2.6); limb(g, 7, -22, 9, -14, '#4fa565', 2.6); }
    circle(g, 0, -32, 9, '#4fa565');
    circle(g, 0, -31, 5.5, SKIN[2], 1.4);
    eyes(g, -32, 0, 0);
    if (roar) { g.beginPath(); g.ellipse(0, -29, 2, 1.6, 0, 0, TAU); g.fillStyle = INK; g.fill(); }
    for (const [sx, sy] of [[-5, -40], [0, -42], [5, -40]]) { g.beginPath(); g.moveTo(sx - 2.5, sy + 2); g.lineTo(sx, sy - 3); g.lineTo(sx + 2.5, sy + 2); g.closePath(); inked(g, C.yellow6, 1.2); }
    if (roar) word(g, 'RAWR!', -4, -50 - Math.min(1, c / 0.2) * 3, 8, C.yellow6);
  } },
  // Him, in the striped jumper and bobble hat, waving. Found him?
  { band: 'walk', x: W + 18, y: 1296, r: 30, draw(g, t) {
    hardShadow(g, 3, 1, 9, 3);
    legs(g, '#3b5fc0');
    g.save(); rr(g, -7, -22, 14, 13, 4); g.fillStyle = '#ffffff'; g.fill(); g.clip();
    g.fillStyle = '#e53935'; for (let y = -21; y < -9; y += 4) g.fillRect(-8, y, 16, 2);
    g.restore(); rr(g, -7, -22, 14, 13, 4); inked(g, null, 1.8);
    limb(g, 6, -19, 11 + Math.sin(t * 7) * 1.5, -30, '#e53935', 2.4);
    dot(g, 11 + Math.sin(t * 7) * 1.5, -31, 1.8, SKIN[0]);
    limb(g, -6, -19, -8, -11, '#e53935', 2.4);
    circle(g, 0, -28, 7, SKIN[0]);
    g.strokeStyle = INK; g.lineWidth = 1;
    for (const ex of [-2.8, 2.8]) { g.beginPath(); g.arc(ex, -27.5, 2.1, 0, TAU); g.stroke(); }
    g.beginPath(); g.arc(0, -25, 2.2, 0.2, Math.PI - 0.2); g.stroke();
    g.save(); g.beginPath(); g.arc(0, -31, 7.3, Math.PI, 0); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.clip();
    g.fillStyle = '#e53935'; for (let y = -38; y < -31; y += 3) g.fillRect(-8, y, 16, 1.5);
    g.restore(); g.beginPath(); g.arc(0, -31, 7.3, Math.PI, 0); g.closePath(); inked(g, null, 1.4);
    circle(g, 0, -39, 2.4, '#e53935', 1.2);
  } },

  // ---- bottom walkway -------------------------------------------------
  // Spider-Man on his lunch break: mask rolled up, sandwich in hand.
  { band: 'walk', x: 196, y: H + 20, r: 36, draw(g, t) {
    hardShadow(g, 3, 1, 24, 4);
    box(g, -22, -27, 44, 7, '#c8632f', 1.6);
    box(g, -20, -20, 3, 20, '#8a5a30', 1.4); box(g, 17, -20, 3, 20, '#8a5a30', 1.4);
    rr(g, -6, -29, 12, 15, 4); inked(g, RED, 1.8);
    g.fillStyle = BLUE; g.fillRect(-5.5, -22, 2.2, 7); g.fillRect(3.3, -22, 2.2, 7);
    g.strokeStyle = 'rgba(27,27,27,0.5)'; g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(0, -29); g.lineTo(0, -15); g.moveTo(-5, -25); g.lineTo(5, -25); g.moveTo(-5, -20); g.lineTo(5, -20); g.stroke();
    box(g, -22, -15, 44, 5, '#c8632f', 1.6);
    box(g, -6, -12, 5, 5, BLUE, 1.4); box(g, 1, -12, 5, 5, BLUE, 1.4);
    box(g, -6, -8, 4.5, 8, RED, 1.4); box(g, 1.5, -8, 4.5, 8, RED, 1.4);
    limb(g, -5, -25, -9, -15, RED);
    circle(g, 0, -35, 7, RED);
    g.save(); g.beginPath(); g.arc(0, -35, 7, 0, TAU); g.clip();
    g.fillStyle = SKIN[0]; g.fillRect(-8, -33, 16, 9);
    g.strokeStyle = 'rgba(27,27,27,0.55)'; g.lineWidth = 0.6;
    for (const a of [-2.4, -1.57, -0.74]) { g.beginPath(); g.moveTo(0, -38); g.lineTo(Math.cos(a) * 9, -38 + Math.sin(a) * 9); g.stroke(); }
    g.beginPath(); g.arc(0, -38, 4, Math.PI, TAU); g.stroke();
    g.restore();
    g.beginPath(); g.arc(0, -35, 7, 0, TAU); inked(g, null, 1.8);
    line(g, -6.8, -33, 6.8, -33, INK, 1.2);
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 3, -36.5, 2.4, 1.5, s * 0.5, 0, TAU); inked(g, '#ffffff', 1.2); }
    const c = cyc(t, 3.2), k = c < 1 ? Math.sin((c / 1) * Math.PI) : 0;
    const chew = c > 0.5 && c < 1.6 ? Math.abs(Math.sin(t * 14)) : 0;
    g.beginPath(); g.ellipse(0, -29.5, 1.8, 0.5 + chew * 1, 0, 0, TAU); g.fillStyle = INK; g.fill();
    const hx = 8 - k * 6, hy = -15 - k * 13;
    limb(g, 5, -25, hx, hy, RED);
    box(g, hx - 4.5, hy - 3.5, 9, 2.4, '#e8c27a', 1);
    g.fillStyle = '#6cc04a'; g.fillRect(hx - 4.5, hy - 1.2, 9, 1.2);
    g.fillStyle = '#e57373'; g.fillRect(hx - 3.5, hy - 0.4, 7, 1);
    box(g, hx - 4.5, hy + 0.6, 9, 2.4, '#e8c27a', 1);
  } },
  // Jim and Pam, out for a stroll hand in hand. Every so often, Jim looks
  // straight at the camera.
  { band: 'walk', x: 430, y: H + 22, r: 34, move(t) {
    const span = 330, p = cyc(t * 14, span * 2);
    return [430 + (p < span ? p : span * 2 - p), H + 22, p < span ? 1 : -1];
  }, draw(g, t, dir) {
    const ph = t * 8;
    const look = cyc(t, 7) < 1.4;
    g.save(); g.scale(dir, 1);
    // Pam, on the far side.
    g.save(); g.translate(-8, -Math.abs(Math.sin(ph)) * 0.8);
    hardShadow(g, 3, 1, 8, 2.6);
    legs(g, '#3a3a3a', ph);
    g.beginPath(); g.moveTo(-6, -8); g.lineTo(-5, -14); g.lineTo(5, -14); g.lineTo(6, -8); g.closePath(); inked(g, '#4a5a7a', 1.4);
    rr(g, -6, -23, 12, 10, 4); inked(g, '#e59bb0', 1.6);
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-2, -23); g.lineTo(0, -19); g.lineTo(2, -23); g.closePath(); g.fill();
    limb(g, 4, -20, 7, -13, '#e59bb0', 2.4);
    g.beginPath(); g.ellipse(-1, -27, 8, 8.5, 0, 0, TAU); inked(g, '#8a4b2a', 1.4);
    circle(g, 0, -28, 6.6, SKIN[0]);
    eyes(g, -28, 1.2);
    g.beginPath(); g.arc(0.5, -32, 6.8, Math.PI * 1.05, Math.PI * 1.95); g.lineTo(5, -31); g.quadraticCurveTo(0, -33.5, -6, -30); g.closePath(); inked(g, '#8a4b2a', 1.2);
    g.restore();
    // Jim, taller.
    g.save(); g.translate(8, -Math.abs(Math.sin(ph + 1.2)) * 0.8);
    hardShadow(g, 3, 1, 8, 2.6);
    g.scale(1, 1.1);
    legs(g, '#2e3440', ph + Math.PI);
    rr(g, -6.5, -24, 13, 14, 4); inked(g, '#f4f4f4', 1.6);
    g.beginPath(); g.moveTo(-1, -24); g.lineTo(1, -24); g.lineTo(1.6, -14); g.lineTo(0, -12.5); g.lineTo(-1.6, -14); g.closePath(); inked(g, '#2b3a55', 1);
    limb(g, -5, -21, -7, -13, '#f4f4f4', 2.4);
    circle(g, 0, -29, 6.8, SKIN[0]);
    if (look) {
      eyes(g, -29, -1);
      line(g, -5, -32.6, -2, -33.2, INK, 0.9); line(g, 1, -33.6, 3.6, -33, INK, 0.9);
      line(g, -2.5, -25.5, 1.5, -25.5, INK, 1);
    } else {
      eyes(g, -29, 1.4);
    }
    g.beginPath(); g.moveTo(-7, -28); g.quadraticCurveTo(-7.5, -36.5, 0, -36.5); g.quadraticCurveTo(7.5, -36.5, 7.2, -30); g.quadraticCurveTo(3, -33.5, -2, -32.4); g.quadraticCurveTo(-5, -31.6, -7, -28); g.closePath(); inked(g, '#6b4a2e', 1.2);
    g.restore();
    dot(g, 0, -14, 1.6, SKIN[0]);
    g.restore();
  } },
  // The White Rabbit, very late, hopping and checking his watch.
  { band: 'walk', x: 990, y: H + 24, r: 34, draw(g, t) {
    const hop = Math.abs(Math.sin(t * 5)) * 3;
    hardShadow(g, 3, 1, 9 - hop * 0.6, 3);
    const c = cyc(t, 4), late = c < 1.1;
    g.save(); g.translate(0, -hop);
    for (const lx of [-5, 1]) { g.beginPath(); g.ellipse(lx + 2, -2, 4, 2.2, 0, 0, TAU); inked(g, '#ffffff', 1.4); }
    rr(g, -7, -22, 14, 19, 6); inked(g, '#ffffff', 1.8);
    g.beginPath(); g.moveTo(-6, -20); g.lineTo(6, -20); g.lineTo(5, -9); g.lineTo(-5, -9); g.closePath(); inked(g, RED, 1.4);
    const wx = late ? 6 : 9, wy = late ? -24 : -14;
    limb(g, 5, -17, wx, wy + 2, '#ffffff', 2.2);
    circle(g, wx, wy, 3.2, C.yellow6, 1.4);
    line(g, wx, wy, wx, wy - 2.2, INK, 0.9); line(g, wx, wy, wx + 1.5, wy, INK, 0.9);
    circle(g, 0, -28, 7, '#ffffff');
    for (const ex of [-3, 3]) {
      g.beginPath(); g.ellipse(ex, -42, 2.6, 9, ex * 0.04, 0, TAU); inked(g, '#ffffff', 1.6);
      g.beginPath(); g.ellipse(ex, -42, 1, 6, ex * 0.04, 0, TAU); g.fillStyle = '#f49ac1'; g.fill();
    }
    eyes(g, -29, late ? 1.4 : 0);
    dot(g, 0, -26.5, 1.1, '#f49ac1');
    g.restore();
    if (late) word(g, 'LATE!', -14, -52, 8, C.red5);
  } }
];

export function drawCameos(ctx, cam, band, t) {
  for (const cm of CAMEOS) {
    if (cm.band !== band) continue;
    let x = cm.x, y = cm.y, dir = 1;
    if (cm.move) [x, y, dir] = cm.move(t);
    const r = cm.r;
    if (x - r > cam.left + cam.viewW || x + r < cam.left || y - r * 2 > cam.top + cam.viewH || y + r * 0.5 < cam.top) continue;
    ctx.save();
    ctx.translate(x, y);
    cm.draw(ctx, t, dir);
    ctx.restore();
  }
}
