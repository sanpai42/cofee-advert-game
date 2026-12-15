// Tap-to-move pathfinding: A* over a coarse grid with every solid inflated
// by Latte's radius, then string-pulled so she cuts straight across open
// ground instead of zig-zagging cell to cell.

import { CONFIG } from './config.js';
import { pointBlocked } from './collision.js';
import { SOLIDS } from './world.js';

const CELL = 16;
const { w: W, h: H } = CONFIG.world;
const COLS = Math.ceil(W / CELL);
const ROWS = Math.ceil(H / CELL);
const PAD = CONFIG.player.radius + 3;

const blocked = new Uint8Array(COLS * ROWS);
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    blocked[r * COLS + c] = pointBlocked((c + 0.5) * CELL, (r + 0.5) * CELL, PAD, SOLIDS) ? 1 : 0;
  }
}

const cellOf = (x, y) => [
  Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL))),
  Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL)))
];

// Nearest open cell, spiralling out: for a tap on the dome itself.
function nearestOpen(c, r) {
  if (!blocked[r * COLS + c]) return [c, r];
  for (let d = 1; d < 12; d++) {
    let best = null, bd = Infinity;
    for (let dr = -d; dr <= d; dr++) {
      for (let dc = -d; dc <= d; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS || blocked[rr * COLS + cc]) continue;
        const dd = dc * dc + dr * dr;
        if (dd < bd) { bd = dd; best = [cc, rr]; }
      }
    }
    if (best) return best;
  }
  return null;
}

// Can a circle of Latte's size travel straight from a to b?
export function clearPath(ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.max(1, Math.ceil(d / 8));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (pointBlocked(ax + (bx - ax) * t, ay + (by - ay) * t, CONFIG.player.radius, SOLIDS)) return false;
  }
  return true;
}

// Waypoints from (sx, sy) to near (tx, ty), excluding the start. Empty if unreachable.
export function findPath(sx, sy, tx, ty) {
  if (clearPath(sx, sy, tx, ty)) return [{ x: tx, y: ty }];
  const [sc, sr] = nearestOpen(...cellOf(sx, sy)) || [];
  const goal = nearestOpen(...cellOf(tx, ty));
  if (sc === undefined || !goal) return [];
  const [gc, gr] = goal;
  const start = sr * COLS + sc;
  const end = gr * COLS + gc;

  const g = new Float32Array(COLS * ROWS).fill(Infinity);
  const came = new Int32Array(COLS * ROWS).fill(-1);
  const closed = new Uint8Array(COLS * ROWS);
  const heap = new MinHeap();
  const h = (i) => {
    const dc = Math.abs((i % COLS) - gc), dr = Math.abs(((i / COLS) | 0) - gr);
    return Math.max(dc, dr) + 0.414 * Math.min(dc, dr);
  };
  g[start] = 0;
  heap.push(start, h(start));
  let found = false;
  while (heap.size) {
    const cur = heap.pop();
    if (cur === end) { found = true; break; }
    if (closed[cur]) continue;
    closed[cur] = 1;
    const c = cur % COLS, r = (cur / COLS) | 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const ni = nr * COLS + nc;
        if (blocked[ni] || closed[ni]) continue;
        // No cutting diagonally between two blocked cells.
        if (dr && dc && (blocked[r * COLS + nc] || blocked[nr * COLS + c])) continue;
        const ng = g[cur] + (dr && dc ? 1.414 : 1);
        if (ng < g[ni]) {
          g[ni] = ng;
          came[ni] = cur;
          heap.push(ni, ng + h(ni));
        }
      }
    }
  }
  if (!found) return [];

  const cells = [];
  for (let i = end; i !== -1 && i !== start; i = came[i]) cells.push(i);
  cells.reverse();
  if (!cells.length) return [{ x: tx, y: ty }];
  const pts = cells.map((i) => ({ x: ((i % COLS) + 0.5) * CELL, y: (((i / COLS) | 0) + 0.5) * CELL }));
  if (clearPath(pts[pts.length - 1].x, pts[pts.length - 1].y, tx, ty)) pts.push({ x: tx, y: ty });

  // String-pull: from each anchor, jump to the farthest waypoint in plain view.
  const out = [];
  let ax = sx, ay = sy, i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !clearPath(ax, ay, pts[j].x, pts[j].y)) j--;
    out.push(pts[j]);
    ax = pts[j].x; ay = pts[j].y;
    i = j + 1;
  }
  return out;
}

class MinHeap {
  constructor() { this.items = []; this.keys = []; }
  get size() { return this.items.length; }
  push(item, key) {
    const a = this.items, k = this.keys;
    a.push(item); k.push(key);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [a[p], a[i]] = [a[i], a[p]];
      [k[p], k[i]] = [k[i], k[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items, k = this.keys;
    const top = a[0];
    const lastA = a.pop(), lastK = k.pop();
    if (a.length) {
      a[0] = lastA; k[0] = lastK;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && k[l] < k[m]) m = l;
        if (r < a.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        [k[m], k[i]] = [k[i], k[m]];
        i = m;
      }
    }
    return top;
  }
}
