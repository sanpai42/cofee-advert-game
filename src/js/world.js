// The playground: where each piece of equipment stands, which parts are
// solid, where the sand slows you down, and where students hang out.
// Drawing lives in render.js; this file is data plus a few lookups.

import { CONFIG } from './config.js';
import { pointBlocked } from './collision.js';

const { w: W, h: H } = CONFIG.world;

export const SLIDE = {
  tower: { x: 150, y: 150, w: 84, h: 84 },
  chute: { x: 174, y: 234, w: 36, h: 140 },
  ladder: { x: 174, y: 116, w: 36, h: 34 },
  entry: { x: 192, y: 102 },
  top: { x: 192, y: 192 },
  exit: { x: 192, y: 402 }
};

export const SWINGS = {
  x1: 640, x2: 980, y: 196,
  posts: [640, 810, 980],
  seats: [700, 750, 870, 920]
};

export const SANDBOX = { x: 86, y: 560, w: 300, h: 220 };
export const DOME = { x: 640, y: 720, r: 88 };
export const SEESAW = { x: 870, y: 590, len: 160 };
export const COURT = { x: 70, y: 990, w: 400, h: 330, hoopX: 270, hoopY: 1010 };
export const MERRY = { x: 706, y: 1050, r: 56 };
export const FOUNTAIN = { x: 980, y: 1075, r: 28 };
// Dream School: Latte starts on its doorstep, fresh out of the office.
export const PLAYHOUSE = { x: 516, y: 332, w: 92, h: 70 };
// The door is on the right-hand side of the front wall.
export const DOOR = { x: PLAYHOUSE.x + PLAYHOUSE.w - 24, y: PLAYHOUSE.y + PLAYHOUSE.h + 6 };
// Hedge strips are long bushes: soft, slow to push through, and you can't
// see into them.
export const HEDGES = [
  { x: 975, y: 690, w: 32, h: 130 },
  { x: 280, y: 817, w: 120, h: 30 }
];
const inRect = (x, y, r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;

export const TREES = [
  { x: 565, y: 100, r: 36 },
  { x: 1040, y: 525, r: 32 },
  { x: 62, y: 418, r: 28 },
  { x: 528, y: 1012, r: 38 },
  { x: 1020, y: 1290, r: 34 },
  { x: 380, y: 420, r: 26 },
  { x: 760, y: 1330, r: 28 },
  { x: 1040, y: 820, r: 26 },
  { x: 420, y: 1350, r: 24 }
];

// Benches sit on their own patch of lawn beside a path, away from the
// equipment: one under the swings, one below the bottom path.
export const BENCHES = [
  { x: 875, y: 366, w: 70, h: 18 },
  { x: 660, y: 1240, w: 70, h: 18 }
];

// Bushes are soft: walk (slowly) right through them. They still block sight,
// so ducking into one hides you, and students hide in them too.
export const BUSHES = [
  { x: 300, y: 120, r: 27 },
  { x: 990, y: 630, r: 28 },
  { x: 160, y: 880, r: 27 },
  { x: 900, y: 880, r: 32 },
  { x: 532, y: 822, r: 25 },
  { x: 610, y: 1320, r: 27 }
];

// Everything solid. `blocksSight` marks what a student can hide behind.
// What each tall thing looks like on screen (it's drawn rising north of its
// footprint). The fog is cut away from these so it falls on the ground
// behind an object, never on the object itself.
const towerSprite = [{ type: 'rect', x: SLIDE.tower.x - 6, y: SLIDE.tower.y - 70, w: SLIDE.tower.w + 12, h: SLIDE.tower.h + 74 }];
const domeSprite = [{ type: 'ellipse', x: DOME.x, y: DOME.y - DOME.r * 0.2, rx: DOME.r + 4, ry: DOME.r * 0.78 }];
const houseRoofY = PLAYHOUSE.y + PLAYHOUSE.h - 40 - PLAYHOUSE.h * 0.55;
const houseSprite = [
  { type: 'rect', x: PLAYHOUSE.x - 2, y: houseRoofY, w: PLAYHOUSE.w + 4, h: PLAYHOUSE.y + PLAYHOUSE.h + 2 - houseRoofY },
  { type: 'poly', pts: [PLAYHOUSE.x - 12, houseRoofY + 10, PLAYHOUSE.x + PLAYHOUSE.w / 2, houseRoofY - 36, PLAYHOUSE.x + PLAYHOUSE.w + 12, houseRoofY + 10] }
];
const hedgeSprite = (h) => [{ type: 'rect', x: h.x - 2, y: h.y - 24, w: h.w + 4, h: h.h + 26 }];
const treeSprite = (t) => [
  { type: 'circle', x: t.x, y: t.y - t.r - 8, r: t.r * 1.08 },
  { type: 'rect', x: t.x - 6, y: t.y - 28, w: 12, h: 32 }
];
const bushSprite = (b) => [{ type: 'circle', x: b.x, y: b.y - 6, r: b.r * 1.12 }];

export const SOLIDS = [
  { type: 'rect', ...SLIDE.tower, blocksSight: true, sprite: towerSprite },
  { type: 'rect', ...SLIDE.chute, blocksSight: false },
  ...SWINGS.posts.map((x) => ({ type: 'circle', x, y: SWINGS.y, r: 9 })),
  { type: 'circle', x: DOME.x, y: DOME.y, r: DOME.r, blocksSight: true, sprite: domeSprite },
  { type: 'rect', x: SEESAW.x - SEESAW.len / 2, y: SEESAW.y - 7, w: SEESAW.len, h: 14 },
  // The hoop: only its pole stands on the ground. The backboard is up in
  // the air, so you walk under it (like a tree's canopy).
  { type: 'circle', x: COURT.hoopX, y: COURT.hoopY - 6, r: 8 },
  { type: 'circle', x: MERRY.x, y: MERRY.y, r: MERRY.r, blocksSight: false },
  { type: 'circle', x: FOUNTAIN.x, y: FOUNTAIN.y, r: FOUNTAIN.r },
  { type: 'rect', ...PLAYHOUSE, blocksSight: true, sprite: houseSprite },
  // A tree's trunk is what you bump into; its canopy is what hides you.
  ...TREES.map((t) => ({ type: 'circle', x: t.x, y: t.y, r: t.r * 0.55, blocksSight: true, sightR: t.r * 0.82, sprite: treeSprite(t) })),
  ...BENCHES.map((b) => ({ type: 'rect', ...b }))
];

// The shapes that cast fog-of-war shadows, and that students hide behind.
export const SIGHT_BLOCKERS = SOLIDS.filter((s) => s.blocksSight).map((s) =>
  s.type === 'circle'
    ? { type: 'circle', x: s.x, y: s.y, r: s.sightR ?? s.r, canopy: !!s.sightR, sprite: s.sprite }
    : { type: 'rect', x: s.x, y: s.y, w: s.w, h: s.h, sprite: s.sprite }
).concat(
  // Bushes aren't solid, but you can't see into or out of one. (`canopy`:
  // from inside, you can still see out.)
  BUSHES.map((b) => ({ type: 'circle', x: b.x, y: b.y, r: b.r * 0.85, canopy: true, sprite: bushSprite(b) })),
  HEDGES.map((h) => ({ type: 'rect', x: h.x, y: h.y, w: h.w, h: h.h, canopy: true, sprite: hedgeSprite(h) }))
);

// The bush at (x, y), if any.
export function bushAt(x, y) {
  for (const b of BUSHES) if ((x - b.x) ** 2 + (y - b.y) ** 2 < b.r * b.r) return b;
  for (const h of HEDGES) if (inRect(x, y, h)) return h;
  return null;
}

// Ground that slows anyone crossing it.
export function slowFactorAt(x, y) {
  const s = SANDBOX;
  if (x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h) return CONFIG.sandSlow;
  return bushAt(x, y) ? CONFIG.bushSlow : 1;
}

// Latte walks a little faster on a footpath (half-width PATH_HALF).
const PATH_HALF = 23;
export function pathBoostAt(x, y) {
  for (const p of PATHS) {
    for (let i = 1; i < p.length; i++) {
      const [ax, ay] = p[i - 1], [bx, by] = p[i];
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      if ((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 < PATH_HALF * PATH_HALF) return CONFIG.pathBoost;
    }
  }
  return 1;
}

// Spots tucked behind the things that block sight, for hide-and-seek.
export const HIDE_SPOTS = (() => {
  const spots = [];
  for (const s of SIGHT_BLOCKERS) {
    const cx = s.type === 'circle' ? s.x : s.x + s.w / 2;
    const cy = s.type === 'circle' ? s.y : s.y + s.h / 2;
    const r = s.type === 'circle' ? s.r : Math.hypot(s.w, s.h) / 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = cx + Math.cos(a) * (r + 22);
      const y = cy + Math.sin(a) * (r + 22);
      if (!pointBlocked(x, y, 16, SOLIDS)) spots.push({ x, y, cx, cy });
    }
  }
  // The middle of a bush is the best hiding spot of all.
  for (const b of BUSHES) spots.push({ x: b.x, y: b.y, cx: b.x, cy: b.y });
  for (const h of HEDGES) {
    const long = Math.max(h.w, h.h);
    for (let d = 24; d < long - 12; d += 40) {
      const x = h.w > h.h ? h.x + d : h.x + h.w / 2;
      const y = h.w > h.h ? h.y + h.h / 2 : h.y + d;
      spots.push({ x, y, cx: x, cy: y });
    }
  }
  return spots;
})();

// Where the ten students start and what they're doing when Latte arrives.
// One per zone-ish, so the whole playground gets explored.
export const SPAWNS = [
  { x: SWINGS.seats[0], y: SWINGS.y + 44, activity: 'swing', seat: 0 },
  { x: SWINGS.seats[3], y: SWINGS.y + 44, activity: 'swing', seat: 3 },
  { x: SLIDE.top.x, y: SLIDE.top.y, activity: 'slideTop' },
  { x: SANDBOX.x + 90, y: SANDBOX.y + 120, activity: 'dig' },
  { x: SANDBOX.x + 210, y: SANDBOX.y + 80, activity: 'dig' },
  { x: DOME.x + 70, y: DOME.y + 90, activity: 'wander' },
  { x: SEESAW.x - SEESAW.len / 2 + 14, y: SEESAW.y + 10, activity: 'seesaw', side: -1 },
  { x: SEESAW.x + SEESAW.len / 2 - 14, y: SEESAW.y + 10, activity: 'seesaw', side: 1 },
  { x: COURT.hoopX + 30, y: COURT.hoopY + 120, activity: 'hoop' },
  { x: MERRY.x - 90, y: MERRY.y + 40, activity: 'wander' }
];

export const PLAYER_START = { x: DOOR.x, y: PLAYHOUSE.y + PLAYHOUSE.h + 30 };

// Footpaths, as polylines, drawn under everything else. Keep them clear:
// nothing solid, no bush and no tree canopy may sit on one. Walking on a
// path is a little faster (see pathBoostAt).
export const PATHS = [
  [[W / 2 - 60, -20], [W / 2 - 60, 300], [470, 500], [470, 880], [640, 900], [820, 940], [820, 1180], [600, 1210], [500, 1290], [500, 1420]],
  [[-20, 470], [200, 470], [470, 500], [760, 420], [1120, 420]],
  // To the court: it runs on under the court's edge, so the court caps it.
  [[470, 880], [420, 925], [420, 1000]],
  [[820, 940], [1120, 940]],
  // Doorstep of Dream School down to the main path
  [[DOOR.x, 404], [DOOR.x, 470]]
];

// Where a footpath meets the boundary hedge there's a gate (closed: the
// playground's edge doesn't move). `at` is the path's centre along that side.
export const EDGE_GATES = [
  { side: 'left', at: 470 },
  { side: 'right', at: 420 },
  { side: 'right', at: 940 },
  { side: 'bottom', at: 500 }
];

export const BOUNDS = { w: W, h: H };
