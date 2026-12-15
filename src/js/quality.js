// Render resolution: as sharp as the phone can keep at ~60 fps.
//
// Weak phones are almost always fill-rate bound (every frame paints the
// ground, the scene and the fog over the whole screen), so the one lever
// that matters is how many pixels the canvas has. We start from a pixel
// budget (smaller on phones that look low-end), then watch real frame
// times during play and step the resolution down if the game can't keep
// up. A downgrade costs a little sharpness; dropped frames cost the ad.
//
// Each step down must pay off: if the next window isn't clearly faster,
// fewer pixels weren't the problem (iOS Low Power Mode caps every page at
// 30 fps, or the phone is short on CPU, not GPU), so the step is undone and
// the resolution stays put from then on.
//
//   ?q=hd   fixed full resolution (screenshots, benchmarks)

export const weakDevice =
  (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 2;

const SLOW_MS = 1000 / 40; // a window averaging worse than ~40 fps steps down
const FAST_MS = 1000 / 57;
const WINDOW_MS = 1500;
const STEP = 0.8;
const MIN_DPR = 0.75;

export class Quality {
  constructor(onChange) {
    this.onChange = onChange;
    this.fixed = /[?&]q=hd\b/.test(location.search);
    this.maxDpr = Math.min(2, window.devicePixelRatio || 1);
    this.budget = weakDevice ? 0.6e6 : 1.0e6; // canvas pixels
    this.scale = 1;
    this.downgrades = 0;
    this.fastWindows = 0;
    this.frozen = false;
    this.before = 0; // average frame time before the last step down
    this.reset();
    this.cooldown = 2500; // ignore boot, font and audio warm-up hitches
  }

  // Device pixels per CSS pixel for a cssW x cssH canvas.
  dpr(cssW, cssH) {
    if (this.fixed) return this.maxDpr;
    const byBudget = Math.max(1, Math.sqrt(this.budget / Math.max(1, cssW * cssH)));
    return Math.max(Math.min(MIN_DPR, this.maxDpr), Math.min(this.maxDpr, byBudget) * this.scale);
  }

  reset() {
    this.frames = [];
    this.elapsed = 0;
  }

  // Call once per drawn frame while the game is playing.
  sample(ms) {
    if (this.fixed || this.frozen) return;
    if (this.cooldown > 0) { this.cooldown -= ms; return; }
    this.frames.push(Math.min(ms, 100));
    this.elapsed += ms;
    if (this.elapsed < WINDOW_MS) return;
    // Trimmed mean: one GC pause or a tab switch shouldn't count.
    const f = this.frames.sort((a, b) => a - b);
    const keep = f.slice(0, Math.max(1, Math.floor(f.length * 0.9)));
    const avg = keep.reduce((a, b) => a + b, 0) / keep.length;
    this.reset();
    if (this.before) {
      const helped = avg < this.before * 0.9;
      this.before = 0;
      if (!helped) {
        this.scale /= STEP;
        this.frozen = true;
        this.onChange?.();
        return;
      }
    }
    if (avg > SLOW_MS && this.scale * this.maxDpr > MIN_DPR + 0.01) {
      this.scale *= STEP;
      this.before = avg;
      this.downgrades++;
      this.fastWindows = 0;
      this.cooldown = 1000; // let the new size settle before judging again
      this.onChange?.();
    } else if (avg < FAST_MS && this.scale < 1 && this.downgrades < 2) {
      // Only climb back after a sustained run of easy frames, and only
      // until we've had to step down twice (no see-sawing).
      if (++this.fastWindows >= 4) {
        this.scale = Math.min(1, this.scale / STEP);
        this.fastWindows = 0;
        this.cooldown = 1000;
        this.onChange?.();
      }
    } else {
      this.fastWindows = 0;
    }
  }
}
