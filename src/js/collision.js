// Circle-vs-world collision. Entities are circles; solid equipment is
// axis-aligned rects or circles; the world edge is a fence.

import { CONFIG } from './config.js';

const { w: W, h: H, wall: WALL } = CONFIG.world;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Push a circle out of every solid it overlaps. Mutates e.x / e.y and
// removes the velocity component going into the surface, so sliding along
// walls feels smooth instead of sticky.
export function resolveCircle(e, r, solids) {
  for (let pass = 0; pass < 2; pass++) {
    for (const s of solids) {
      let nx, ny, depth;
      if (s.type === 'circle') {
        const dx = e.x - s.x;
        const dy = e.y - s.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        depth = s.r + r - d;
        if (depth <= 0) continue;
        nx = dx / d;
        ny = dy / d;
      } else {
        const cx = clamp(e.x, s.x, s.x + s.w);
        const cy = clamp(e.y, s.y, s.y + s.h);
        let dx = e.x - cx;
        let dy = e.y - cy;
        let d = Math.hypot(dx, dy);
        if (d === 0) {
          // Centre is inside the rect: leave by the nearest side.
          const left = e.x - s.x, right = s.x + s.w - e.x, top = e.y - s.y, bottom = s.y + s.h - e.y;
          const m = Math.min(left, right, top, bottom);
          if (m === left) { dx = -1; dy = 0; d = -left; }
          else if (m === right) { dx = 1; dy = 0; d = -right; }
          else if (m === top) { dx = 0; dy = -1; d = -top; }
          else { dx = 0; dy = 1; d = -bottom; }
          nx = dx; ny = dy; depth = r - d;
        } else {
          depth = r - d;
          if (depth <= 0) continue;
          nx = dx / d;
          ny = dy / d;
        }
      }
      e.x += nx * depth;
      e.y += ny * depth;
      if (e.vx !== undefined) {
        const vn = e.vx * nx + e.vy * ny;
        if (vn < 0) { e.vx -= vn * nx; e.vy -= vn * ny; }
      }
    }
  }
  const lo = WALL + r;
  if (e.x < lo) { e.x = lo; if (e.vx < 0) e.vx = 0; }
  if (e.x > W - lo) { e.x = W - lo; if (e.vx > 0) e.vx = 0; }
  if (e.y < lo) { e.y = lo; if (e.vy < 0) e.vy = 0; }
  if (e.y > H - lo) { e.y = H - lo; if (e.vy > 0) e.vy = 0; }
}

export function pointBlocked(x, y, pad, solids) {
  if (x < WALL + pad || x > W - WALL - pad || y < WALL + pad || y > H - WALL - pad) return true;
  for (const s of solids) {
    if (s.type === 'circle') {
      if ((x - s.x) ** 2 + (y - s.y) ** 2 < (s.r + pad) ** 2) return true;
    } else if (x > s.x - pad && x < s.x + s.w + pad && y > s.y - pad && y < s.y + s.h + pad) {
      return true;
    }
  }
  return false;
}

// How far a circle of radius `pad` can travel from (x, y) along a unit
// direction before touching something, up to maxDist. Marched in small
// steps: cheap enough for 10 students × 16 directions every frame.
export function clearance(x, y, dx, dy, maxDist, pad, solids) {
  const step = 9;
  for (let t = step; t <= maxDist; t += step) {
    if (pointBlocked(x + dx * t, y + dy * t, pad, solids)) return t - step;
  }
  return maxDist;
}

// True when nothing in `blockers` (SIGHT_BLOCKERS) crosses the segment.
// Exact segment tests, so it agrees with the fog shadows drawn in fog.js.
export function lineOfSight(ax, ay, bx, by, blockers) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 0.0001;
  for (const s of blockers) {
    if (s.type === 'circle') {
      // Standing under a tree's canopy doesn't blind you.
      if (s.canopy && (ax - s.x) ** 2 + (ay - s.y) ** 2 < s.r * s.r) continue;
      const t = clamp(((s.x - ax) * dx + (s.y - ay) * dy) / len2, 0, 1);
      const px = ax + dx * t - s.x;
      const py = ay + dy * t - s.y;
      if (px * px + py * py < s.r * s.r) return false;
    } else if (s.canopy && ax > s.x && ax < s.x + s.w && ay > s.y && ay < s.y + s.h) {
      continue; // inside a hedge, you can see out
    } else if (segmentHitsRect(ax, ay, dx, dy, s)) {
      return false;
    }
  }
  return true;
}

// Slab test: does the segment from (ax, ay) along (dx, dy), t in [0, 1], enter the rect?
function segmentHitsRect(ax, ay, dx, dy, r) {
  let t0 = 0;
  let t1 = 1;
  const axes = [[dx, ax, r.x, r.x + r.w], [dy, ay, r.y, r.y + r.h]];
  for (const [d, a, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (a <= lo || a >= hi) return false;
    } else {
      let ta = (lo - a) / d;
      let tb = (hi - a) / d;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta);
      t1 = Math.min(t1, tb);
      if (t0 >= t1) return false;
    }
  }
  return true;
}
