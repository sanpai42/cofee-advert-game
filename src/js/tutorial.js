// The quest card's two how-to panels, acted out with the game's own art:
// a drag sends Latte after a panicking student, and walking up to one
// charges an auto-BONK. Each panel is a small looping canvas, so it stays
// crisp at any size and costs a few KB instead of a GIF's hundreds.
// It only runs while the quest card is up.

import { Player } from './player.js';
import { createStudents, drawStudent, bonk } from './students.js';
import { FX } from './fx.js';
import { INK, PAPER, dots, inked } from './press.js';
import { C } from './brand.js';
import { CONFIG } from './config.js';

const TAU = Math.PI * 2;
// Scene size in world units; each canvas fits this height.
const SCENE_H = 118;
const GROUND_Y = 98; // where feet stand
const SCENE_W = 196; // width the action is laid out in
const FADE = 0.18;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (k) => k * k * (3 - 2 * k);

function makeStudent(i) {
  const s = createStudents()[i];
  s.z = 0; s.activity = 'wander'; s.state = 'idle';
  return s;
}

// Lawn on top, a footpath strip along the bottom; `scroll` slides the ground
// past so a runner held mid-panel still reads as running.
function drawGround(ctx, x0, x1, scroll) {
  const w = x1 - x0;
  ctx.fillStyle = '#bde3a0';
  ctx.fillRect(x0, 0, w, SCENE_H);
  const off = scroll % 56;
  ctx.save();
  ctx.translate(-off, 0);
  ctx.fillStyle = dots(ctx, '#8fcf7c', { cell: 7, r: 1.7, angle: 0.5 });
  ctx.fillRect(x0 + off, 0, w, SCENE_H);
  ctx.restore();
  // Grass tufts, scrolling with the lawn.
  ctx.strokeStyle = '#2f7a46'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  for (let x = Math.floor((x0 + scroll) / 70) * 70 - scroll + 30; x < x1 + 20; x += 70) {
    ctx.beginPath();
    ctx.moveTo(x, 44); ctx.lineTo(x - 3, 36);
    ctx.moveTo(x + 3, 44); ctx.lineTo(x + 4, 34);
    ctx.moveTo(x + 6, 44); ctx.lineTo(x + 10, 38);
    ctx.stroke();
  }
  const top = GROUND_Y - 22, bot = GROUND_Y + 14;
  ctx.fillStyle = PAPER; ctx.fillRect(x0, top, w, bot - top);
  ctx.save();
  ctx.translate(-(scroll % 64), 0);
  ctx.fillStyle = dots(ctx, '#e8cf8f', { cell: 8, r: 1.3, angle: 0.26 });
  ctx.fillRect(x0 + (scroll % 64), top, w, bot - top);
  ctx.restore();
  ctx.fillStyle = INK; ctx.fillRect(x0, top - 2, w, 2.4); ctx.fillRect(x0, bot, w, 2.4);
}

// A white glove, pointing: the index fingertip at (x, y), the other
// fingers curled, the thumb along them, and a rolled cuff.
function drawGlove(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.3);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const hand = new Path2D();
  // Index finger: tip, down its right side to the first knuckle.
  hand.moveTo(-3.6, 4);
  hand.bezierCurveTo(-3.6, -1.2, 3.6, -1.2, 3.6, 4);
  hand.lineTo(3.9, 12.5);
  // Curled fingers: three soft knuckles stepping out and down.
  hand.bezierCurveTo(6.5, 11, 10.2, 11.8, 10, 14.6);
  hand.bezierCurveTo(12.4, 15, 12.6, 18.6, 10.4, 19.4);
  hand.bezierCurveTo(12.4, 20.4, 12, 23.8, 9.6, 24.2);
  hand.bezierCurveTo(10.6, 26.2, 9, 28.6, 6.6, 28.6);
  // Heel of the hand down to the wrist.
  hand.bezierCurveTo(5.8, 30.4, 5.4, 31.4, 5.2, 32.6);
  hand.lineTo(-5.4, 32.6);
  // Left side up to the thumb, which lies along the curled fingers.
  hand.bezierCurveTo(-6.8, 29, -8.4, 25.8, -8.6, 22.4);
  hand.bezierCurveTo(-8.8, 19.2, -8.8, 16.6, -7.4, 15.6);
  hand.bezierCurveTo(-6.2, 14.8, -4.4, 15.4, -3.8, 17.2);
  hand.lineTo(-3.7, 12.5);
  hand.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill(hand);
  // Shade down the right side
  ctx.save(); ctx.clip(hand);
  ctx.fillStyle = dots(ctx, '#aeb7bd', { cell: 3.2, r: 0.9, angle: 0.5 });
  ctx.beginPath(); ctx.ellipse(12, 22, 6.5, 14, 0, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.stroke(hand);
  // Small notches where the curled fingers meet, at the knuckle edge only.
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(7.6, 14.7); ctx.lineTo(10, 14.7);
  ctx.moveTo(8.2, 19.5); ctx.lineTo(10.4, 19.4);
  ctx.moveTo(7.6, 24.2); ctx.lineTo(9.6, 24.2);
  ctx.stroke();
  // Cuff: a soft rolled band.
  const cuff = new Path2D();
  cuff.moveTo(-7, 32); cuff.bezierCurveTo(-7.6, 35.4, -7.4, 37.6, -6.6, 38.6);
  cuff.lineTo(7, 38.6); cuff.bezierCurveTo(7.8, 37.6, 7.8, 35.4, 7.2, 32);
  cuff.bezierCurveTo(2.4, 33.4, -2.4, 33.4, -7, 32);
  ctx.fillStyle = '#ffffff'; ctx.fill(cuff);
  ctx.lineWidth = 1.7; ctx.stroke(cuff);
  ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-6.6, 35.4); ctx.bezierCurveTo(-2, 36.4, 2, 36.4, 7.2, 35.4); ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------ scenes

// Drag to chase: a finger drags right, Latte takes off after a student.
function chaseScene() {
  const LOOP = 2.8;
  const p = new Player(0, 0);
  const s = makeStudent(3);
  let t, scroll;
  const reset = () => {
    t = 0; scroll = 0;
    p.reset(104, GROUND_Y); p.face = 1;
    Object.assign(s, { x: 168, y: GROUND_Y, vx: 0, vy: 0, hx: -1, hy: 0, state: 'idle', t: 0, bubble: 0, anim: 0 });
  };
  reset();
  return {
    loop: LOOP,
    step(dt) {
      t += dt;
      if (t >= LOOP) reset();
      const drag = ease(clamp01((t - 0.35) / 0.25)) * (1 - ease(clamp01((t - 2.25) / 0.2)));
      // Latte: speeds up with the drag; the ground scrolls under her.
      const v = CONFIG.player.speed * 0.9 * drag;
      p.vx = v; p.vy = 0;
      p.walk += dt * (v / CONFIG.player.speed) * 14;
      if (v > 30 && Math.floor((p.walk - dt * 14) / Math.PI) !== Math.floor(p.walk / Math.PI)) p.squash = Math.max(p.squash, 0.12);
      p.squash = Math.max(0, p.squash - dt * 1.4);
      p.updateSwing(dt, {});
      // Hold her near the left third, creeping forward as she gains.
      p.x = 104 + 12 * ease(clamp01((t - 0.6) / 1.6));
      scroll += v * dt * 0.62;
      // The student spots her, startles, then flees with arms up.
      s.anim += dt;
      if (t > 0.5 && s.state === 'idle') { s.state = 'alert'; s.t = 0; s.bubble = 0.9; }
      s.t += dt;
      s.bubble = Math.max(0, s.bubble - dt);
      if (s.state === 'alert' && s.t > 0.28) { s.state = 'flee'; s.hx = 1; }
      // Running flat out, but Latte is faster: the gap closes.
      s.vx = s.state === 'flee' ? 160 * drag + 20 : 0;
      s.x = 168 - 8 * ease(clamp01((t - 0.8) / 1.4));
    },
    get t() { return t; },
    draw(ctx, x0, x1) {
      drawGround(ctx, x0, x1, scroll);
      drawStudent(ctx, s);
      p.draw(ctx, t);
      // The drag: a big ring, and a gloved finger pulling the dot toward
      // the student.
      const cx = 32, cy = 48, r = 25;
      const drag = ease(clamp01((t - 0.35) / 0.25)) * (1 - ease(clamp01((t - 2.25) / 0.2)));
      const down = ease(clamp01((t - 0.12) / 0.14)) * (1 - ease(clamp01((t - 2.42) / 0.14)));
      const dx = cx + drag * r;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.35 + 0.25 * down})`; ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.setLineDash([]);
      // Speed lines trailing the dot while it's pulled.
      if (drag > 0.5 && t < 2.25) {
        ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        for (const [oy, len] of [[-5, 8], [0, 12], [5, 8]]) {
          ctx.beginPath(); ctx.moveTo(dx - 9, cy + oy); ctx.lineTo(dx - 9 - len * drag, cy + oy); ctx.stroke();
        }
      }
      ctx.beginPath(); ctx.arc(dx, cy, 7, 0, TAU); inked(ctx, C.primary6, 1.8);
      // A press ripple as the finger lands.
      const rip = clamp01((t - 0.2) / 0.3);
      if (rip > 0 && rip < 1) {
        ctx.globalAlpha = 1 - rip; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(dx, cy, 8 + rip * 10, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      drawGlove(ctx, dx + 1 + (1 - down) * 6, cy - 1 + (1 - down) * 8, 1.3 + (1 - down) * 0.1);
    }
  };
}

// Auto-BONK: walk up behind a student, the charge ring fills, BONK.
// Still walking in: the student isn't inside Latte's bonk range yet.
const walking0 = (p, s) => p.x < s.x - CONFIG.player.bonkRange + 8;

function bonkScene() {
  const LOOP = 3.1;
  const DELAY = CONFIG.player.autoBonkDelay;
  const p = new Player(0, 0);
  const s = makeStudent(4);
  const fx = new FX();
  let t, charge, swung;
  const reset = () => {
    t = 0; charge = 0; swung = false;
    p.reset(26, GROUND_Y); p.face = 1;
    Object.assign(s, { x: 128, y: GROUND_Y, vx: 0, vy: 0, hx: 1, hy: 0, state: 'idle', t: 0, bubble: 0, bonkT: 0, anim: 0 });
    fx.clear();
  };
  reset();
  const hooks = {
    onSlam: () => {
      bonk(s);
      fx.bonkBurst(s.x, s.y - 10, 0);
      fx.word('BONK!', s.x - 4, s.y - 58, { big: true, color: C.yellow6, size: 0.8, life: 0.75 });
    }
  };
  return {
    loop: LOOP,
    step(dt) {
      t += dt;
      if (t >= LOOP) reset();
      // Walk in until the student is in bonk range, then stand and charge.
      const reach = s.x - CONFIG.player.bonkRange + 8;
      const walking = walking0(p, s) && !swung;
      const v = walking ? CONFIG.player.speed * 0.42 : 0;
      p.vx = v;
      p.x = Math.min(reach, p.x + v * dt);
      p.walk += dt * (v / CONFIG.player.speed) * 14;
      p.squash = Math.max(0, p.squash - dt * 1.4);
      if (!walking && !swung) {
        charge = Math.min(1, charge + dt / DELAY);
        if (charge >= 1) { swung = true; p.bonk(s); }
      }
      p.updateSwing(dt, hooks);
      s.anim += dt * (s.state === 'bonked' ? 1 : 0.3);
      if (s.state === 'bonked') s.bonkT += dt;
      fx.update(dt);
    },
    get t() { return t; },
    draw(ctx, x0, x1) {
      drawGround(ctx, x0, x1, 0);
      // The game's own ground markers: Latte's bonk range, then, once a
      // student is inside it, a target under them and the charge filling
      // round them.
      const R = CONFIG.player.bonkRange;
      const inRange = !walking0(p, s) && s.state !== 'bonked';
      ctx.save();
      if (inRange) {
        const pulse = 1 + Math.sin(t * 14) * 0.05;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'; ctx.fillStyle = 'rgba(5, 165, 87, 0.22)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, R * pulse, R * 0.55 * pulse, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = C.yellow6; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 30;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, 17, 9, 0, 0, TAU); ctx.stroke();
        if (charge > 0) {
          ctx.setLineDash([]); ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)'; ctx.lineWidth = 7;
          ctx.beginPath(); ctx.ellipse(s.x, s.y, 27, 15, 0, 0, TAU); ctx.stroke();
          ctx.strokeStyle = charge > 0.8 ? C.red5 : C.primary5; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.ellipse(s.x, s.y, 27, 15, 0, -Math.PI / 2, -Math.PI / 2 + charge * TAU); ctx.stroke();
        }
      } else if (s.state !== 'bonked') {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'; ctx.lineWidth = 2;
        ctx.setLineDash([5, 7]); ctx.lineDashOffset = -t * 20;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, R, R * 0.55, 0, 0, TAU); ctx.stroke();
      }
      ctx.restore();
      drawStudent(ctx, s);
      p.draw(ctx, t);
      fx.drawWorld(ctx);
    }
  };
}

// ------------------------------------------------------------ runner

const SCENES = { chase: chaseScene, bonk: bonkScene };

export function startTutorials(card) {
  const views = [...card.querySelectorAll('canvas[data-tut]')].map((cv) => {
    const scene = SCENES[cv.dataset.tut]?.();
    return scene && { cv, ctx: cv.getContext('2d'), scene };
  }).filter(Boolean);
  if (!views.length) return () => {};
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const draw = (v) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = v.cv.clientWidth, cssH = v.cv.clientHeight;
    if (!cssW || !cssH) return;
    const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
    if (v.cv.width !== W || v.cv.height !== H) { v.cv.width = W; v.cv.height = H; }
    // Fit the scene's height; centre its ~SCENE_W-wide action across the width.
    const k = H / SCENE_H;
    const ox = (W / k - SCENE_W) / 2;
    const ctx = v.ctx;
    ctx.setTransform(k, 0, 0, k, ox * k, 0);
    v.scene.draw(ctx, -ox, W / k - ox);
    // A quick dip to the panel colour at each loop seam.
    const { t } = v.scene, L = v.scene.loop;
    const fade = 0.7 * Math.max(clamp01(1 - t / FADE), clamp01((t - (L - FADE)) / FADE));
    if (fade > 0) {
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#e9f8ef';
      ctx.fillRect(-ox, 0, W / k, SCENE_H);
      ctx.globalAlpha = 1;
    }
  };

  // Reduced motion: one telling frame each, no loop.
  if (still) {
    for (const v of views) { for (let i = 0; i < 90; i++) v.scene.step(1 / 60); draw(v); }
    return () => {};
  }

  let raf = 0, last = 0, running = false;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 1 / 60);
    last = now;
    for (const v of views) { v.scene.step(dt); draw(v); }
    raf = requestAnimationFrame(frame);
  };
  const start = () => { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); };
  const stop = () => { running = false; cancelAnimationFrame(raf); };
  // Only while the card is showing and the tab is visible.
  const sync = () => (card.classList.contains('is-gone') || document.hidden ? stop() : start());
  new MutationObserver(sync).observe(card, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', sync);
  sync();
  return stop;
}
