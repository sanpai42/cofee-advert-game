// Controls, all at once, no mode switch:
//   Drag anywhere on the playground: a floating joystick appears under the thumb.
//   Tap the playground: walk there (tap a student to chase and bonk them).
//   Second finger while dragging, the BONK button, Space/J/Enter: bonk.
//   WASD / arrow keys: move.

const RADIUS = 46;
const DRAG_START = 10;
const TAP_TIME = 280;

export class Input {
  constructor(surface, joyEl, knobEl, bonkBtn) {
    this.surface = surface;
    this.joyEl = joyEl;
    this.knobEl = knobEl;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.active = null; // { id, sx, sy, t, drag }
    this.enabled = true;
    this.handlers = { tap: () => {}, bonk: () => {}, first: () => {} };
    this.firstDone = false;
    this.usedKeys = false; // moved with the keyboard this round (reset by the game)

    surface.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e, true));

    const press = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.first();
      if (this.enabled) this.handlers.bonk();
      bonkBtn.classList.add('is-pressed');
    };
    bonkBtn.addEventListener('pointerdown', press);
    const release = () => bonkBtn.classList.remove('is-pressed');
    bonkBtn.addEventListener('pointerup', release);
    bonkBtn.addEventListener('pointerleave', release);
    bonkBtn.addEventListener('pointercancel', release);

    window.addEventListener('keydown', (e) => {
      // Typing a name on the endcard isn't steering Latte.
      if (e.target && e.target.closest && e.target.closest('input, textarea')) return;
      const k = e.key.toLowerCase();
      if ([' ', 'j', 'enter'].includes(k)) {
        e.preventDefault();
        if (e.repeat) return;
        this.first();
        if (this.enabled) this.handlers.bonk();
        return;
      }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        e.preventDefault();
        this.first();
        this.keys.add(k);
        this.usedKeys = true;
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.release(); });
  }

  on(name, fn) { this.handlers[name] = fn; }

  first() {
    if (this.firstDone) return;
    this.firstDone = true;
    this.handlers.first();
  }

  get usingKeys() { return this.keys.size > 0; }
  get dragging() { return !!this.active?.drag; }

  // Desired movement, magnitude 0..1.
  vector() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('arrowleft') || k.has('a')) x -= 1;
    if (k.has('arrowright') || k.has('d')) x += 1;
    if (k.has('arrowup') || k.has('w')) y -= 1;
    if (k.has('arrowdown') || k.has('s')) y += 1;
    if (x || y) {
      const l = Math.hypot(x, y);
      return { x: x / l, y: y / l };
    }
    return this.stick;
  }

  down(e) {
    e.preventDefault();
    this.first();
    if (!this.enabled) return;
    if (this.active) {
      // A second finger while steering: bonk.
      this.handlers.bonk();
      return;
    }
    this.active = { id: e.pointerId, sx: e.clientX, sy: e.clientY, t: performance.now(), drag: false };
    try { this.surface.setPointerCapture(e.pointerId); } catch { /* fine */ }
  }

  move(e) {
    const a = this.active;
    if (!a || e.pointerId !== a.id) return;
    e.preventDefault();
    const dx = e.clientX - a.sx;
    const dy = e.clientY - a.sy;
    const d = Math.hypot(dx, dy);
    if (!a.drag && d > DRAG_START) {
      a.drag = true;
      this.joyEl.style.transform = `translate(${a.sx}px, ${a.sy}px)`;
      this.joyEl.classList.add('is-on');
    }
    if (!a.drag) return;
    // The base follows if the thumb drags past the rim, so you never run out of stick.
    if (d > RADIUS) {
      a.sx = e.clientX - (dx / d) * RADIUS;
      a.sy = e.clientY - (dy / d) * RADIUS;
      this.joyEl.style.transform = `translate(${a.sx}px, ${a.sy}px)`;
    }
    const kx = e.clientX - a.sx;
    const ky = e.clientY - a.sy;
    const kd = Math.min(RADIUS, Math.hypot(kx, ky));
    const m = kd < 6 ? 0 : Math.min(1, kd / (RADIUS * 0.8));
    const ang = Math.atan2(ky, kx);
    this.stick = { x: Math.cos(ang) * m, y: Math.sin(ang) * m };
    this.knobEl.style.transform = `translate(${Math.cos(ang) * kd}px, ${Math.sin(ang) * kd}px)`;
  }

  up(e, cancelled) {
    const a = this.active;
    if (!a || e.pointerId !== a.id) return;
    if (!a.drag && !cancelled && performance.now() - a.t < TAP_TIME && this.enabled) {
      this.handlers.tap(e.clientX, e.clientY);
    }
    this.release();
  }

  release() {
    this.active = null;
    this.stick = { x: 0, y: 0 };
    this.joyEl.classList.remove('is-on');
    this.knobEl.style.transform = 'translate(0px, 0px)';
  }
}
