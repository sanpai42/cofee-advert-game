// A following camera: it leads slightly in the direction Latte is moving,
// eases toward its target, and shows only a little past the playground's
// edge: a strip of street above the top one, under the HUD, and a sliver of
// walkway past the others, so the corner buttons hide no play either.

import { CONFIG } from './config.js';
import { clamp } from './collision.js';

export class Camera {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.zoom = 1;
    this.viewW = 1;
    this.viewH = 1;
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.baseZoom = 1;
    this.cssW = 1;
    this.cssH = 1;
    // < 1 zooms out (lookouts from the dome, the slide, the see-saw flight).
    this.zoomTarget = 1;
    this.zoomK = 1;
    // CSS px the HUD covers at the top: the view may rise past the world's
    // top edge by that much (plus a peek at the street), so it hides no play.
    this.topInset = 0;
  }

  resize(cssW, cssH) {
    const { targetArea, minZoom, maxZoom } = CONFIG.camera;
    this.cssW = cssW;
    this.cssH = cssH;
    this.baseZoom = clamp(Math.sqrt((cssW * cssH) / targetArea), minZoom, maxZoom);
    this.applyZoom();
  }

  applyZoom() {
    this.zoom = this.baseZoom * this.zoomK;
    this.viewW = this.cssW / this.zoom;
    this.viewH = this.cssH / this.zoom;
  }

  // Centre of the view, in world units, before shake.
  target(px, py, vx, vy) {
    const la = CONFIG.camera.lookAhead;
    return this.clampCenter(px + vx * la, py + vy * la);
  }

  clampCenter(cx, cy) {
    const { w, h } = CONFIG.world;
    const hw = this.viewW / 2;
    const hh = this.viewH / 2;
    const { street } = CONFIG.world;
    const { streetPeek, edgePeek: side } = CONFIG.camera;
    const above = Math.min(street, this.topInset / this.zoom + streetPeek);
    const y0 = -above, y1 = h + side;
    return {
      x: hw * 2 >= w + side * 2 ? w / 2 : clamp(cx, hw - side, w - hw + side),
      y: hh * 2 >= y1 - y0 ? (y0 + y1) / 2 : clamp(cy, y0 + hh, y1 - hh)
    };
  }

  snap(px, py) {
    const t = this.clampCenter(px, py);
    this.x = t.x;
    this.y = t.y;
  }

  update(dt, px, py, vx, vy) {
    if (Math.abs(this.zoomTarget - this.zoomK) > 0.001) {
      this.zoomK += (this.zoomTarget - this.zoomK) * Math.min(1, dt * 4);
      this.applyZoom();
    }
    const t = this.target(px, py, vx, vy);
    const k = 1 - Math.exp(-CONFIG.camera.lerp * dt);
    this.x += (t.x - this.x) * k;
    this.y += (t.y - this.y) * k;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 40);
      const a = Math.random() * Math.PI * 2;
      this.shakeX = Math.cos(a) * this.shake;
      this.shakeY = Math.sin(a) * this.shake;
    } else {
      this.shakeX = this.shakeY = 0;
    }
  }

  addShake(amount) {
    this.shake = Math.max(this.shake, amount);
  }

  // Top-left of the view in world units, shake included.
  get left() { return this.x - this.viewW / 2 + this.shakeX; }
  get top() { return this.y - this.viewH / 2 + this.shakeY; }

  worldToScreen(wx, wy) {
    return { x: (wx - this.left) * this.zoom, y: (wy - this.top) * this.zoom };
  }

  screenToWorld(sx, sy) {
    return { x: sx / this.zoom + this.left, y: sy / this.zoom + this.top };
  }

  isVisible(wx, wy, margin = 0) {
    return (
      wx > this.left - margin && wx < this.left + this.viewW + margin &&
      wy > this.top - margin && wy < this.top + this.viewH + margin
    );
  }
}
