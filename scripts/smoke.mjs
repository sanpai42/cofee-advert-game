// Headless smoke test: loads dist/index.html in Chrome at phone, landscape
// and desktop sizes, plays a little, bonks, finishes, and checks for errors
// and overflow. Screenshots land in scripts/shots/.
//
//   npm run smoke            (CHROME=/path/to/chrome to override)

import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = join(root, 'scripts/shots');
mkdirSync(shots, { recursive: true });
const url = pathToFileURL(join(root, 'dist/index.html')).href + '?debug&muted';
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'landscape', width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'desktop', width: 1280, height: 800, deviceScaleFactor: 1 }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--autoplay-policy=no-user-gesture-required'] });
let failures = 0;

for (const vp of VIEWPORTS) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const events = [];
  await page.exposeFunction('__track', (e) => events.push(e.event));
  await page.evaluateOnNewDocument(() => { window.cofeeAdTrack = (e) => window.__track(e); });
  await page.setViewport(vp);
  await page.goto(url, { waitUntil: 'load' });
  await sleep(500);
  await page.screenshot({ path: join(shots, `${vp.name}-1-start.png`) });

  // Drag to move (touch on mobile, mouse on desktop)
  const cx = vp.width / 2, cy = vp.height / 2;
  if (vp.hasTouch) {
    const cdp = await page.createCDPSession();
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', cx, cy);
    for (let i = 1; i <= 10; i++) { await touch('touchMove', cx + i * 4, cy + i * 5); await sleep(16); }
    await sleep(700);
    await touch('touchEnd');
  } else {
    await page.keyboard.down('d');
    await sleep(600);
    await page.keyboard.up('d');
  }
  await sleep(200);
  await page.screenshot({ path: join(shots, `${vp.name}-2-moved.png`) });

  // Walk up to the nearest student and bonk for real, catching the impact frame.
  await page.evaluate(() => {
    const c = window.__cofee;
    const s = c.students.filter((x) => x.state !== 'bonked' && x.z === 0).sort((a, b) => Math.hypot(a.x - c.player.x, a.y - c.player.y) - Math.hypot(b.x - c.player.x, b.y - c.player.y))[0];
    s.state = 'winded'; s.t = -5; // hold still for the test
    c.teleport(s.x - 40, s.y);
  });
  await sleep(150);
  await page.keyboard.press('Space');
  await sleep(160);
  await page.screenshot({ path: join(shots, `${vp.name}-3-impact.png`) });
  await sleep(140);
  await page.screenshot({ path: join(shots, `${vp.name}-4-bonk.png`) });
  const bonkedOne = await page.evaluate(() => window.__cofee.game.bonked);

  // Auto-bonk: stand next to a (pinned) student with no input for 1.5s.
  await page.evaluate(() => {
    const c = window.__cofee;
    const s = c.students.find((x) => x.state !== 'bonked' && x.z === 0);
    s.state = 'winded'; s.t = -10;
    const x = s.x, y = s.y;
    c.teleport(x - 40, y);
    (function pin() { if (s.state !== 'bonked') { s.x = x; s.y = y; s.vx = s.vy = 0; requestAnimationFrame(pin); } })();
  });
  await sleep(1500);
  const autoBonked = (await page.evaluate(() => window.__cofee.game.bonked)) - bonkedOne;

  await page.evaluate(() => window.__cofee.bonkAll());
  await sleep(4000); // headless software rendering runs slow at DPR 2
  await page.screenshot({ path: join(shots, `${vp.name}-5-endcard.png`) });

  const layout = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    bodyScroll: document.scrollingElement.scrollTop,
    endcardVisible: !document.getElementById('endcard').hidden
  }));

  const problems = [];
  if (errors.length) problems.push(`errors: ${errors.join(' | ')}`);
  if (layout.scrollW > layout.innerW) problems.push(`horizontal overflow ${layout.scrollW} > ${layout.innerW}`);
  if (layout.bodyScroll) problems.push('page scrolled');
  if (bonkedOne < 1) problems.push('real bonk did not land');
  if (autoBonked < 1) problems.push('auto-bonk did not fire after 1s in range');
  if (!layout.endcardVisible) problems.push('endcard not shown');
  for (const e of ['start', 'first_interaction', 'student_bonked', 'complete', 'endcard_shown']) {
    if (!events.includes(e)) problems.push(`missing event ${e}`);
  }
  console.log(`${problems.length ? '✗' : '✓'} ${vp.name} ${vp.width}x${vp.height}${problems.length ? '\n   ' + problems.join('\n   ') : ''}`);
  failures += problems.length ? 1 : 0;
  await page.close();
}

// Give up: one tap goes straight to the endcard.
{
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport(VIEWPORTS[0]);
  await page.goto(url, { waitUntil: 'load' });
  await sleep(400);
  await page.screenshot({ path: join(shots, 'giveup-1-button.png') });
  await page.tap('#giveup');
  await sleep(1900);
  await page.screenshot({ path: join(shots, 'giveup-2-endcard.png') });
  const r = await page.evaluate(() => ({
    shown: !document.getElementById('endcard').hidden,
    text: document.querySelector('[data-result]').textContent
  }));
  const ok = r.shown && /gave up/.test(r.text) && !errors.length;
  console.log(`${ok ? '✓' : '✗'} give up${ok ? '' : `\n   ${JSON.stringify({ ...r, errors })}`}`);
  failures += ok ? 0 : 1;
  await page.close();
}

await browser.close();
console.log(`screenshots: ${shots}`);
process.exit(failures ? 1 : 0);
