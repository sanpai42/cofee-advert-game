// Walks Latte into every piece of playground equipment and checks it starts,
// pauses the clock and does its thing. Run after `npm run build`.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new' });
const page = await browser.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(new URL('../dist/index.html?debug&muted', import.meta.url).href);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await sleep(300);
// Clear the see-saw riders so its ends are free, and the swing riders: a
// teleport lands Latte right beside them, which counts as an ambush (they
// freeze and she auto-bonks one instead of sitting down).
await page.evaluate(() => {
  const c = window.__cofee;
  for (const s of c.students) {
    if (s.activity === 'seesaw') { s.activity = 'wander'; s.state = 'idle'; s.y += 60; }
    if (s.activity === 'swing') { s.activity = 'wander'; s.state = 'idle'; s.z = 0; s.x = 760 + s.seat * 30; s.y = 520; s.home = { x: s.x, y: s.y }; }
  }
  c.scene.swingOccupied?.fill(false);
});

async function use(name, x, y, key, hold = 300, shot) {
  await page.evaluate(([x, y]) => { const c = window.__cofee; c.game.timeLeft = 25; c.player.thunderT = 0; c.player.useCd = 0; c.teleport(x, y); }, [x, y]);
  await sleep(120);
  const before = await page.evaluate(() => ({ b: window.__cofee.game.bonked }));
  await page.keyboard.down(key); await sleep(hold); await page.keyboard.up(key);
  let entered = null, t0 = null, t1 = null, maxZ = 0, ms = 0, paused = false;
  while (ms < 4500) {
    const r = await page.evaluate(() => { const c = window.__cofee; return { mode: c.player.mode, t: c.game.timeLeft, z: c.player.z, paused: document.querySelector('.hud-timer').classList.contains('is-paused') }; });
    if (r.mode !== 'walk') { if (!entered) { entered = r.mode; t0 = r.t; } t1 = r.t; maxZ = Math.max(maxZ, r.z); paused ||= r.paused; if (shot && ms > shot.at && !shot.done) { shot.done = true; await page.screenshot({ path: `scripts/shots/item-${name}.png` }); } }
    else if (entered) break;
    await sleep(60); ms += 60;
  }
  await sleep(1300);
  const after = await page.evaluate(() => { const c = window.__cofee; return { b: c.game.bonked, buff: +c.player.buffT.toFixed(1), reveal: +c.game.revealT.toFixed(1), t: +c.game.timeLeft.toFixed(1) }; });
  const clock = entered ? (t0 - t1).toFixed(2) : '-';
  console.log(`${entered ? '✓' : '✗'} ${name.padEnd(13)} mode=${entered ?? 'none'} clockDrift=${clock}s pausedUI=${paused} maxZ=${Math.round(maxZ)} bonks+${after.b - before.b} buff=${after.buff} reveal=${after.reveal}`);
}

await use('slide-south', 192, 434, 'w', 400, { at: 300 });
await use('slide-east', 262, 190, 'a', 300);
await use('swing', 750, 275, 'w', 250, { at: 700 });
await use('seesaw', 804, 640, 'w', 300, { at: 600 });
await use('dome', 640, 850, 'w', 300, { at: 900 });
const dig = await page.evaluate(() => window.__cofee.scene.digSpot);
await use('dig', dig.x - 40, dig.y, 'd', 350, { at: 400 });
const dig2 = await page.evaluate(() => window.__cofee.scene.digSpot);
console.log('  coin moved to', Math.round(dig2.x), Math.round(dig2.y), 'ready again in', (dig2.readyAt - (await page.evaluate(() => window.__cofee.scene.time))).toFixed(1) + 's');
await use('hoop', 270, 1165, 'w', 250, { at: 200 });
await use('fountain', 980, 1130, 'w', 350);
await use('bell', 584, 450, 'w', 400, { at: 300 });
await use('bench', 910, 430, 'w', 300, { at: 500 });
await use('bench2', 695, 1300, 'w', 300);
await use('merry', 706, 1160, 'w', 500);
console.log(errs.length ? errs : 'no errors');
await browser.close();
