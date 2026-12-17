// Latte Cattuccino in her CoFee cup, armed with a comically oversized
// squeaky mallet. Movement, the bonk swing, and her drawing.

import { INK, hardShadow } from './press.js';
import { C, LATTE } from './brand.js';
import { CONFIG } from './config.js';
import { resolveCircle, clamp } from './collision.js';
import { SOLIDS, SLIDE, MERRY, slowFactorAt, pathBoostAt } from './world.js';
import { jagged, ZAP } from './fx.js';

const P = CONFIG.player;
const TAU = Math.PI * 2;

const CAT = Object.fromEntries(Object.entries(LATTE).map(([k, d]) => [k, new Path2D(d)]));
const CUP_BODY = new Path2D('M10 15.5h20v8.5a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z');

// Hammer angle (radians from straight up, positive toward where she faces)
// through each phase of a swing.
const POSE = { rest: -0.55, windup: -2.5, slam: 1.95 };
const WINDUP = 0.075;
const SLAM = 0.07;
const RECOVER = 0.16;

// Playground moves
const CLIMB_TIME = 0.42;
const SLIDE_TIME = 0.55;
const DECK_Z = 46;
const RIDE_R = MERRY.r * 0.62;
const RIDE_MAX_W = 4.6; // rad/s at full spin
const BOOST = 1.7; // speed multiplier after a slide or a fling
// Walking into the slide (tower or chute) from any side starts a climb.
const SLIDE_PARTS = [SLIDE.tower, SLIDE.chute];

export class Player {
  constructor(x, y) {
    this.reset(x, y);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.face = 1;
    this.lookX = 0;
    this.lookY = 1;
    this.walk = 0;
    this.squash = 0;
    this.swing = null; // { t, target, hit }
    this.cooldown = 0;
    this.hammer = POSE.rest;
    this.prevHammer = POSE.rest;
    this.blink = 2;
    this.steamT = 0;
    this.stepT = 0;
    this.z = 0;
    // walk | climb | slide | ride
    this.mode = 'walk';
    this.modeT = 0;
    this.climbFrom = 0;
    this.rideA = 0;
    this.rideW = 0;
    this.boostT = 0;
    this.boostX = 0;
    this.boostY = 0;
    this.useCd = 0;
    this.buffT = 0; // fountain refill: faster for a while
    this.thunderT = 0; // storm hammer from the sandbox: seconds left
    this.carry = null; // 'ball' | 'phone' while acting
    this.sortOverride = null;
    this.leanOverride = null;
  }

  // Up on the slide, the dome or mid-catapult: high enough to see over everything.
  get elevated() { return (this.onSlide || this.mode === 'act') && this.z > 18; }
  // Using any equipment. The clock pauses while this is true.
  get busy() { return this.mode !== 'walk'; }
  get thunder() { return this.thunderT > 0; }
  get onSlide() { return this.mode === 'climb' || this.mode === 'slide'; }
  get riding() { return this.mode === 'ride'; }

  // Depth-sort key: on top of the slide or the roundabout, draw over them.
  get sortKey() {
    if (this.sortOverride != null) return this.sortOverride;
    if (this.onSlide) return SLIDE.chute.y + SLIDE.chute.h + 3;
    if (this.riding) return MERRY.y + 12 + Math.sin(this.rideA);
    return this.y;
  }

  get radius() { return P.radius; }
  get swinging() { return !!this.swing; }

  // ix, iy: desired direction with magnitude 0..1 (joystick, keys or tap target).
  update(dt, ix, iy, hooks) {
    this.useCd = Math.max(0, this.useCd - dt);
    this.modeT += dt;
    const slow = slowFactorAt(this.x, this.y) * pathBoostAt(this.x, this.y);
    this.buffT = Math.max(0, this.buffT - dt);
    if (this.onSlide) this.updateSlide(dt, hooks);
    else if (this.riding) this.updateRide(dt, ix, iy, hooks);
    else if (this.mode === 'walk') this.updateWalk(dt, ix, iy, slow, hooks);
    // mode 'act': interact.js moves her.

    const speed = Math.hypot(this.vx, this.vy);
    if (speed > 12) {
      this.lookX = this.vx / speed;
      this.lookY = this.vy / speed;
      if (Math.abs(this.vx) > 8 && !this.swing) this.face = Math.sign(this.vx);
    }

    // Hop cycle: each footfall squashes the cup a little and taps a step.
    const prevWalk = this.walk;
    this.walk += dt * (speed / P.speed) * 14;
    if (speed > 30 && this.mode === 'walk' && Math.floor(prevWalk / Math.PI) !== Math.floor(this.walk / Math.PI)) {
      this.squash = Math.max(this.squash, 0.12);
      hooks.onStep?.(slow < 1);
    }
    this.squash = Math.max(0, this.squash - dt * 1.4);

    this.steamT -= dt;
    if (this.steamT <= 0) {
      // Refilled at the fountain: a thick trail of steam says "fast".
      this.steamT = this.buffT > 0 ? 0.035 : speed > 30 ? 0.09 : 0.28;
      hooks.onSteam?.(this.x - this.face * 3, this.y - 40);
    }

    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.8 + Math.random() * 2.5;

    this.cooldown = Math.max(0, this.cooldown - dt);
    this.prevHammer = this.hammer;
    this.updateSwing(dt, hooks);
  }

  updateWalk(dt, ix, iy, slow, hooks) {
    this.boostT = Math.max(0, this.boostT - dt);
    const boost = (this.boostT > 0 ? BOOST : 1) * (this.buffT > 0 ? 1.3 : 1);
    // Slower while mid-swing: commit to the bonk.
    const swingDrag = this.swing ? 0.45 : 1;
    const max = P.speed * slow * swingDrag * boost;
    // During a boost with no input, keep coasting the way you were launched.
    if (!ix && !iy && this.boostT > 0) { ix = this.boostX; iy = this.boostY; }
    const tx = ix * max;
    const ty = iy * max;
    const k = Math.min(1, (P.accel / Math.max(max, 1)) * dt);
    if (ix || iy) {
      this.vx += (tx - this.vx) * k;
      this.vy += (ty - this.vy) * k;
    } else {
      const f = Math.exp(-P.friction * dt);
      this.vx *= f;
      this.vy *= f;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    resolveCircle(this, P.radius, SOLIDS);
    if (this.useCd > 0 || this.swing) return;

    // Pushing into the slide from any side: scramble up onto the deck.
    if (this.pushingInto(SLIDE_PARTS)) {
      this.mode = 'climb';
      this.modeT = 0;
      this.climbFromX = this.x;
      this.climbFrom = this.y;
      this.climbTime = clamp(Math.hypot(SLIDE.top.x - this.x, SLIDE.top.y - this.y) / 260, 0.35, 0.7);
      this.vx = this.vy = 0;
      this.boostT = 0;
      hooks.onClimb?.();
      return;
    }
    // Pushing into the roundabout: hop on.
    const dx = MERRY.x - this.x, dy = MERRY.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d < MERRY.r + P.radius + 4 && (this.vx * dx + this.vy * dy) / d > 40) {
      this.mode = 'ride';
      this.modeT = 0;
      this.rideA = Math.atan2(-dy, -dx);
      this.rideW = 1.2;
      this.boostT = 0;
      hooks.onRide?.();
    }
  }

  // Touching one of these rects and moving into it?
  pushingInto(rects) {
    const reach = P.radius + 4;
    for (const r of rects) {
      const cx = clamp(this.x, r.x, r.x + r.w);
      const cy = clamp(this.y, r.y, r.y + r.h);
      const dx = cx - this.x, dy = cy - this.y;
      const d = Math.hypot(dx, dy);
      if (d < reach && d > 0 && (this.vx * dx + this.vy * dy) / d > 30) return true;
    }
    return false;
  }

  updateSlide(dt, hooks) {
    if (this.mode === 'climb') {
      const k = Math.min(1, this.modeT / (this.climbTime || CLIMB_TIME));
      const e = 1 - (1 - k) * (1 - k);
      this.x = this.climbFromX + (SLIDE.top.x - this.climbFromX) * e;
      this.y = this.climbFrom + (SLIDE.top.y - this.climbFrom) * e;
      // A little hop arc on the way up.
      this.z = DECK_Z * k + Math.sin(k * Math.PI) * 14;
      this.walk += dt * 10;
      if (k >= 1) {
        this.mode = 'slide';
        this.modeT = 0;
        hooks.onSlide?.(this.x, this.y - this.z);
      }
      return;
    }
    const k = Math.min(1, this.modeT / SLIDE_TIME);
    const e = k * k;
    this.x = SLIDE.top.x;
    this.y = SLIDE.top.y + (SLIDE.exit.y - SLIDE.top.y) * e;
    this.z = DECK_Z * (1 - e);
    this.face = this.face || 1;
    if (Math.random() < 0.5) hooks.onSteam?.(this.x, this.y - this.z - 36);
    if (k >= 1) {
      this.z = 0;
      this.mode = 'walk';
      this.modeT = 0;
      this.useCd = 0.8;
      this.vx = 0;
      this.vy = P.speed * BOOST;
      this.boostT = 0.75;
      this.boostX = 0;
      this.boostY = 1;
      this.squash = 0.3;
      hooks.onLand?.(this.x, this.y);
    }
  }

  updateRide(dt, ix, iy, hooks) {
    this.rideW = Math.min(RIDE_MAX_W, this.rideW + dt * 3.2);
    this.rideA += this.rideW * dt;
    const px = this.x, py = this.y;
    this.x = MERRY.x + Math.cos(this.rideA) * RIDE_R;
    this.y = MERRY.y + Math.sin(this.rideA) * RIDE_R * 0.55;
    this.z = 6;
    // Velocity reflects the spin, so the camera leads and the eyes look along it.
    this.vx = (this.x - px) / Math.max(dt, 1e-4);
    this.vy = (this.y - py) / Math.max(dt, 1e-4);
    this.walk += dt * 4;
    const wantsOff = (ix || iy) && this.modeT > 0.35;
    if (wantsOff || this.modeT > 3.2) {
      // Fling off along the spin, out past the rim.
      const ca = Math.cos(this.rideA), sa = Math.sin(this.rideA);
      const tx = -sa, ty = ca;
      this.x = MERRY.x + ca * (MERRY.r + P.radius + 3);
      this.y = MERRY.y + sa * (MERRY.r + P.radius + 3);
      this.z = 0;
      const sp = P.speed * BOOST * (0.6 + 0.4 * this.rideW / RIDE_MAX_W);
      this.vx = tx * sp;
      this.vy = ty * sp;
      this.boostX = tx;
      this.boostY = ty;
      this.boostT = 0.8;
      this.mode = 'walk';
      this.modeT = 0;
      this.useCd = 1;
      if (Math.abs(tx) > 0.1) this.face = Math.sign(tx);
      resolveCircle(this, P.radius, SOLIDS);
      hooks.onFling?.(this.x, this.y);
    }
  }

  // Start a bonk. Faces the target if there is one; the hit lands at the
  // bottom of the slam, ~0.15s later, which is when hooks.onSlam fires.
  bonk(target) {
    if (this.swing || this.cooldown > 0 || (this.mode !== 'walk' && this.mode !== 'ride')) return false;
    if (target) {
      const dx = target.x - this.x;
      if (Math.abs(dx) > 3) this.face = Math.sign(dx);
    }
    this.swing = { t: 0, target, hit: false };
    this.cooldown = this.thunder ? CONFIG.thunder.cooldown : P.bonkCooldown;
    return true;
  }

  updateSwing(dt, hooks) {
    const s = this.swing;
    if (!s) {
      // Idle: the mallet bobs on her shoulder.
      const bob = Math.sin(this.walk) * 0.08;
      this.hammer += (POSE.rest + bob - this.hammer) * Math.min(1, dt * 14);
      return;
    }
    s.t += dt;
    if (s.t < WINDUP) {
      this.hammer = lerp(POSE.rest, POSE.windup, easeOut(s.t / WINDUP));
    } else if (s.t < WINDUP + SLAM) {
      this.hammer = lerp(POSE.windup, POSE.slam, easeIn((s.t - WINDUP) / SLAM));
    } else {
      if (!s.hit) {
        s.hit = true;
        this.hammer = POSE.slam;
        this.squash = 0.28;
        hooks.onSlam?.(s.target, this.headPos());
      }
      const k = (s.t - WINDUP - SLAM) / RECOVER;
      // Hold the slam a beat, then lift back to the shoulder.
      this.hammer = lerp(POSE.slam, POSE.rest, easeInOut(Math.max(0, (k - 0.35) / 0.65)));
      if (k >= 1) this.swing = null;
    }
  }

  // Where the mallet head lands, in world space: in front of her, on the ground.
  headPos() {
    return { x: this.x + this.face * 44, y: this.y + 2 };
  }

  // -------------------------------------------------------------- drawing

  draw(ctx, t, opts = {}) {
    const speed = Math.hypot(this.vx, this.vy);
    const moving = speed > 20 && this.mode === 'walk';
    const hop = moving || this.mode === 'climb' ? Math.abs(Math.sin(this.walk)) * 5 : 0;
    const sq = this.squash;
    const sx = 1 + sq * 0.9;
    const sy = 1 - sq;
    const lean = moving ? (this.vx / P.speed) * 0.12 : 0;

    if (!opts.silhouette) hardShadow(ctx, this.x, this.y + 2, 17 - hop * 0.6, 6);

    ctx.save();
    ctx.translate(this.x, this.y - this.z - hop);
    // Leaning back down the chute, leaning out on the roundabout.
    ctx.rotate(this.leanOverride ?? (this.mode === 'slide' ? -0.25 * this.face : this.riding ? Math.cos(this.rideA) * 0.2 : lean));
    ctx.scale(sx, sy);

    const behind = this.hammer < -1.2; // wound up: mallet is behind her head
    if (behind) this.drawHammer(ctx, opts, t);
    this.drawCupAndCat(ctx, t, opts);
    if (!behind && !this.carry) this.drawHammer(ctx, opts, t);
    if (this.carry && !opts.silhouette) this.drawCarry(ctx, t);
    ctx.restore();
  }

  // What she holds instead of the mallet while using equipment.
  drawCarry(ctx, t) {
    if (this.carry === 'ball') {
      const y = -58 + Math.sin(t * 10) * 2;
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath(); ctx.arc(this.face * 4, y, 8, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a0461a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(this.face * 4 - 8, y); ctx.lineTo(this.face * 4 + 8, y); ctx.moveTo(this.face * 4, y - 8); ctx.lineTo(this.face * 4, y + 8); ctx.stroke();
    } else if (this.carry === 'phone') {
      ctx.save();
      ctx.translate(this.face * 16, -34);
      ctx.rotate(this.face * 0.2);
      ctx.fillStyle = '#262626';
      roundRect(ctx, -6, -10, 12, 20, 2.5); ctx.fill();
      ctx.fillStyle = Math.sin(t * 12) > 0 ? C.primary5 : C.primary4;
      roundRect(ctx, -4.5, -8, 9, 15, 1.5); ctx.fill();
      ctx.restore();
    }
  }

  drawCupAndCat(ctx, t, opts) {
    // CupAvatar's 40×40 cup, centred, base at y = 0, scaled up.
    const s = 1.2;
    ctx.save();
    ctx.scale(this.face * s, s);
    ctx.translate(-20, -32);

    // Handle
    ctx.beginPath(); ctx.moveTo(29.2, 18); ctx.lineTo(30.8, 18); ctx.arc(30.8, 21.6, 3.6, -Math.PI / 2, Math.PI / 2); ctx.lineTo(28.4, 25.2);
    ctx.lineCap = 'round';
    if (!opts.silhouette) { ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke(); }
    ctx.strokeStyle = C.cupHandle;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Latte rises out of the coffee, so she's drawn first and clipped at the rim.
    ctx.save();
    ctx.beginPath(); ctx.rect(0, -10, 40, 25.6); ctx.clip();
    ctx.translate(6, 3.2);
    ctx.scale(0.7, 0.7);
    ctx.translate(0, -4);
    this.drawCat(ctx, t, opts);
    ctx.restore();

    ctx.fillStyle = C.cup;
    ctx.fill(CUP_BODY);
    const sil = opts.silhouette;
    // Front shading and a shine
    ctx.fillStyle = C.cupShade;
    ctx.beginPath(); ctx.moveTo(23, 15.5); ctx.lineTo(30, 15.5); ctx.lineTo(30, 24); ctx.arcTo(30, 32, 22, 32, 8); ctx.lineTo(21, 32); ctx.closePath(); ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(12.5, 18, 2, 7);
    if (!sil) { ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke(CUP_BODY); }
    // CoFee mark on the cup: a little white burst
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.42;
      ctx.beginPath(); ctx.ellipse(20 + Math.cos(a) * 3.2, 25 + Math.sin(a) * 3.2, 1.6, 0.6, a, 0, TAU); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(20, 25.6, 1.5, 0, TAU); ctx.fill();

    // Rim, with her paws over it
    ctx.fillStyle = C.cupRim;
    ctx.beginPath(); ctx.ellipse(20, 15.5, 10, 2, 0, 0, TAU); ctx.fill();
    if (!sil) { ctx.strokeStyle = INK; ctx.lineWidth = 1.1; ctx.stroke(); }
    ctx.fillStyle = C.coffee;
    ctx.beginPath(); ctx.ellipse(20, 15.6, 8.6, 1.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = C.yellow6;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    for (const px of [13.5, 26.5]) {
      ctx.beginPath(); ctx.ellipse(px, 15.4, 2.6, 1.7, 0, Math.PI, TAU); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  drawCat(ctx, t, opts) {
    // LatteCatFace, verbatim paths.
    ctx.fillStyle = C.yellow6;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.fill(CAT.head); ctx.stroke(CAT.head);
    if (opts.silhouette) return;
    ctx.fillStyle = C.yellow4;
    ctx.fill(CAT.earL); ctx.fill(CAT.earR);
    ctx.strokeStyle = C.yellow8;
    ctx.lineCap = 'round';
    ctx.stroke(CAT.stripes);

    // Eyes. Squinting with determination mid-swing, otherwise looking where she runs.
    const lx = this.lookX * this.face * 1.1;
    const ly = this.lookY * 0.8;
    if (this.swing) {
      ctx.strokeStyle = C.neutral10;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(13.4, 11.4); ctx.lineTo(16.8, 13); ctx.lineTo(13.4, 14.6);
      ctx.moveTo(26.6, 11.4); ctx.lineTo(23.2, 13); ctx.lineTo(26.6, 14.6);
      ctx.stroke();
    } else if (this.blink < 0) {
      ctx.strokeStyle = C.neutral10;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(13.4, 13.4); ctx.lineTo(17.6, 13.4); ctx.moveTo(22.4, 13.4); ctx.lineTo(26.6, 13.4); ctx.stroke();
    } else {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(15.5, 13, 2.3, 2.6, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(24.5, 13, 2.3, 2.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#262626';
      ctx.beginPath(); ctx.ellipse(15.5 + lx, 13 + ly, 0.8, 2.1, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(24.5 + lx, 13 + ly, 0.8, 2.1, 0, 0, TAU); ctx.fill();
    }
    // Nose and whiskers
    ctx.fillStyle = '#e88a8a';
    ctx.beginPath(); ctx.moveTo(19, 16); ctx.lineTo(21, 16); ctx.lineTo(20, 17.2); ctx.fill();
    ctx.strokeStyle = C.yellow8;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(11, 16); ctx.lineTo(6, 15.2); ctx.moveTo(11, 17); ctx.lineTo(6, 17.6);
    ctx.moveTo(29, 16); ctx.lineTo(34, 15.2); ctx.moveTo(29, 17); ctx.lineTo(34, 17.6);
    ctx.stroke();
  }

  // A squeaky toy mallet: red barrel, cream bumpers, wooden handle. Pivots
  // at her paw; `hammer` is the angle from straight up toward where she faces.
  drawHammer(ctx, opts, t = 0) {
    if (this.thunder) return this.drawStormHammer(ctx, opts, t);
    const pivotX = this.face * 10;
    const pivotY = -22;
    const a = this.hammer * this.face;
    const handle = 30;

    // Smear frame: a pale wedge sweeping the arc the mallet just covered.
    if (!opts.silhouette && this.swing && Math.abs(this.hammer - this.prevHammer) > 0.35) {
      const a0 = this.prevHammer * this.face - Math.PI / 2;
      const a1 = this.hammer * this.face - Math.PI / 2;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.arc(pivotX, pivotY, handle + 16, Math.min(a0, a1), Math.max(a0, a1));
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(a);
    // Handle
    ctx.fillStyle = '#b77b43';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.rect(-2.6, -handle, 5.2, handle + 6); ctx.fill(); ctx.stroke();
    if (!opts.silhouette) {
      ctx.fillStyle = C.red5;
      ctx.fillRect(-3, 0, 6, 5);
    }
    // Head: big, wide, a little squashed on impact
    const slamming = this.swing && this.swing.hit && this.swing.t < WINDUP + SLAM + 0.06;
    const hw = slamming ? 40 : 34;
    const hh = slamming ? 18 : 22;
    ctx.translate(0, -handle - hh / 2 + 2);
    ctx.fillStyle = C.red5;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    roundRect(ctx, -hw / 2 + 5, -hh / 2, hw - 10, hh, 4); ctx.fill(); ctx.stroke();
    if (!opts.silhouette) {
      // Accordion grooves: it squeaks
      ctx.strokeStyle = 'rgba(120, 20, 15, 0.45)';
      ctx.lineWidth = 1.2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(i * 6, -hh / 2 + 2); ctx.lineTo(i * 6, hh / 2 - 2); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      roundRect(ctx, -hw / 2 + 8, -hh / 2 + 2.5, hw - 16, 3.5, 2); ctx.fill();
    }
    // Bumpers on each end
    ctx.fillStyle = C.yellow2;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * (hw / 2 - 4), 0, 6, hh / 2 + 1.5, 0, 0, TAU);
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // The storm hammer: a squat, rune-cut stone-and-steel block on a short
  // leather-wrapped haft with a wrist loop, crackling with green lightning.
  drawStormHammer(ctx, opts, t) {
    const pivotX = this.face * 10;
    const pivotY = -22;
    const a = this.hammer * this.face;
    const handle = 24;
    const sil = opts.silhouette;

    // Smear frame, in electric green.
    if (!sil && this.swing && Math.abs(this.hammer - this.prevHammer) > 0.35) {
      const a0 = this.prevHammer * this.face - Math.PI / 2;
      const a1 = this.hammer * this.face - Math.PI / 2;
      ctx.fillStyle = 'rgba(93, 255, 160, 0.55)';
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.arc(pivotX, pivotY, handle + 22, Math.min(a0, a1), Math.max(a0, a1));
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(a);

    const slamming = this.swing && this.swing.hit && this.swing.t < WINDUP + SLAM + 0.06;
    const hw = slamming ? 38 : 34;
    const hh = slamming ? 20 : 24;
    const headY = -handle - hh / 2 + 3;

    // Glow behind the head
    if (!sil) {
      const pulse = 0.75 + Math.sin(t * 14) * 0.25;
      const g = ctx.createRadialGradient(0, headY, 4, 0, headY, 34);
      g.addColorStop(0, `rgba(93, 255, 160, ${0.55 * pulse})`);
      g.addColorStop(1, 'rgba(93, 255, 160, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, headY, 34, 0, TAU); ctx.fill();
    }

    // Haft: dark wood wrapped in leather, a pommel and a dangling loop.
    ctx.fillStyle = '#5b3a1e';
    ctx.strokeStyle = '#2e1c0d';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.rect(-2.8, -handle, 5.6, handle + 6); ctx.fill(); ctx.stroke();
    if (!sil) {
      ctx.strokeStyle = '#8a5a30';
      ctx.lineWidth = 1.4;
      for (let y = -handle + 4; y < 4; y += 4) {
        ctx.beginPath(); ctx.moveTo(-2.8, y); ctx.lineTo(2.8, y + 2.5); ctx.stroke();
      }
      ctx.strokeStyle = '#6b4424';
      ctx.lineWidth = 1.6;
      const sway = Math.sin(t * 5) * 2;
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(-7 + sway, 18, 0, 22); ctx.quadraticCurveTo(7 + sway, 18, 0, 8); ctx.stroke();
    }
    ctx.fillStyle = sil ? ctx.fillStyle : '#9aa3a8';
    ctx.beginPath(); ctx.arc(0, 7, 3.6, 0, TAU); ctx.fill();

    // Head: a bevelled block, darker faces at the ends.
    ctx.translate(0, headY);
    ctx.fillStyle = '#8d979c';
    ctx.strokeStyle = '#3c4447';
    ctx.lineWidth = 1.8;
    roundRect(ctx, -hw / 2, -hh / 2, hw, hh, 3); ctx.fill(); ctx.stroke();
    if (!sil) {
      ctx.fillStyle = '#6c767a';
      ctx.fillRect(-hw / 2 + 1, -hh / 2 + 1, 6, hh - 2);
      ctx.fillRect(hw / 2 - 7, -hh / 2 + 1, 6, hh - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(-hw / 2 + 8, -hh / 2 + 2, hw - 16, 2.5);
      // Glowing rune knots cut into the face
      ctx.strokeStyle = ZAP;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -5); ctx.lineTo(-2, 0); ctx.lineTo(-6, 5);
      ctx.moveTo(6, -5); ctx.lineTo(2, 0); ctx.lineTo(6, 5);
      ctx.moveTo(0, -6); ctx.lineTo(0, 6);
      ctx.stroke();
    }

    // Lightning crackling around the head, re-rolled every few frames.
    if (!sil) {
      const frame = Math.floor(t * 24);
      let seed = frame * 2654435761 >>> 0;
      const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const arcs = slamming ? 6 : 3;
      ctx.beginPath();
      for (let i = 0; i < arcs; i++) {
        const side = rand() < 0.5 ? -1 : 1;
        const sx = side * (hw / 2) * (0.4 + rand() * 0.6), sy = (rand() - 0.5) * hh;
        const ang = Math.atan2(sy, sx) + (rand() - 0.5);
        const len = (slamming ? 26 : 14) + rand() * 12;
        jagged(ctx, sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len, 4, 5, rand);
      }
      ctx.strokeStyle = 'rgba(93, 255, 160, 0.35)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = ZAP; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8; ctx.stroke();
    }
    ctx.restore();
  }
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

function lerp(a, b, k) { return a + (b - a) * k; }
function easeOut(k) { return 1 - (1 - k) * (1 - k); }
function easeIn(k) { return k * k * k; }
function easeInOut(k) { return k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k); }
