// Fog of war: Latte can't see behind tall things. Every sight blocker casts
// a shadow away from her eye, the way top-down games do line-of-sight fog:
// one clean shadow layer with an even, feathered edge.
//
// Cheap by design: the shadows are drawn once into a quarter-size layer,
// blurred there (tiny, so the blur costs almost nothing), and scaled up
// with smoothing onto the scene. Where canvas `filter` isn't available
// (older iOS Safari), two passes of a one-pixel box blur stand in.
//
// The ground stays dimly visible in shadow (you remember the playground);
// students in shadow are hidden by main.js using the exact lineOfSight test.

const FAR = 2600;
const SHADOW_ALPHA = 0.62;
const FOG_RGB = '6, 34, 22';
const FEATHER = 2.5; // world units of edge: printed shadows are hard
// Four-colour press: the fog is a flat, hard-edged shadow, like a comic's
// spot shadow. (A dot screen here clashed with the lawn's dots: moire.)
const PRESS_HARD = true;
const FOG_SCALE = 0.35; // of device pixels: crisp enough for the dots, cheap without a blur

export class Fog {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.soft = document.createElement('canvas');
    this.sctx = this.soft.getContext('2d');
    this.scale = FOG_SCALE;
    this.canBlur = supportsFilter(this.sctx);
  }

  resize(deviceW, deviceH) {
    for (const c of [this.canvas, this.soft]) {
      c.width = Math.max(1, Math.round(deviceW * this.scale));
      c.height = Math.max(1, Math.round(deviceH * this.scale));
    }
  }

  // cam: Camera; eye: world point; blockers: SIGHT_BLOCKERS; strength 0..1
  // fades the whole effect in at the start and out on the endcard.
  draw(target, cam, eye, blockers, strength = 1) {
    if (strength <= 0) return;
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    const k = W / cam.viewW;
    const ox = cam.left;
    const oy = cam.top;
    const sx = (x) => (x - ox) * k;
    const sy = (y) => (y - oy) * k;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // One path for every shadow, filled once, so overlaps never double up.
    ctx.fillStyle = `rgb(${FOG_RGB})`;
    ctx.beginPath();
    const margin = 200;
    const near = [];
    for (const b of blockers) {
      const bx = b.type === 'circle' ? b.x : b.x + b.w / 2;
      const by = b.type === 'circle' ? b.y : b.y + b.h / 2;
      // A shadow can reach the view from a blocker just off-screen.
      if (!cam.isVisible(bx, by, margin + (b.r || Math.max(b.w, b.h)))) continue;
      // From inside a hedge you see out, and it doesn't fog itself.
      if (b.canopy && b.type === 'rect' && eye.x > b.x && eye.x < b.x + b.w && eye.y > b.y && eye.y < b.y + b.h) continue;
      near.push(b);
      const poly = b.type === 'circle' ? circleShadow(eye, b) : rectShadow(eye, b);
      if (!poly) continue;
      ctx.moveTo(sx(poly[0]), sy(poly[1]));
      for (let i = 2; i < poly.length; i += 2) ctx.lineTo(sx(poly[i]), sy(poly[i + 1]));
      ctx.closePath();
    }
    ctx.fill();

    // Tall things are drawn rising north of their footprint, showing their
    // south face. From in front, Latte sees that face: cut its shape out of
    // the fog so the shadow lies on the ground behind it. From behind, a
    // building, hedge or tower hides its face from her: fog the whole shape.
    // (Trees, bushes and the dome look the same from every side, so from
    // behind they're simply left to whatever shadow covers them.) A short
    // blend in between avoids a pop as she walks past.
    const sprites = [];
    for (const b of near) {
      if (!b.sprite) continue;
      const midY = b.type === 'circle' ? b.y : b.y + b.h / 2;
      sprites.push({ b, front: Math.max(0, Math.min(1, (eye.y - midY + 24) / 48)) });
    }
    ctx.fillStyle = `rgb(${FOG_RGB})`;
    for (const { b, front } of sprites) {
      if (front >= 1 || b.type !== 'rect') continue;
      ctx.globalAlpha = 1 - front;
      spritePath(ctx, b.sprite, sx, sy, k);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'destination-out';
    for (const { b, front } of sprites) {
      if (front <= 0) continue;
      ctx.globalAlpha = front;
      spritePath(ctx, b.sprite, sx, sy, k);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Gentle falloff with distance, so the edges of the view feel murky
    // without ever hiding a student who's in plain sight.
    // (Not in the press look: unblurred, the browser's gradient dithering
    // shows up as a pixel grid once the small layer is scaled up.)
    if (!PRESS_HARD) {
      const ex = sx(eye.x);
      const ey = sy(eye.y);
      const reach = Math.max(W, H);
      const g = ctx.createRadialGradient(ex, ey, reach * 0.32, ex, ey, reach * 0.9);
      g.addColorStop(0, `rgba(${FOG_RGB}, 0)`);
      g.addColorStop(1, `rgba(${FOG_RGB}, 0.5)`);
      ctx.globalCompositeOperation = 'destination-over'; // under the shadows
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Printed shadows have hard edges: no blur pass, straight onto the scene.
    if (PRESS_HARD) {
      target.save();
      target.setTransform(1, 0, 0, 1, 0, 0);
      target.globalAlpha = SHADOW_ALPHA * strength;
      target.imageSmoothingEnabled = true;
      target.drawImage(this.canvas, 0, 0, target.canvas.width, target.canvas.height);
      target.restore();
      return;
    }

    // Feather the edges on the small layer.
    const blur = Math.max(1, FEATHER * k * 0.5);
    const s = this.sctx;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.clearRect(0, 0, W, H);
    if (this.canBlur) {
      s.filter = `blur(${blur.toFixed(2)}px)`;
      s.drawImage(this.canvas, 0, 0);
      s.filter = 'none';
    } else {
      // Box blur: average four copies nudged by a pixel, twice (ping-pong).
      boxPass(this.canvas, s);
      ctx.clearRect(0, 0, W, H);
      boxPass(this.soft, ctx);
      s.clearRect(0, 0, W, H);
      s.drawImage(this.canvas, 0, 0);
    }

    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.globalAlpha = SHADOW_ALPHA * strength;
    target.imageSmoothingEnabled = true;
    target.drawImage(this.soft, 0, 0, target.canvas.width, target.canvas.height);
    target.restore();
  }
}

// The region behind a circle: from its two tangent points out to FAR.
// The chord between the tangents darkens the circle's far half, which reads
// as seeing only the side of the dome or tree that faces you.
function circleShadow(e, c) {
  const dx = e.x - c.x;
  const dy = e.y - c.y;
  const d = Math.hypot(dx, dy);
  if (d <= c.r + 0.5) return null;
  const phi = Math.atan2(dy, dx);
  const beta = Math.acos(c.r / d);
  const t1x = c.x + Math.cos(phi + beta) * c.r;
  const t1y = c.y + Math.sin(phi + beta) * c.r;
  const t2x = c.x + Math.cos(phi - beta) * c.r;
  const t2y = c.y + Math.sin(phi - beta) * c.r;
  const [f1x, f1y] = away(e, t1x, t1y);
  const [f2x, f2y] = away(e, t2x, t2y);
  // A midpoint far out keeps wide shadows from cutting a corner back into view.
  const [fmx, fmy] = away(e, c.x, c.y);
  return [t1x, t1y, f1x, f1y, fmx, fmy, f2x, f2y, t2x, t2y];
}

// The region behind a rect, between its two silhouette corners.
function rectShadow(e, r) {
  const corners = [
    [r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]
  ];
  const base = Math.atan2(r.y + r.h / 2 - e.y, r.x + r.w / 2 - e.x);
  let min = Infinity, max = -Infinity, cMin, cMax;
  for (const c of corners) {
    let a = Math.atan2(c[1] - e.y, c[0] - e.x) - base;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    if (a < min) { min = a; cMin = c; }
    if (a > max) { max = a; cMax = c; }
  }
  const [f1x, f1y] = away(e, cMin[0], cMin[1]);
  const [f2x, f2y] = away(e, cMax[0], cMax[1]);
  const [fmx, fmy] = away(e, r.x + r.w / 2, r.y + r.h / 2);
  // Include the rect itself, so nothing on its far side peeks between the corners.
  return [cMin[0], cMin[1], f1x, f1y, fmx, fmy, f2x, f2y, cMax[0], cMax[1], r.x + r.w / 2, r.y + r.h / 2];
}

function away(e, x, y) {
  const dx = x - e.x;
  const dy = y - e.y;
  const d = Math.hypot(dx, dy) || 0.25;
  return [x + (dx / d) * FAR, y + (dy / d) * FAR];
}

function boxPass(src, dst) {
  dst.globalCompositeOperation = 'lighter';
  dst.globalAlpha = 0.25;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) dst.drawImage(src, dx, dy);
  dst.globalAlpha = 1;
  dst.globalCompositeOperation = 'source-over';
}

// The drawn outline of a tall object, as one path in fog-layer pixels.
function spritePath(ctx, shapes, sx, sy, k) {
  ctx.beginPath();
  for (const sh of shapes) {
    if (sh.type === 'rect') ctx.rect(sx(sh.x), sy(sh.y), sh.w * k, sh.h * k);
    else if (sh.type === 'circle') { ctx.moveTo(sx(sh.x) + sh.r * k, sy(sh.y)); ctx.arc(sx(sh.x), sy(sh.y), sh.r * k, 0, Math.PI * 2); }
    else if (sh.type === 'ellipse') { ctx.moveTo(sx(sh.x) + sh.rx * k, sy(sh.y)); ctx.ellipse(sx(sh.x), sy(sh.y), sh.rx * k, sh.ry * k, 0, 0, Math.PI * 2); }
    else if (sh.type === 'poly') {
      ctx.moveTo(sx(sh.pts[0]), sy(sh.pts[1]));
      for (let i = 2; i < sh.pts.length; i += 2) ctx.lineTo(sx(sh.pts[i]), sy(sh.pts[i + 1]));
      ctx.closePath();
    }
  }
}

// Can this browser blur canvas drawing? (Older iOS Safari silently ignores it.)
function supportsFilter(ctx) {
  try {
    ctx.filter = 'blur(2px)';
    const ok = ctx.filter === 'blur(2px)';
    ctx.filter = 'none';
    return ok;
  } catch {
    return false;
  }
}
