// Fee-dodging students: their escape AI and their drawing.
//
// Fleeing uses context steering: every frame each of 16 headings is scored
// for getting away from Latte, open space ahead, keeping the current
// heading, and avoiding sand and each other; the best wins and the heading
// eases toward it. That keeps them smooth along walls and out of corners,
// instead of jittering. Stamina makes them tire, so a chase always pays off.

import { C, DUE_TAGS, PAID_TAG } from './brand.js';
import { CONFIG } from './config.js';
import { clearance, lineOfSight, resolveCircle } from './collision.js';
import { SOLIDS, SIGHT_BLOCKERS, HIDE_SPOTS, SLIDE, SEESAW, SWINGS, SPAWNS, slowFactorAt, bushAt } from './world.js';
import { INK, inked, inkLine, hardShadow } from './press.js';
import { swingSeatPos } from './render.js';

const S = CONFIG.student;
const TAU = Math.PI * 2;
const DIRS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * TAU;
  return [Math.cos(a), Math.sin(a)];
});

const SKIN = ['#f7d2b6', '#e8b48f', '#c98a5e', '#9a6440', '#6e4630'];
const HAIR = ['#2b1d14', '#5a3a22', '#141414', '#a0522d', '#e2b65a', '#3b2a1f'];
const SHIRT = ['#4aa3df', C.red5, '#9b7bd8', '#ff9f43', '#2ec4b6', '#ff6fa8', '#5c7cfa', C.yellow6, '#20bf6b', '#a55eea'];
const STYLES = ['short', 'ponytail', 'spiky', 'bob', 'cap', 'buns'];
// Lavender skin, violet bob, antennae: the alien girl (see CONFIG.alien).
const ALIEN_LOOK = { skin: '#c9b8ff', hair: '#6c3fc4', shirt: '#2ec4b6', style: 'alien' };
const MAGIC = '#b388ff';
const A = CONFIG.alien;
const WARP_END = A.windup + A.vanish + A.fly + A.appear;

// Personalities, dealt round-robin so every round has a mix.
const KINDS = [
  { kind: 'juker', speed: 0.84, juke: true },
  { kind: 'hider', speed: 0.8, hide: true },
  { kind: 'slider', speed: 0.82, slide: true },
  { kind: 'sprinter', speed: 0.9, endurance: 0.8 },
  { kind: 'plodder', speed: 0.76, endurance: 1.3 }
];

let slideBusyUntil = 0;

export function createStudents(now = 0) {
  slideBusyUntil = 0;
  return SPAWNS.map((sp, i) => {
    const k = sp.activity === 'slideTop' ? KINDS[2] : KINDS[i % KINDS.length];
    // The hider who starts on the swings is from somewhere else entirely.
    const alien = sp.activity === 'swing' && !!k.hide;
    return {
      id: i,
      x: sp.x, y: sp.y, z: sp.activity === 'slideTop' ? 46 : 0,
      vx: 0, vy: 0,
      hx: 0, hy: 1,
      home: { x: sp.x, y: sp.y },
      activity: sp.activity,
      seat: sp.seat, side: sp.side,
      look: alien ? ALIEN_LOOK : {
        skin: SKIN[(i * 3) % SKIN.length],
        hair: HAIR[(i * 5) % HAIR.length],
        shirt: SHIRT[i % SHIRT.length],
        style: STYLES[i % STYLES.length]
      },
      alien,
      magic: alien ? A.charges : 0, // warps left
      warp: null,
      tag: DUE_TAGS[i % DUE_TAGS.length],
      endurance: 1,
      ...k,
      state: 'idle',
      t: 0,
      stamina: S.staminaMax,
      jukeCd: 1 + Math.random(),
      jukeT: 0, jukeX: 0, jukeY: 0,
      wanderT: Math.random() * 2,
      wx: sp.x, wy: sp.y,
      hideSpot: null,
      slideT: 0,
      bonkT: 0,
      bubble: 0,
      sweatT: 0,
      huffT: 0,
      anim: Math.random() * 10,
      vis: 0,
      seen: false,
      lastSeen: null,
      calmT: 0,
      born: now
    };
  });
}

export function remaining(students) {
  return students.filter((s) => s.state !== 'bonked');
}

// Up on the slide (climbing, on the deck, or sliding) a student is out of
// reach. Kids on swings and the see-saw can be knocked right off.
export function onSlide(s) {
  return s.state === 'climb' || s.state === 'slide' || (s.activity === 'slideTop' && (s.state === 'idle' || s.state === 'alert'));
}

export function bonkable(s) {
  return s.state !== 'bonked' && !onSlide(s) && !(s.state === 'warp' && s.t >= A.windup);
}

// ------------------------------------------------------------------ AI

export function updateStudents(students, dt, ctx) {
  const { player, scene, hooks } = ctx;
  const left = remaining(students).length;
  const sense = bushAt(player.x, player.y) ? S.senseRadiusInBush : S.senseRadius;
  for (const s of students) {
    s.anim += dt;
    s.t += dt;
    s.bubble = Math.max(0, s.bubble - dt);
    if (s.state === 'bonked') {
      s.bonkT += dt;
      continue;
    }
    const dx = s.x - player.x;
    const dy = s.y - player.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    // Students see the way Latte does: not through the dome.
    const sees = dist < sense || (dist < S.alertRadius && lineOfSight(s.x, s.y, player.x, player.y, SIGHT_BLOCKERS));

    switch (s.state) {
      case 'idle':
        idle(s, dt, scene);
        // First noticing her up close means she snuck up: frozen in fright.
        if (sees) alert(s, hooks, scene, dist < S.startleRange);
        break;
      case 'alert':
        s.vx *= 0.8; s.vy *= 0.8;
        if (s.t > (s.freeze ?? S.alertFreeze)) {
          if (s.activity === 'slideTop') startSlide(s, hooks, 'slide', scene.time);
          else {
            setState(s, 'flee');
            // Panic! A burst of speed for the first moments of the getaway.
            s.burstT = S.panicBurst;
          }
        }
        break;
      case 'flee':
      case 'winded':
        flee(s, dt, dx, dy, dist, left, player, hooks, scene, students);
        if (s.state === 'flee' || s.state === 'winded') {
          // Lose interest once far away and out of sight for a while.
          if (dist > S.calmRadius && !sees) {
            s.calmT += dt;
            if (s.calmT > 2.2) { setState(s, 'idle'); s.activity = 'wander'; s.home = { x: s.x, y: s.y }; }
          } else s.calmT = 0;
        }
        break;
      case 'hide': {
        const r = hide(s, dt, dist, player);
        // Found out. The alien girl blinks home to her swing while her magic lasts.
        if ((r === 'startled' || r === 'found') && s.alien) {
          if (s.magic > 0) { startWarp(s, scene, hooks); break; }
          if (!s.fizzled) { s.fizzled = true; hooks.onWarp?.(s, 'fizzle'); }
        }
        if (r === 'startled') alert(s, hooks, scene, true);
        else if (r) setState(s, 'flee');
        break;
      }
      case 'warp':
        warp(s, dt, scene, hooks);
        break;
      case 'toLadder':
        toLadder(s, dt, dist, hooks, scene.time);
        break;
      case 'climb':
      case 'slide':
        slide(s, dt, hooks);
        break;
    }

    if (s.state === 'warp') continue;
    if (s.z === 0 && s.state !== 'idle') resolveCircle(s, S.radius, SOLIDS);
    // Gentle push apart so they don't stack.
    for (const o of students) {
      if (o === s || o.state === 'bonked' || o.state === 'warp' || o.z > 0 || s.z > 0) continue;
      const ox = s.x - o.x, oy = s.y - o.y;
      const d = Math.hypot(ox, oy);
      if (d > 0 && d < S.radius * 2) {
        const push = (S.radius * 2 - d) * 0.5;
        s.x += (ox / d) * push; s.y += (oy / d) * push;
      }
    }
  }
}

function setState(s, state) {
  s.state = state;
  s.t = 0;
}

// Off the swing (landing in front of it) or the see-saw, for good.
function hopOff(s, scene) {
  if (s.activity === 'swing') {
    const p = swingSeatPos(s.seat, scene.swingPhase[s.seat]);
    s.x = p.x; s.y = p.y + 16;
    scene.swingOccupied[s.seat] = false;
    s.activity = 'wander';
  } else if (s.activity === 'seesaw') {
    scene.seesawRiders = Math.max(0, scene.seesawRiders - 1);
    s.activity = 'wander';
  }
}

// ------------------------------------------------------------ alien warp
// Wind-up (spinning, glowing: still bonkable), vanish, a comet arc back to
// the swings, then she pops back onto a free seat and swings like nothing
// happened. Her own seat if Latte isn't on it.

function startWarp(s, scene, hooks) {
  s.magic--;
  let seat = s.seat;
  if (scene.swingOccupied[seat]) seat = scene.swingOccupied.findIndex((o) => !o);
  const p = seat >= 0 ? swingSeatPos(seat, scene.swingPhase[seat]) : null;
  s.warp = { x0: s.x, y0: s.y, x1: p ? p.x : (SWINGS.x1 + SWINGS.x2) / 2, y1: p ? p.y : SWINGS.y + 60, seat, trail: 0 };
  // A higher arc for a longer trip, but never out of the top of the view.
  s.warp.arc = Math.min(90, 0.3 * Math.hypot(s.warp.x1 - s.x, s.warp.y1 - s.y));
  setState(s, 'warp');
  s.vx = s.vy = 0;
  s.bubble = 0;
  hooks.onWarp?.(s, 'windup');
}

function warp(s, dt, scene, hooks) {
  const w = s.warp, t = s.t;
  const flyAt = A.windup + A.vanish, landAt = flyAt + A.fly;
  if (t < A.windup) {
    s.z = 8 * (t / A.windup); // lifts off the ground as the spell builds
  } else if (t < flyAt) {
    if (!w.gone) { w.gone = true; hooks.onWarp?.(s, 'vanish'); }
  } else if (t < landAt) {
    // A comet arc, high over everything, home to the swings.
    const k = (t - flyAt) / A.fly;
    const e = k * k * (3 - 2 * k);
    s.x = w.x0 + (w.x1 - w.x0) * e;
    s.y = w.y0 + (w.y1 - w.y0) * e;
    s.z = 20 + Math.sin(k * Math.PI) * w.arc;
    w.trail -= dt;
    if (w.trail <= 0) { w.trail = 0.025; hooks.onWarp?.(s, 'trail'); }
  } else {
    if (!w.landed) {
      w.landed = true;
      // Latte may have sat down on it meanwhile: take any free seat.
      if (w.seat >= 0 && scene.swingOccupied[w.seat]) w.seat = scene.swingOccupied.findIndex((o) => !o);
      if (w.seat >= 0) { s.seat = w.seat; s.activity = 'swing'; scene.swingOccupied[w.seat] = true; }
      else { s.activity = 'wander'; s.x = w.x1; s.y = w.y1; s.home = { x: s.x, y: s.y }; s.wx = s.x; s.wy = s.y; }
      hooks.onWarp?.(s, 'appear');
    }
    if (s.activity === 'swing') {
      const p = swingSeatPos(s.seat, scene.swingPhase[s.seat]);
      s.x = p.x; s.y = p.y; s.z = 14 + p.z;
    } else s.z = 0;
    if (t >= WARP_END) { setState(s, 'idle'); s.warp = null; s.calmT = 0; }
  }
}

function alert(s, hooks, scene, startled = false) {
  // Only a student still sitting on the swing or see-saw hops off it.
  // (Re-running the hop for one who'd long left snapped them back to the seat.)
  const onSeat = s.state === 'idle';
  setState(s, 'alert');
  // The kid up on the slide can't be bonked up there and escapes down the
  // chute; a fright freeze would only throw off the slide timing.
  s.startled = startled && s.activity !== 'slideTop';
  s.freeze = s.startled ? S.startleFreeze : S.alertFreeze;
  s.bubble = 0.9;
  if (onSeat) hopOff(s, scene);
  // Hop down to the ground (the slide-top kid stays up: they leave by the chute).
  if (s.activity !== 'slideTop') s.z = 0;
  hooks.onAlert?.(s);
}

function idle(s, dt, scene) {
  switch (s.activity) {
    case 'swing': {
      const p = swingSeatPos(s.seat, scene.swingPhase[s.seat]);
      s.x = p.x; s.y = p.y; s.z = 14 + p.z;
      break;
    }
    case 'seesaw':
      // Riding the plank's end: up when their end is up. (The plank's right
      // end drops as the tilt grows; they sit near its tip.)
      s.z = 12 - Math.sin(scene.seesawTilt) * 16 * s.side * ((SEESAW.len / 2 - 14) / (SEESAW.len / 2));
      break;
    case 'slideTop':
      s.z = 46;
      break;
    case 'dig':
    case 'hoop':
      break;
    case 'wander':
    default: {
      s.wanderT -= dt;
      const dx = s.wx - s.x, dy = s.wy - s.y;
      const d = Math.hypot(dx, dy);
      if (d > 6 && s.wanderT <= 0) {
        s.vx = (dx / d) * S.wanderSpeed; s.vy = (dy / d) * S.wanderSpeed;
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.hx = dx / d; s.hy = dy / d;
        resolveCircle(s, S.radius, SOLIDS);
      } else {
        s.vx = s.vy = 0;
        if (s.wanderT <= -1.5) {
          const a = Math.random() * TAU;
          s.wx = s.home.x + Math.cos(a) * 70;
          s.wy = s.home.y + Math.sin(a) * 70;
          s.wanderT = 0;
        }
      }
    }
  }
}

function flee(s, dt, dx, dy, dist, left, player, hooks, scene, students) {
  // Stamina: running hard drains it; empty means winded.
  if (s.state === 'winded') {
    if (s.t > S.windedTime) { setState(s, 'flee'); s.stamina = S.staminaMax * 0.5; }
    s.sweatT -= dt;
    if (s.sweatT <= 0) { s.sweatT = 0.22; hooks.onSweat?.(s); }
    s.huffT -= dt;
    if (s.huffT <= 0) { s.huffT = 0.8; hooks.onHuff?.(s); }
  } else {
    // Sprinting near Latte drains stamina; jogging well clear of her restores it.
    if (dist < S.alertRadius) s.stamina -= (S.staminaDrain * dt) / s.endurance;
    else s.stamina = Math.min(S.staminaMax, s.stamina + S.staminaRegen * s.endurance * dt);
    if (s.stamina <= 0) {
      s.stamina = 0;
      setState(s, 'winded');
      hooks.onWinded?.(s);
    }
    s.sweatT -= dt;
    if (dist < 120 && s.sweatT <= 0) { s.sweatT = 0.35; hooks.onSweat?.(s); }
  }

  const ux = dx / dist;
  const uy = dy / dist;

  // The slider heads for the slide when it's close and Latte isn't in the way.
  if (s.slide && s.state === 'flee' && scene.time > slideBusyUntil) {
    const lx = SLIDE.entry.x - s.x, ly = SLIDE.entry.y - s.y;
    const ld = Math.hypot(lx, ly);
    const playerToLadder = Math.hypot(SLIDE.entry.x - player.x, SLIDE.entry.y - player.y);
    if (ld < 170 && playerToLadder > ld + 30) {
      setState(s, 'toLadder');
      slideBusyUntil = scene.time + 3;
      return;
    }
  }

  // The hider ducks behind the nearest cover Latte can't see into.
  if (s.hide && s.state === 'flee' && dist > 150) {
    const spot = pickHideSpot(s, player);
    if (spot) { s.hideSpot = spot; setState(s, 'hide'); return; }
  }

  // Juke: a sudden sidestep when Latte closes in.
  s.jukeCd -= dt;
  if (s.jukeT > 0) s.jukeT -= dt;
  if (s.juke && s.state === 'flee' && s.jukeCd <= 0 && dist < S.jukeRange) {
    const closing = (player.vx * -ux + player.vy * -uy) < 0 ? 0 : 1;
    if (closing || dist < S.jukeRange * 0.7) {
      const perps = [[-uy, ux], [uy, -ux]];
      let best = perps[0], bestC = -1;
      for (const p of perps) {
        const c = clearance(s.x, s.y, p[0], p[1], 80, S.radius, SOLIDS);
        if (c > bestC) { bestC = c; best = p; }
      }
      s.jukeX = best[0]; s.jukeY = best[1];
      s.jukeT = 0.34;
      s.jukeCd = S.jukeCooldown;
      hooks.onJuke?.(s);
    }
  }

  // Context steering
  let bx = ux, by = uy, bestScore = -Infinity;
  const near = dist < 110;
  const slowHere = slowFactorAt(s.x, s.y) < 1;
  for (const [ddx, ddy] of DIRS) {
    const away = ddx * ux + ddy * uy;
    const clear = clearance(s.x, s.y, ddx, ddy, 96, S.radius + 2, SOLIDS) / 96;
    const keep = ddx * s.hx + ddy * s.hy;
    let score = away * (near ? 1.5 : 1.0) + clear * 1.15 + keep * 0.4;
    if (clear < 0.3) score -= 1.1;
    if (!slowHere && slowFactorAt(s.x + ddx * 40, s.y + ddy * 40) < 1) score -= 0.35;
    for (const o of students) {
      if (o === s || o.state === 'bonked') continue;
      const ox = o.x - s.x, oy = o.y - s.y;
      const od = Math.hypot(ox, oy);
      if (od < 60 && od > 0) score -= Math.max(0, (ddx * ox + ddy * oy) / od) * 0.4 * (1 - od / 60);
    }
    if (score > bestScore) { bestScore = score; bx = ddx; by = ddy; }
  }
  const turn = 1 - Math.exp(-(near ? 10 : 6) * dt);
  s.hx += (bx - s.hx) * turn;
  s.hy += (by - s.hy) * turn;
  const hl = Math.hypot(s.hx, s.hy) || 1;
  s.hx /= hl; s.hy /= hl;

  let speed = s.state === 'winded' ? S.windedSpeed : CONFIG.player.speed * s.speed * (left <= 3 ? 1.05 : 1);
  // Far from Latte they jog rather than sprint, which also saves stamina.
  if (s.state === 'flee' && dist > S.alertRadius * 1.2) speed *= 0.7;
  if (s.burstT > 0) {
    s.burstT -= dt;
    if (s.state === 'flee') speed *= S.panicSpeed;
  }
  speed *= slowFactorAt(s.x, s.y);
  let mx = s.hx, my = s.hy;
  if (s.jukeT > 0) { mx = s.jukeX; my = s.jukeY; speed *= 1.35; }
  const k = 1 - Math.exp(-9 * dt);
  s.vx += (mx * speed - s.vx) * k;
  s.vy += (my * speed - s.vy) * k;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
}

function pickHideSpot(s, player) {
  let best = null, bestScore = -Infinity;
  for (const h of HIDE_SPOTS) {
    const ds = Math.hypot(h.x - s.x, h.y - s.y);
    if (ds > 240) continue;
    const dp = Math.hypot(h.x - player.x, h.y - player.y);
    if (dp < 140) continue;
    // Running toward Latte to reach cover is no plan.
    const towardPlayer = ((h.x - s.x) * (player.x - s.x) + (h.y - s.y) * (player.y - s.y)) / (ds * Math.hypot(player.x - s.x, player.y - s.y) || 1);
    if (towardPlayer > 0.3) continue;
    if (lineOfSight(player.x, player.y, h.x, h.y, SIGHT_BLOCKERS)) continue;
    const score = dp - ds * 0.8;
    if (score > bestScore) { bestScore = score; best = h; }
  }
  return best;
}

function hide(s, dt, dist, player) {
  const h = s.hideSpot;
  const dx = h.x - s.x, dy = h.y - s.y;
  const d = Math.hypot(dx, dy);
  const seen = lineOfSight(player.x, player.y, s.x, s.y, SIGHT_BLOCKERS);
  // Rumbled: Latte is close or has eyes on the hiding spot. Found up close
  // without seeing her coming, they freeze in fright first.
  if (dist < 110 || (seen && dist < 200 && d < 10) || s.t > 7) {
    s.stamina = Math.max(s.stamina, S.staminaMax * 0.6);
    if (dist < 110 && !seen) return 'startled';
    // Spotted at the spot ('found'), or just tired of waiting ('restless').
    return dist < 110 || seen ? 'found' : 'restless';
  }
  if (d > 4) {
    const sp = CONFIG.player.speed * s.speed * slowFactorAt(s.x, s.y);
    s.vx = (dx / d) * sp; s.vy = (dy / d) * sp;
    s.hx = dx / d; s.hy = dy / d;
    s.x += s.vx * dt; s.y += s.vy * dt;
  } else {
    s.vx = s.vy = 0;
    s.stamina = Math.min(S.staminaMax, s.stamina + S.staminaRegen * 2 * dt);
  }
}

function toLadder(s, dt, dist, hooks, time) {
  const e = SLIDE.entry;
  const dx = e.x - s.x, dy = e.y - s.y;
  const d = Math.hypot(dx, dy);
  if (dist < 40 || s.t > 3) { setState(s, 'flee'); return; }
  if (d < 10) { startSlide(s, hooks, 'climb', time); return; }
  const sp = CONFIG.player.speed * s.speed;
  s.vx = (dx / d) * sp; s.vy = (dy / d) * sp;
  s.hx = dx / d; s.hy = dy / d;
  s.x += s.vx * dt; s.y += s.vy * dt;
  resolveCircle(s, S.radius, SOLIDS);
}

function startSlide(s, hooks, phase, time) {
  setState(s, phase);
  slideBusyUntil = time + 2.5;
  if (phase === 'slide') {
    s.x = SLIDE.top.x; s.y = SLIDE.top.y; s.z = 46;
    hooks.onSlide?.(s);
  }
}

function slide(s, dt, hooks) {
  if (s.state === 'climb') {
    const k = Math.min(1, s.t / 0.5);
    s.x = SLIDE.entry.x;
    s.y = SLIDE.entry.y + (SLIDE.top.y - 40 - SLIDE.entry.y) * k;
    s.z = 46 * k;
    if (k >= 1) startSlide(s, hooks, 'slide', 0);
    return;
  }
  const dur = 0.6;
  const k = Math.min(1, s.t / dur);
  const e = k * k;
  s.x = SLIDE.top.x;
  s.y = SLIDE.top.y + (SLIDE.exit.y - SLIDE.top.y) * e;
  s.z = 46 * (1 - e);
  s.vx = 0; s.vy = 300;
  if (k >= 1) {
    s.z = 0;
    s.hx = 0; s.hy = 1;
    s.vy = 220;
    s.stamina = S.staminaMax;
    setState(s, 'flee');
  }
}

// Shocked into place for `dur` seconds (the Dream School bell). Kids on
// the swings and see-saw hop off first. The slide kid is out of earshot.
export function stun(s, scene, dur) {
  if (s.state === 'bonked' || onSlide(s)) return;
  if (s.state === 'warp') return; // mid-spell: the bell can't reach her
  if (s.state === 'idle') hopOff(s, scene);
  s.z = 0;
  s.state = 'alert';
  s.startled = false;
  s.freeze = S.alertFreeze;
  s.t = S.alertFreeze - dur;
  s.vx = s.vy = 0;
  s.bubble = 0.9;
}

// Depth-sort key. Up on the slide they draw over the tower and chute.
export function sortKey(s) {
  if (s.state === 'slide' || (s.state === 'idle' && s.activity === 'slideTop') || (s.state === 'alert' && s.activity === 'slideTop')) {
    return SLIDE.chute.y + SLIDE.chute.h + 2;
  }
  return s.y;
}

export function bonk(s) {
  setState(s, 'bonked');
  s.bonkT = 0;
  s.vx = s.vy = 0;
  s.z = 0;
}

// ------------------------------------------------------------------ drawing

export function drawStudent(ctx, s, opts = {}) {
  const sil = opts.silhouette;
  const L = s.look;
  const moving = Math.hypot(s.vx, s.vy) > 20;
  const panicked = s.state === 'flee' || s.state === 'alert' || s.state === 'toLadder';
  const bonked = s.state === 'bonked';
  const run = s.anim * (s.state === 'winded' ? 8 : 18);

  // Bonk squash: flattened, then pops up to a dazed sit.
  let sx = 1, sy = 1;
  if (bonked) {
    const k = Math.min(1, s.bonkT / 0.35);
    sy = 0.45 + 0.4 * easeOutBack(k);
    sx = 1.5 - 0.4 * k;
  } else if (s.state === 'alert') {
    const k = Math.min(1, s.t / 0.12);
    sy = 1 + 0.25 * Math.sin(k * Math.PI);
  } else if (s.state === 'hide' && Math.hypot(s.vx, s.vy) < 5) {
    sy = 0.8;
  }
  // Mid-warp: spinning up, beaming out, a comet in flight, popping back in.
  let glow = 0;
  if (s.state === 'warp') {
    const t = s.t, flyAt = A.windup + A.vanish, landAt = flyAt + A.fly;
    if (t >= flyAt && t < landAt) { if (!sil) drawComet(ctx, s); return; }
    if (t < A.windup) { const k = t / A.windup; sx = Math.cos(k * k * 16); glow = k; }
    else if (t < flyAt) { const k = (t - A.windup) / A.vanish; sx = 0.15 * (1 - k); sy = 1 + k; glow = 1; }
    else { const k = Math.min(1, (t - landAt) / A.appear); sx = sy = Math.max(0.01, easeOutBack(k)); glow = 1 - k; }
  }
  const hop = moving && !bonked ? Math.abs(Math.sin(run)) * 3 : 0;
  // Frozen in fright after an ambush: trembling on the spot. Strike now!
  const frozen = s.state === 'alert' && s.startled;
  const x = s.x + (frozen ? Math.sin(s.anim * 70) * 1.6 : 0);
  const y = s.y - s.z - hop;

  if (!sil) hardShadow(ctx, s.x, s.y + 1, 11, 4.5);
  if (glow > 0 && !sil) drawAura(ctx, x, s.y, s.y - s.z, glow, s.anim);
  // Ink outlines, as in print: thinner than the props', since kids are small.
  const ink = (fill) => { if (sil) { ctx.fillStyle = '#000'; ctx.fill(); } else inked(ctx, fill, 1.5); };

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  const face = s.vx < -5 ? -1 : s.vx > 5 ? 1 : (s.hx < 0 ? -1 : 1);

  // Legs
  ctx.beginPath();
  if (bonked || s.z > 0) {
    ctx.rect(-7, -4, 5, 5); ctx.rect(2, -4, 5, 5);
  } else {
    const l = moving ? Math.sin(run) * 4 : 0;
    ctx.rect(-5, -8 + l * 0.3, 4, 8 - l * 0.4);
    ctx.rect(1, -8 - l * 0.3, 4, 8 + l * 0.4);
  }
  ink('#3d4a5c');
  // Backpack
  if (!sil) {
    roundRect(ctx, -face * 9 - 3, -19, 6, 10, 2); ink('#5b4636');
  }
  // Body, shaded down its far side with a darker band of the shirt colour
  roundRect(ctx, -8, -20, 16, 14, 5);
  if (!sil) {
    ctx.fillStyle = L.shirt; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(27, 27, 27, 0.28)';
    ctx.fillRect(face > 0 ? -8 : 3, -20, 5, 14);
    ctx.restore();
    roundRect(ctx, -8, -20, 16, 14, 5);
  }
  ink(null);
  if (!sil) {
    ctx.beginPath(); ctx.moveTo(-3, -20); ctx.lineTo(0, -16); ctx.lineTo(3, -20); ctx.closePath(); inked(ctx, '#ffffff', 1);
  }
  // Arms: flailing overhead in a panic, limp when dazed, swinging otherwise.
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (panicked && !bonked) {
    const f = Math.sin(run * 1.3) * 4;
    ctx.moveTo(-7, -17); ctx.lineTo(-12, -28 + f);
    ctx.moveTo(7, -17); ctx.lineTo(12, -28 - f);
  } else if (s.state === 'winded') {
    ctx.moveTo(-7, -16); ctx.lineTo(-6, -7);
    ctx.moveTo(7, -16); ctx.lineTo(6, -7);
  } else if (s.activity === 'swing' && s.state === 'idle') {
    ctx.moveTo(-7, -17); ctx.lineTo(-9, -30);
    ctx.moveTo(7, -17); ctx.lineTo(9, -30);
  } else {
    const a = moving ? Math.sin(run) * 4 : 0;
    ctx.moveTo(-7, -17); ctx.lineTo(-10, -9 + a);
    ctx.moveTo(7, -17); ctx.lineTo(10, -9 - a);
  }
  if (sil) { ctx.strokeStyle = '#000'; ctx.lineWidth = 3.4; ctx.stroke(); } else inkLine(ctx, L.skin, 3, 1.1);

  // Head
  const hy = -29;
  ctx.beginPath(); ctx.arc(0, hy, 9, 0, TAU); ink(L.skin);
  if (!sil) drawHair(ctx, L, hy, face);
  if (!sil && L.style === 'alien') drawAntennae(ctx, hy, s.anim, bonked);
  if (!sil) drawFace(ctx, s, hy, face, panicked, bonked);
  // Her warps left, as little stars circling her head.
  if (!sil && s.alien && !bonked && s.state !== 'warp') {
    for (let i = 0; i < s.magic; i++) {
      const a = s.anim * 2.4 + (i * TAU) / Math.max(1, s.magic);
      sparkle(ctx, Math.cos(a) * 12, hy - 14 + Math.sin(a) * 3.5, 3.2, C.yellow6);
    }
  }
  ctx.restore();

  if (sil) return;
  if (s.activity === 'hoop' && s.state === 'idle') {
    const by = y - 8 - Math.abs(Math.sin(s.anim * 6)) * 16;
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath(); ctx.arc(x + 12, by, 5, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#a0461a'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x + 7, by); ctx.lineTo(x + 17, by); ctx.moveTo(x + 12, by - 5); ctx.lineTo(x + 12, by + 5); ctx.stroke();
  }
  // Above the head: the fee tag, an alert bubble, dizzy stars.
  const top = y - (s.alien ? 58 : 44) * (bonked ? sy : 1); // her antennae need headroom
  if (bonked) drawDizzy(ctx, x, top + 6, s.bonkT);
  drawTag(ctx, x, top - 4, bonked ? PAID_TAG : s.tag, bonked);
  if (s.bubble > 0) drawAlertBubble(ctx, x + 14, top - 18, s.bubble, s.startled);
}

function drawHair(ctx, L, hy, face) {
  ctx.fillStyle = L.hair;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
  switch (L.style) {
    case 'ponytail':
      ctx.beginPath(); ctx.arc(0, hy - 2, 9.4, Math.PI * 1.05, TAU * 0.99); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-face * 10, hy - 1, 3.5, 6, -face * 0.4, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    case 'spiky':
      ctx.beginPath();
      ctx.moveTo(-9, hy - 1);
      for (let i = 0; i <= 6; i++) ctx.lineTo(-9 + i * 3, hy - (i % 2 ? 9 : 14));
      ctx.lineTo(9, hy - 1);
      ctx.fill(); ctx.stroke();
      break;
    case 'bob':
      ctx.beginPath(); ctx.arc(0, hy - 1, 10, Math.PI, TAU); ctx.fill(); ctx.stroke();
      ctx.fillRect(-10, hy - 2, 4, 9); ctx.fillRect(6, hy - 2, 4, 9);
      break;
    case 'cap':
      ctx.fillStyle = C.primary6;
      ctx.beginPath(); ctx.arc(0, hy - 2, 9.5, Math.PI, TAU); ctx.fill(); ctx.stroke();
      ctx.fillRect(face > 0 ? 2 : -13, hy - 4, 11, 3);
      break;
    case 'alien':
      // A short violet crop with a little flick at the front.
      ctx.beginPath(); ctx.arc(0, hy - 2.5, 9.4, Math.PI * 1.1, TAU * 0.95); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(face * 1, hy - 10.5); ctx.quadraticCurveTo(face * 6, hy - 9, face * 7.5, hy - 5.5); ctx.quadraticCurveTo(face * 4, hy - 7, face * 1, hy - 7.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    case 'buns':
      ctx.beginPath(); ctx.arc(0, hy - 2, 9.4, Math.PI, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(-7, hy - 9, 4, 0, TAU); ctx.arc(7, hy - 9, 4, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    default:
      ctx.beginPath(); ctx.arc(0, hy - 2, 9.4, Math.PI * 1.08, TAU * 0.97); ctx.fill(); ctx.stroke();
  }
}

function drawFace(ctx, s, hy, face, panicked, bonked) {
  const ex = face * 1.5;
  ctx.strokeStyle = '#262626';
  ctx.fillStyle = '#262626';
  ctx.lineWidth = 1.4;
  if (bonked) {
    // X_X with a lump on top
    for (const cx of [-3.5 + ex, 3.5 + ex]) {
      ctx.beginPath(); ctx.moveTo(cx - 1.8, hy - 1.8); ctx.lineTo(cx + 1.8, hy + 1.8); ctx.moveTo(cx + 1.8, hy - 1.8); ctx.lineTo(cx - 1.8, hy + 1.8); ctx.stroke();
    }
    ctx.beginPath(); ctx.ellipse(ex, hy + 5, 2.5, 1.2, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#f2a0a0';
    ctx.beginPath(); ctx.arc(2, hy - 10, 3.5, Math.PI, TAU); ctx.fill();
  } else if (s.state === 'winded') {
    ctx.beginPath();
    ctx.moveTo(-5 + ex, hy - 2); ctx.lineTo(-2.5 + ex, hy); ctx.lineTo(-5 + ex, hy + 1.5);
    ctx.moveTo(5 + ex, hy - 2); ctx.lineTo(2.5 + ex, hy); ctx.lineTo(5 + ex, hy + 1.5);
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ex, hy + 5, 2.2, 1.6 + Math.abs(Math.sin(s.anim * 9)), 0, 0, TAU); ctx.fill();
  } else if (panicked) {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-3.5 + ex, hy, 2.8, 0, TAU); ctx.arc(3.5 + ex, hy, 2.8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#262626';
    ctx.beginPath(); ctx.arc(-3.5 + ex * 1.4, hy, 1, 0, TAU); ctx.arc(3.5 + ex * 1.4, hy, 1, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(ex, hy + 5, 1.8, 2.4, 0, 0, TAU); ctx.fill();
  } else if (s.alien) {
    // Big glossy alien eyes, tilted, and a small smile.
    for (const cx of [-3.6 + ex, 3.6 + ex]) {
      ctx.fillStyle = '#262626';
      ctx.beginPath(); ctx.ellipse(cx, hy, 2.2, 3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx + 0.7, hy - 1.1, 0.8, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#262626';
    ctx.beginPath(); ctx.arc(ex, hy + 4.2, 1.8, 0.3, Math.PI - 0.3); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(-3.5 + ex, hy, 1.2, 0, TAU); ctx.arc(3.5 + ex, hy, 1.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(ex, hy + 3, 2.4, 0.2, Math.PI - 0.2); ctx.stroke();
  }
}

// A four-point sparkle, inked.
function sparkle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.closePath();
  inked(ctx, fill, 1);
}

// Two springy antennae with glowing star tips.
function drawAntennae(ctx, hy, t, bonked) {
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const wob = bonked ? side * 3 : Math.sin(t * 5 + side) * 1.6;
    const tx = side * 9 + wob, ty = hy - 24 + (bonked ? 8 : 0);
    ctx.beginPath(); ctx.moveTo(side * 3.5, hy - 9); ctx.quadraticCurveTo(side * 3, hy - 19, tx, ty);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = '#6c3fc4'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255, 224, 102, 0.5)';
    ctx.beginPath(); ctx.arc(tx, ty, 5.6, 0, TAU); ctx.fill();
    sparkle(ctx, tx, ty, bonked ? 2.6 : 4.4, bonked ? '#c9c9c9' : C.yellow6);
  }
}

// The spell building: a magic circle turning on the ground, and sparkles
// spinning round her.
function drawAura(ctx, x, gy, y, k, t) {
  ctx.save();
  const r = 16 + 8 * k;
  ctx.globalAlpha = Math.min(1, k * 2);
  ctx.lineWidth = 2.4; ctx.strokeStyle = MAGIC;
  ctx.beginPath(); ctx.ellipse(x, gy, r, r * 0.45, 0, 0, TAU); ctx.stroke();
  ctx.lineWidth = 1.4; ctx.setLineDash([3, 4]); ctx.lineDashOffset = -t * 40;
  ctx.beginPath(); ctx.ellipse(x, gy, r - 5, (r - 5) * 0.45, 0, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 4; i++) {
    const a = t * 3 + (i * TAU) / 4;
    ctx.fillStyle = C.yellow6;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, gy + Math.sin(a) * r * 0.45, 1.6, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = Math.min(1, k * 1.5);
  for (let i = 0; i < 5; i++) {
    const a = t * 9 + (i * TAU) / 5;
    sparkle(ctx, x + Math.cos(a) * 22, y - 20 + Math.sin(a) * 9 - k * 6, 2.6 + k * 1.4, i % 2 ? C.yellow6 : '#ffffff');
  }
  ctx.restore();
}

// In flight: a star-headed comet with a violet tail pointing back the way
// she came.
function drawComet(ctx, s) {
  const w = s.warp;
  const at = (k) => {
    const e = k * k * (3 - 2 * k);
    return { x: w.x0 + (w.x1 - w.x0) * e, y: w.y0 + (w.y1 - w.y0) * e - (20 + Math.sin(k * Math.PI) * w.arc) };
  };
  const k = Math.min(1, (s.t - A.windup - A.vanish) / A.fly);
  const head = at(k), tail = at(Math.max(0, k - 0.22));
  const dx = head.x - tail.x, dy = head.y - tail.y, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(head.x + nx * 7, head.y + ny * 7);
  ctx.quadraticCurveTo((head.x + tail.x) / 2 + nx * 4, (head.y + tail.y) / 2 + ny * 4, tail.x, tail.y);
  ctx.quadraticCurveTo((head.x + tail.x) / 2 - nx * 4, (head.y + tail.y) / 2 - ny * 4, head.x - nx * 7, head.y - ny * 7);
  ctx.closePath();
  inked(ctx, MAGIC, 1.8);
  ctx.beginPath();
  ctx.moveTo(head.x + nx * 3, head.y + ny * 3);
  ctx.lineTo(tail.x + dx * 0.4, tail.y + dy * 0.4);
  ctx.lineTo(head.x - nx * 3, head.y - ny * 3);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.fillStyle = 'rgba(179, 136, 255, 0.4)';
  ctx.beginPath(); ctx.arc(head.x, head.y, 13, 0, TAU); ctx.fill();
  sparkle(ctx, head.x, head.y, 10, C.yellow6);
}

// Tag widths, measured once per label (re-measured after the font loads).
const tagWidths = new Map();
document.fonts?.ready.then(() => tagWidths.clear());

function drawTag(ctx, x, y, text, paid) {
  ctx.font = '800 8.5px "DM Sans", system-ui, sans-serif';
  let w = tagWidths.get(text);
  if (w === undefined) { w = ctx.measureText(text).width + 10; tagWidths.set(text, w); }
  ctx.fillStyle = INK;
  roundRect(ctx, x - w / 2 + 1.5, y - 5, w, 13, 3); ctx.fill();
  roundRect(ctx, x - w / 2, y - 6.5, w, 13, 3); inked(ctx, paid ? C.primary5 : C.red5, 1.3);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
}

function drawAlertBubble(ctx, x, y, life, startled) {
  const k = Math.min(1, (0.9 - life) / 0.12);
  const s = 0.4 + 0.6 * easeOutBack(k);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = C.yellow6;
  ctx.strokeStyle = C.neutral10;
  ctx.lineWidth = 2;
  const r = startled ? 10 : 8;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.neutral10;
  ctx.font = '900 12px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(startled ? '!!' : '!', 0, 1);
  ctx.restore();
}

function drawDizzy(ctx, x, y, t) {
  ctx.fillStyle = C.yellow6;
  ctx.strokeStyle = C.yellow8;
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 3; i++) {
    const a = t * 4 + (i / 3) * TAU;
    const px = x + Math.cos(a) * 11;
    const py = y + Math.sin(a) * 4;
    ctx.beginPath();
    for (let j = 0; j < 10; j++) {
      const b = (j / 10) * TAU - Math.PI / 2;
      const r = j % 2 ? 1.6 : 3.6;
      ctx.lineTo(px + Math.cos(b) * r, py + Math.sin(b) * r);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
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

function easeOutBack(k) {
  const c = 1.7;
  return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;
}
