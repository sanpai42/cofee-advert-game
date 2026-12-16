// Everything else on the playground Latte can use (the slide and the
// roundabout live in player.js). Walk into an item to use it: she plays a
// short scripted action, then gets a payoff. While she's busy the round clock
// is paused (main.js). Each item has a cooldown so it can't be spammed.

import { CONFIG } from './config.js';
import { clamp, pointBlocked, resolveCircle } from './collision.js';
import { swingSeatPos } from './render.js';
import { SWINGS, SEESAW, DOME, SANDBOX, COURT, FOUNTAIN, PLAYHOUSE, BENCHES, SOLIDS } from './world.js';

const P = CONFIG.player;
const TAU = Math.PI * 2;

const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

// Is she moving toward (x, y) at some speed? Stops items triggering when you
// merely brush past.
function heading(p, x, y, min = 30) {
  const dx = x - p.x, dy = y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  return (p.vx * dx + p.vy * dy) / d > min;
}

// Nearest free spot for a circle of Latte's size, walking back from (x, y)
// toward (fx, fy) until it's clear.
function freeSpot(x, y, fx, fy) {
  for (let i = 0; i <= 30; i++) {
    const k = i / 30;
    const px = x + (fx - x) * k, py = y + (fy - y) * k;
    if (!pointBlocked(px, py, P.radius, SOLIDS)) return { x: px, y: py };
  }
  return { x: fx, y: fy };
}

// Aim a flight at the nearest student in reach (leading them a little), or
// (fbx, fby) away when nobody's close. a.phase becomes 'fly'.
function aimFlight(api, p, a, fbx, fby) {
  const s = api.nearestBonkable(340, p.x, p.y);
  let tx, ty;
  if (s) { tx = s.x + s.vx * 0.6; ty = s.y + s.vy * 0.6; }
  else { tx = p.x + fbx; ty = p.y + fby; }
  const { w, h, wall } = CONFIG.world;
  tx = clamp(tx, wall + P.radius, w - wall - P.radius);
  ty = clamp(ty, wall + P.radius, h - wall - P.radius);
  const spot = freeSpot(tx, ty, p.x, p.y + 30);
  Object.assign(a, { phase: 'fly', t0: a.t, sx: p.x, sy: p.y, z0: p.z, tx: spot.x, ty: spot.y });
}

// The arc itself, then a landing slam that bonks whoever's under her
// (an assist for `tool`). Returns true once she's down.
function flight(api, p, a, tool) {
  const dur = 0.85;
  const k = Math.min(1, (a.t - a.t0) / dur);
  p.x = a.sx + (a.tx - a.sx) * k;
  p.y = a.sy + (a.ty - a.sy) * k;
  p.z = a.z0 * (1 - k) + Math.sin(k * Math.PI) * 120;
  p.sortOverride = null;
  p.leanOverride = (a.tx > a.sx ? 1 : -1) * Math.sin(k * TAU) * 0.6;
  if (Math.abs(a.tx - a.sx) > 4) p.face = Math.sign(a.tx - a.sx);
  if (k < 1) return false;
  finish(p);
  p.squash = 0.35;
  api.slam(p.x, p.y, tool);
  return true;
}

function finish(p, cd = 0.8) {
  p.mode = 'walk';
  p.modeT = 0;
  p.z = 0;
  p.useCd = cd;
  p.carry = null;
  p.sortOverride = null;
  p.leanOverride = null;
  resolveCircle(p, P.radius, SOLIDS);
}

// ------------------------------------------------------------------ items

export function createInteractions(api) {
  const items = [];

  // Swings: hop on an empty seat, swing, and get flung at the nearest
  // student (like the see-saw), landing with a slam that bonks them.
  SWINGS.seats.forEach((sx, i) => {
    items.push({
      id: `swing${i}`, label: 'SWING!', cooldown: 4,
      sign: () => ({ x: sx, y: SWINGS.y - 6 }),
      anchor: () => ({ x: sx, y: SWINGS.y + 30 }),
      available: () => !api.scene.swingOccupied[i],
      trigger: (p) => dist(p.x, p.y, sx, SWINGS.y + 30) < 22 && Math.hypot(p.vx, p.vy) > 30,
      start(p, a) {
        api.scene.swingOccupied[i] = true;
        api.scene.swingAmp[i] = 1;
        a.dur = 1.5;
        api.audio.tap();
      },
      update(p, a) {
        if (a.phase === 'fly') return flight(api, p, a, 'swing');
        const pos = swingSeatPos(i, api.scene.swingPhase[i], api.scene.swingAmp[i]);
        p.x = pos.x; p.y = pos.y; p.z = 14 + pos.z;
        p.vx = 0; p.vy = Math.cos(api.scene.swingPhase[i]) * 60;
        p.leanOverride = Math.cos(api.scene.swingPhase[i]) * 0.25;
        if (a.t < a.dur) return false;
        // Let go: off the seat and through the air, forward if nobody's near.
        api.scene.swingOccupied[i] = false;
        aimFlight(api, p, a, 0, 220);
        api.fx.word('YEET!', p.x, p.y - 60, { size: 1 });
        api.audio.juke();
        return false;
      }
    });
  });

  // See-saw: stomp an end and get catapulted, homing on the nearest student,
  // landing with a slam that bonks them.
  [-1, 1].forEach((side) => {
    const ex = SEESAW.x + side * (SEESAW.len / 2 - 14);
    items.push({
      id: `seesaw${side}`, label: 'STOMP!', cooldown: 6,
      sign: () => ({ x: ex, y: SEESAW.y - 44 }),
      anchor: () => ({ x: ex, y: SEESAW.y }),
      // Not while a student is riding this end.
      available: () => !api.students().some((s) => s.activity === 'seesaw' && s.state === 'idle' && s.side === side),
      trigger: (p) => dist(p.x, p.y, ex, SEESAW.y) < 32 && heading(p, ex, SEESAW.y, 25),
      start(p, a) {
        a.fromX = p.x; a.fromY = p.y;
        a.phase = 'stomp';
        api.scene.seesawForce = side * 0.9;
        api.audio.tap();
      },
      update(p, a) {
        if (a.phase === 'stomp') {
          const k = Math.min(1, a.t / 0.28);
          p.x = a.fromX + (ex - a.fromX) * k;
          p.y = a.fromY + (SEESAW.y + 2 - a.fromY) * k;
          p.z = Math.sin(k * Math.PI) * 18 + k * 8;
          p.sortOverride = SEESAW.y + 12;
          if (k < 1) return false;
          // Flip! Aim for the nearest student in reach, or just outward.
          api.scene.seesawForce = -side * 0.9;
          aimFlight(api, p, a, side * 210, 40);
          api.fx.word('BOING!', p.x, p.y - 70, { color: '#ffffff', size: 1 });
          api.audio.boing();
          return false;
        }
        if (!flight(api, p, a, 'seesaw')) return false;
        api.scene.seesawForce = undefined;
        return true;
      }
    });
  });

  // Climbing dome: scramble to the top for a lookout over the fog.
  items.push({
    id: 'dome', label: 'CLIMB!', cooldown: 5,
    sign: () => ({ x: DOME.x, y: DOME.y - DOME.r - 30 }),
    anchor: () => ({ x: DOME.x, y: DOME.y }),
    available: () => true,
    trigger: (p) => dist(p.x, p.y, DOME.x, DOME.y) < DOME.r + P.radius + 4 && heading(p, DOME.x, DOME.y, 30),
    start(p, a) {
      a.fromX = p.x; a.fromY = p.y;
      a.ang = Math.atan2(p.y - DOME.y, p.x - DOME.x);
      a.phase = 'up';
      api.audio.climb();
    },
    update(p, a, input) {
      const top = DOME.r * 0.95;
      p.sortOverride = DOME.y + DOME.r + 2;
      if (a.phase === 'up') {
        const k = Math.min(1, a.t / 0.55);
        p.x = a.fromX + (DOME.x - a.fromX) * k;
        p.y = a.fromY + (DOME.y + 4 - a.fromY) * k;
        p.z = top * Math.sin(k * Math.PI / 2);
        if (k < 1) return false;
        a.phase = 'look'; a.t0 = a.t;
        api.fx.word('LOOKOUT!', p.x, p.y - p.z - 50, { color: '#ffffff', size: 1 });
        return false;
      }
      if (a.phase === 'look') {
        p.z = top + Math.sin((a.t - a.t0) * 6) * 2;
        // Leave early by pushing a direction; otherwise after a good look.
        const held = a.t - a.t0;
        if ((input.x || input.y) && held > 0.5) a.ang = Math.atan2(input.y, input.x);
        else if (held < 1.8) return false;
        a.phase = 'down'; a.t0 = a.t;
        // Keep the arrows up for a moment after hopping down.
        api.reveal(1.5, { quiet: true });
        const r = DOME.r + P.radius + 4;
        const spot = freeSpot(DOME.x + Math.cos(a.ang) * r, DOME.y + Math.sin(a.ang) * r, DOME.x + Math.cos(a.ang) * (r + 60), DOME.y + Math.sin(a.ang) * (r + 60));
        Object.assign(a, { sx: p.x, sy: p.y, tx: spot.x, ty: spot.y });
        return false;
      }
      const k = Math.min(1, (a.t - a.t0) / 0.4);
      p.x = a.sx + (a.tx - a.sx) * k;
      p.y = a.sy + (a.ty - a.sy) * k;
      p.z = top * (1 - k) + Math.sin(k * Math.PI) * 20;
      if (k < 1) return false;
      finish(p);
      p.squash = 0.25;
      api.fx.dust(p.x, p.y, 6);
      return true;
    }
  });

  // Sandbox: dig at the sparkling X to unearth the storm hammer.
  const dig = { x: SANDBOX.x + 220, y: SANDBOX.y + 150, readyAt: 0 };
  api.scene.digSpot = dig;
  items.push({
    id: 'dig', label: 'DIG!', cooldown: 0,
    sign: () => ({ x: dig.x, y: dig.y - 34 }),
    anchor: () => dig,
    available: () => api.scene.time >= dig.readyAt,
    trigger: (p) => dist(p.x, p.y, dig.x, dig.y) < 20,
    start(p, a) {
      a.dur = 0.9;
      p.vx = p.vy = 0;
    },
    update(p, a) {
      p.squash = 0.15 + Math.abs(Math.sin(a.t * 18)) * 0.15;
      if (Math.random() < 0.5) api.fx.sand(dig.x + (Math.random() - 0.5) * 16, dig.y);
      // Something powerful is stirring under the sand...
      if (!a.charged && a.t > a.dur - 0.45) {
        a.charged = true;
        api.audio.charge(0.45);
      }
      if (a.t > a.dur - 0.45 && Math.random() < 0.6) api.fx.zap(dig.x, dig.y + 10, 1);
      if (a.t < a.dur) return false;
      finish(p, 0.4);
      api.thunder();
      // Bury the next one somewhere else in the sand.
      dig.x = SANDBOX.x + 40 + Math.random() * (SANDBOX.w - 80);
      dig.y = SANDBOX.y + 40 + Math.random() * (SANDBOX.h - 80);
      dig.readyAt = api.scene.time + 30;
      return true;
    }
  });

  // Basketball: shoot from the free-throw spot. Swish, then the rebound
  // homes in on the nearest student.
  const ftX = COURT.hoopX, ftY = COURT.y + 132;
  items.push({
    id: 'hoop', label: 'SHOOT!', cooldown: 9,
    sign: () => ({ x: ftX, y: ftY - 40 }),
    anchor: () => ({ x: ftX, y: ftY }),
    available: () => true,
    trigger: (p) => dist(p.x, p.y, ftX, ftY) < 26 && Math.hypot(p.vx, p.vy) > 20,
    start(p, a) {
      a.dur = 0.5;
      p.carry = 'ball';
      p.face = 1;
      p.vx = p.vy = 0;
    },
    update(p, a) {
      p.x += (ftX - p.x) * 0.2;
      p.y += (ftY - p.y) * 0.2;
      p.z = Math.sin(Math.min(1, a.t / a.dur) * Math.PI) * 10;
      if (a.t < a.dur) return false;
      finish(p);
      api.shoot(p.x, p.y - 58, COURT.hoopX, COURT.hoopY - 62);
      return true;
    }
  });

  // Fountain: a quick sip and she's refilled: +10s on the clock and faster
  // for 5s. A long cooldown so it can't be farmed.
  items.push({
    id: 'fountain', label: 'HYDRATE!', cooldown: 45,
    sign: () => ({ x: FOUNTAIN.x, y: FOUNTAIN.y - 50 }),
    anchor: () => FOUNTAIN,
    available: () => true,
    trigger: (p) => dist(p.x, p.y, FOUNTAIN.x, FOUNTAIN.y) < FOUNTAIN.r + P.radius + 4 && heading(p, FOUNTAIN.x, FOUNTAIN.y, 25),
    start(p, a) {
      a.dur = 0.7;
      p.vx = p.vy = 0;
      p.face = FOUNTAIN.x >= p.x ? 1 : -1;
      api.audio.slurp();
    },
    update(p, a) {
      p.leanOverride = p.face * 0.3 * Math.min(1, a.t / 0.2);
      if (Math.random() < 0.4) api.fx.drop(FOUNTAIN.x, FOUNTAIN.y - 24);
      if (a.t < a.dur) return false;
      finish(p);
      p.buffT = 5;
      api.addTime(CONFIG.fountainBonus, CONFIG.timeCap + CONFIG.fountainBonus);
      api.fx.word('HYDRATED!', p.x, p.y - 60, { color: '#9be7ff', size: 1 });
      for (let i = 0; i < 8; i++) api.fx.steam(p.x, p.y - 40);
      return true;
    }
  });

  // Dream School: ring the bell at the door. PAY UP! freezes nearby students.
  const doorX = PLAYHOUSE.x + 24, doorY = PLAYHOUSE.y + PLAYHOUSE.h + 6;
  items.push({
    id: 'bell', label: 'RING!', cooldown: 14,
    // Above the roof, so it never covers the DREAM SCHOOL board.
    sign: () => ({ x: PLAYHOUSE.x + PLAYHOUSE.w / 2, y: PLAYHOUSE.y - 50 }),
    anchor: () => ({ x: doorX, y: doorY }),
    available: () => true,
    trigger: (p) => dist(p.x, p.y, doorX, doorY) < 28 && p.vy < -20,
    start(p, a) {
      a.dur = 0.65;
      a.rings = 0;
      p.vx = p.vy = 0;
    },
    update(p, a) {
      const n = Math.floor(a.t / 0.2);
      if (n > a.rings && n <= 2) { a.rings = n; api.audio.bell(); }
      p.squash = Math.abs(Math.sin(a.t * 20)) * 0.12;
      if (a.t < a.dur) return false;
      finish(p);
      api.fx.word('PAY UP!', PLAYHOUSE.x + PLAYHOUSE.w / 2, PLAYHOUSE.y - 40, { big: true, size: 1.1 });
      api.freeze(p.x, p.y, 400, 1.8);
      return true;
    }
  });

  // Benches: sit and check the CoFee app. Every unpaid student shows up for 4s.
  BENCHES.forEach((b, i) => {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    items.push({
      id: `bench${i}`, label: 'CHECK APP', cooldown: 12,
      sign: () => ({ x: cx, y: b.y - 34 }),
      anchor: () => ({ x: cx, y: cy }),
      available: () => true,
      trigger: (p) => {
        const nx = clamp(p.x, b.x, b.x + b.w), ny = clamp(p.y, b.y, b.y + b.h);
        return dist(p.x, p.y, nx, ny) < P.radius + 5 && heading(p, nx, ny, 25);
      },
      start(p, a) {
        a.dur = 1.0;
        a.fromX = p.x; a.fromY = p.y;
        p.vx = p.vy = 0;
        p.carry = 'phone';
        api.audio.tap();
      },
      update(p, a) {
        const k = Math.min(1, a.t / 0.2);
        p.x = a.fromX + (cx - a.fromX) * k;
        p.y = a.fromY + (b.y + b.h + 2 - a.fromY) * k;
        p.z = 6 * k;
        if (a.t < a.dur) return false;
        finish(p);
        p.y = b.y + b.h + P.radius + 2;
        api.reveal(4);
        return true;
      }
    });
  });

  return items;
}

// ------------------------------------------------------------------ runner

export class Interactions {
  constructor(api) {
    this.api = api;
    this.items = createInteractions(api);
    this.cd = Object.fromEntries(this.items.map((i) => [i.id, 0]));
    this.active = null;
  }

  reset() {
    this.active = null;
    for (const k in this.cd) this.cd[k] = 0;
    this.api.scene.digSpot.readyAt = 0;
  }

  ready(item) {
    return this.cd[item.id] <= this.api.scene.time && item.available();
  }

  // Called every frame while she's walking.
  tryStart(p) {
    if (p.mode !== 'walk' || p.useCd > 0 || p.swinging) return;
    for (const item of this.items) {
      if (!this.ready(item) || !item.trigger(p)) continue;
      this.active = { item, state: { t: 0 } };
      p.mode = 'act';
      p.modeT = 0;
      p.boostT = 0;
      item.start(p, this.active.state);
      this.api.onUse(item.id);
      return;
    }
  }

  update(p, dt, input) {
    const a = this.active;
    if (!a) return;
    a.state.t += dt;
    if (a.item.update(p, a.state, input)) {
      this.cd[a.item.id] = this.api.scene.time + a.item.cooldown;
      this.active = null;
    }
  }

  // The closest usable item within reach, for the hint sign.
  nearestSign(p, maxDist) {
    let best = null, bd = maxDist;
    for (const item of this.items) {
      if (!this.ready(item)) continue;
      const an = item.anchor();
      const d = dist(p.x, p.y, an.x, an.y);
      if (d < bd) { bd = d; best = { ...item.sign(), text: item.label, d }; }
    }
    return best;
  }
}
