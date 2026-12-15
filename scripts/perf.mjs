// Frame-time benchmark on a simulated weak phone: a 390x844 viewport at DPR 3
// (the game caps it), the CPU slowed down THROTTLE times, and Latte running
// around the playground. Prints frame-time percentiles and, with PROFILE=1,
// the hottest functions.
//   URL=...      page to test (default dist/index.html; add ?q=hd for fixed resolution)
//   THROTTLE=4   CPU slowdown        SECONDS=8   how long to run
//   DSF=3        device pixel ratio  GPU=1       canvas through SwiftShader
//   OFF=fog      skip the fog layer (to see what it costs)
import puppeteer from 'puppeteer-core';
const url = process.env.URL || new URL('../dist/index.html', import.meta.url).href;
const THROTTLE = Number(process.env.THROTTLE || 4);
const SECONDS = Number(process.env.SECONDS || 8);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: process.env.GPU ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: Number(process.env.DSF || 3), isMobile: true, hasTouch: true });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(url + (url.includes('?') ? '&' : '?') + 'debug&muted');
await new Promise((r) => setTimeout(r, 1200));
await page.evaluate(() => document.querySelector('#hint, .hint, #app')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
if (process.env.OFF) await page.evaluate((off) => { const c = window.__cofee; for (const k of off.split(',')) { if (k === 'fog') c.fog.draw = () => {}; } }, process.env.OFF);
const cdp = await page.createCDPSession();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
await page.evaluate(() => { if (window.__pt) Object.assign(window.__pt, { sim: 0, render: 0, n: 0 }); });
if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
// Record rAF deltas while the bot walks a loop around the playground and bonks.
await page.evaluate((secs) => {
  window.__frames = [];
  let last = performance.now();
  const tick = (now) => { window.__frames.push(now - last); last = now; if (window.__frames.length < secs * 200) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const c = window.__cofee;
  const route = [[560, 520], [900, 700], [860, 1100], [300, 1150], [200, 700], [560, 520]];
  let i = 0;
  window.__bot = setInterval(() => {
    c.game.timeLeft = 30;
    const [tx, ty] = route[i % route.length];
    const p = c.player;
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 40) i++;
    window.dispatchEvent(new KeyboardEvent(dx > 20 ? 'keydown' : 'keyup', { key: 'ArrowRight' }));
    window.dispatchEvent(new KeyboardEvent(dx < -20 ? 'keydown' : 'keyup', { key: 'ArrowLeft' }));
    window.dispatchEvent(new KeyboardEvent(dy > 20 ? 'keydown' : 'keyup', { key: 'ArrowDown' }));
    window.dispatchEvent(new KeyboardEvent(dy < -20 ? 'keydown' : 'keyup', { key: 'ArrowUp' }));
  }, 50);
}, SECONDS);
await new Promise((r) => setTimeout(r, SECONDS * 1000));
const frames = await page.evaluate(() => { clearInterval(window.__bot); return window.__frames.slice(10); });
const pt = await page.evaluate(() => window.__pt && { sim: (window.__pt.sim / window.__pt.n).toFixed(2), render: (window.__pt.render / window.__pt.n).toFixed(2) });
if (pt) console.log(`main thread per frame: simulate ${pt.sim}ms  render ${pt.render}ms`);
let profile;
if (process.env.PROFILE) profile = (await cdp.send('Profiler.stop')).profile;
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
const info = await page.evaluate(() => { const c = document.querySelector('canvas'); return { canvas: `${c.width}x${c.height}`, dist: Math.round(window.__cofee.game.elapsed) }; });
frames.sort((a, b) => a - b);
const pct = (p) => frames[Math.min(frames.length - 1, Math.floor(frames.length * p))].toFixed(1);
const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
console.log(`throttle ${THROTTLE}x  canvas ${info.canvas}  frames ${frames.length}  avg ${avg.toFixed(1)}ms (${(1000 / avg).toFixed(0)} fps)  p50 ${pct(0.5)}  p90 ${pct(0.9)}  p99 ${pct(0.99)}  >50ms ${frames.filter((f) => f > 50).length}`);
if (profile) {
  const self = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const dt = profile.timeDeltas; let total = 0;
  profile.samples.forEach((id, i) => { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + dt[i]); total += dt[i]; });
  for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${(100 * v / total).toFixed(1).padStart(5)}%  ${k}`);
}
console.log(errs.length ? errs : 'no errors');
await browser.close();
