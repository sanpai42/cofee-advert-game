// Headless smoke test: loads dist/index.html in Chrome at phone, landscape
// and desktop sizes, plays a little, bonks, finishes, and checks for errors
// and overflow. Screenshots land in scripts/shots/.
//
//   npm run smoke            (CHROME=/path/to/chrome to override)

import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startMockHighscores } from './mock-highscores.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = join(root, 'scripts/shots');
mkdirSync(shots, { recursive: true });
// hs= points the global board at a closed local port: these runs check the
// game with its API down, and never touch the real board.
const url = pathToFileURL(join(root, 'dist/index.html')).href + '?debug&muted&hs=' + encodeURIComponent('http://127.0.0.1:9/v1/game-highscore');
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'landscape', width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'desktop', width: 1280, height: 800, deviceScaleFactor: 1 }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The global board's API may be down (it is, by default, until the backend
// ships): the browser logs that failed request. That's the designed
// fallback, not a page error.
const boardNoise = (m) => /\/v1\/game-highscore/.test(`${m.text()} ${m.location()?.url || ''}`);
const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--autoplay-policy=no-user-gesture-required'] });
let failures = 0;

for (const vp of VIEWPORTS) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !boardNoise(m)) errors.push(m.text()); });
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
    endcardVisible: !document.getElementById('endcard').hidden,
    boardShown: !!document.querySelector('.lb-tab:not([hidden]), .ec-global:not([hidden])')
  }));

  const problems = [];
  if (errors.length) problems.push(`errors: ${errors.join(' | ')}`);
  if (layout.scrollW > layout.innerW) problems.push(`horizontal overflow ${layout.scrollW} > ${layout.innerW}`);
  if (layout.bodyScroll) problems.push('page scrolled');
  if (bonkedOne < 1) problems.push('real bonk did not land');
  if (autoBonked < 1) problems.push('auto-bonk did not fire after 1s in range');
  if (!layout.endcardVisible) problems.push('endcard not shown');
  if (layout.boardShown) problems.push('global board shown with no API');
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

// Global board, against the mock API: name on the first run, auto-post on
// the next, the slide-in board (tab and swipe), and the fall back when the
// server goes away.
{
  const mock = await startMockHighscores({ port: 0, host: '127.0.0.1', quiet: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !boardNoise(m)) errors.push(m.text()); });
  await page.setViewport(VIEWPORTS[0]);
  await page.goto(`${url.replace(/&hs=[^&]*/, '')}&hs=${encodeURIComponent(mock.url)}`, { waitUntil: 'load' });
  const problems = [];
  const check = (ok, what) => { if (!ok) problems.push(what); };
  const cdp = await page.createCDPSession();
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (x0, x1, y) => {
    await touch('touchStart', x0, y);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', x0 + ((x1 - x0) * i) / 8, y); await sleep(16); }
    await touch('touchEnd');
  };
  const visible = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);
  const finishRound = async () => {
    // A believable clock: the server rejects a 0-second win.
    await page.evaluate(() => { window.__cofee.game.elapsed = 42.317; window.__cofee.bonkAll(); });
    await page.waitForSelector('#endcard.is-on', { timeout: 8000 }).catch(() => {});
    await sleep(800);
  };

  check(await page.waitForSelector('.lb-tab:not([hidden])', { timeout: 4000 }).then(() => true, () => false), 'tab not shown on the quest card');
  // Not opened yet: the board peeks out to say it's there (click-through).
  check(await page.waitForSelector('.lb.is-peek', { timeout: 5000 }).then(() => true, () => false), 'board should peek on the quest card');
  // The tab moves with the nudge; tap it once it's back in place.
  await page.waitForFunction(() => !document.querySelector('.lb-tab').classList.contains('is-peek'), { timeout: 4000 }).catch(() => {});
  await page.tap('.lb-tab');
  await page.waitForSelector('.lb.is-open .lb-row', { timeout: 4000 }).catch(() => {});
  await sleep(400);
  await page.screenshot({ path: join(shots, 'board-1-quest.png') });
  check((await page.$$('.lb-row')).length === 10, 'first page should list 10 rows');
  // A row expands to its full name and stats, one at a time.
  await page.tap('.lb-item:nth-child(2) .lb-row');
  await sleep(150);
  const more = await page.evaluate(() => ({ open: document.querySelectorAll('.lb-item.is-open').length, stats: document.querySelector('.lb-item.is-open .lb-more')?.textContent || '' }));
  check(more.open === 1 && /Score/.test(more.stats) && /Played on/.test(more.stats), 'tapping a row should expand its stats');
  await page.tap('.lb-item:nth-child(2) .lb-row');
  await sleep(150);
  check(!(await page.$('.lb-item.is-open')), 'tapping again should collapse it');
  await page.tap('[data-next]');
  await sleep(400);
  check(/Page 2 of 3/.test(await page.$eval('[data-pageno]', (e) => e.textContent)), 'next page');
  check((await page.evaluate(() => window.__cofee.game.started)) === false, 'board use started the round');
  await page.keyboard.press('Escape');
  await sleep(400);
  check(!(await visible('.lb.is-open')), 'Escape should close the board');

  // Round 1: drag to start, win, give a name (it has w/a/s/d in it).
  await swipe(195, 260, 420);
  check(!(await visible('.lb-tab')), 'tab should hide during play');
  await finishRound();
  check(await visible('.ecg-form'), 'name box on the first endcard');
  await page.screenshot({ path: join(shots, 'board-2-name.png') });
  await page.type('#ecg-name', 'Wasd Dasher');
  check((await page.$eval('#ecg-name', (e) => e.value)) === 'Wasd Dasher', 'typing in the name box');
  await page.tap('.ecg-send');
  await page.waitForSelector('.ec-global.is-done', { timeout: 4000 }).catch(() => {});
  await page.screenshot({ path: join(shots, 'board-3-rank.png') });
  check(/#\d+/.test(await page.$eval('.ec-global', (e) => e.textContent)), 'rank after posting');

  // Swipe right on the endcard opens the board, with you on it.
  await swipe(40, 300, 500);
  await page.waitForSelector('.lb.is-open .lb-row', { timeout: 4000 }).catch(() => {});
  await sleep(400);
  await page.screenshot({ path: join(shots, 'board-4-list.png') });
  const youShown = await page.evaluate(() => !!document.querySelector('.lb-item.is-you') || !document.querySelector('[data-you]').hidden);
  check(youShown, 'your row (or the "You" bar) on the board');
  await swipe(300, 40, 500);
  await sleep(500);
  check(!(await visible('.lb.is-open')), 'swipe left should close the board');

  // Round 2: posts under the saved name, no box.
  await page.tap('[data-replay]');
  await page.waitForSelector('#endcard[hidden]');
  await finishRound();
  await page.waitForSelector('.ec-global.is-done', { timeout: 4000 }).catch(() => {});
  check(!(await visible('.ecg-form')), 'no name box on the second run');
  const posted = [...mock.store.runs.values()].filter((r) => r.name === 'Wasd Dasher' && !r.carried);
  check(posted.length === 2 && posted[0].player_id === posted[1].player_id, `two runs under one player (got ${posted.length})`);
  check(posted.every((r) => r.device === 'touch'), 'device should be touch');

  // The server goes away: the board hides, the game carries on.
  await mock.close();
  await sleep(800);
  await page.tap('.lb-tab');
  await sleep(1500);
  check(!(await visible('.lb-tab')) && !(await visible('.lb.is-open')), 'board should hide when the API is down');
  await page.tap('[data-replay]');
  await sleep(300);
  await page.evaluate(() => window.__cofee.bonkAll());
  await sleep(4000);
  check(!(await visible('.ec-global')), 'no global block when the API is down');
  await page.screenshot({ path: join(shots, 'board-5-offline.png') });
  if (errors.length) problems.push(`errors: ${errors.join(' | ')}`);
  console.log(`${problems.length ? '✗' : '✓'} global board${problems.length ? '\n   ' + problems.join('\n   ') : ''}`);
  failures += problems.length ? 1 : 0;
  await page.close();
}

// Carry-over: a personal best from an older version (localStorage only) goes
// on the board once, alongside the run that brought the player back.
{
  const mock = await startMockHighscores({ port: 0, host: '127.0.0.1', quiet: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !boardNoise(m)) errors.push(m.text()); });
  await page.setViewport(VIEWPORTS[2]);
  const problems = [];
  const check = (ok, what) => { if (!ok) problems.push(what); };
  const hs = `${url.replace(/&hs=[^&]*/, '')}&hs=${encodeURIComponent(mock.url)}`;
  const returning = (id, best) => page.evaluate((id, best) => {
    localStorage.setItem('cofee-bonk-best', JSON.stringify(best));
    localStorage.setItem('cofee-player', JSON.stringify({ id, name: '', seen: true }));
  }, id, best);
  const playLow = async (first) => {
    if (!first) { await page.click('[data-replay]'); await page.waitForSelector('#endcard[hidden]'); }
    await page.keyboard.down('ArrowRight'); await sleep(200); await page.keyboard.up('ArrowRight');
    await page.evaluate(() => { window.__cofee.game.elapsed = 61.5; window.__cofee.bonkAll(); });
    await page.waitForSelector('#endcard.is-on', { timeout: 8000 }).catch(() => {});
    await sleep(800);
  };
  const ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const mine = (id) => [...mock.store.runs.values()].filter((r) => r.player_id === id);

  await page.goto(hs, { waitUntil: 'load' });
  await returning(ID, { score: 4321, ms: 30250 });
  await page.reload({ waitUntil: 'load' });
  await sleep(600);
  await playLow(true);
  await page.waitForSelector('.ecg-form', { timeout: 4000 }).catch(() => {});
  check(/before.*4,321/.test(await page.$eval('.ec-global', (e) => e.textContent).catch(() => '')), 'name box should mention the best from before');
  await page.screenshot({ path: join(shots, 'carry-1-ask.png') });
  await page.type('#ecg-name', 'Old Timer');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.ec-global.is-done', { timeout: 4000 }).catch(() => {});
  await page.screenshot({ path: join(shots, 'carry-2-done.png') });
  const runs1 = mine(ID);
  const carried = runs1.filter((r) => r.carried);
  check(runs1.length === 2 && carried.length === 1, `this run and the old best should both post (got ${runs1.length}, ${carried.length} carried)`);
  check(carried[0]?.score === 4321 && carried[0]?.ms === 30250, 'carried best keeps its score and time');
  check(/best from before is on the board/.test(await page.$eval('.ec-global', (e) => e.textContent)), 'done state should say the old best is on');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('cofee-player')).carried === true), 'player should be marked carried');
  // On the board, the carried row says where it came from.
  await page.evaluate(() => window.__cofee.board.open());
  await page.waitForSelector('.lb-item.is-you .lb-row', { timeout: 4000 }).catch(() => {});
  await page.click('.lb-item.is-you .lb-row').catch(() => {});
  await sleep(200);
  check(/An earlier version/.test(await page.$eval('.lb-item.is-you', (e) => e.textContent).catch(() => '')), 'carried row should say "An earlier version"');
  await page.screenshot({ path: join(shots, 'carry-3-board.png') });
  await page.keyboard.press('Escape');
  await sleep(400);
  // Only once.
  await playLow(false);
  await page.waitForSelector('.ec-global.is-done', { timeout: 4000 }).catch(() => {});
  const runs2 = mine(ID);
  check(runs2.length === 3 && runs2.filter((r) => r.carried).length === 1, `second run should not carry again (got ${runs2.length})`);
  check(!(await page.$('.ec-global .ecg-carry')), 'no carry note on the second endcard');

  // A forged best (more than a run can score): the run still posts, the
  // carry-over is dropped for good.
  const ID2 = 'aaaaaaaa-bbbb-4ccc-8ddd-ffffffffffff';
  await returning(ID2, { score: 999999, ms: 1 });
  await page.evaluate(() => localStorage.setItem('cofee-player', JSON.stringify({ id: 'aaaaaaaa-bbbb-4ccc-8ddd-ffffffffffff', name: 'Forger', seen: true })));
  await page.reload({ waitUntil: 'load' });
  await sleep(600);
  await playLow(true);
  await page.waitForSelector('.ec-global.is-done', { timeout: 4000 }).catch(() => {});
  const forged = mine(ID2);
  check(forged.length === 1 && !forged[0].carried, `forged best should be refused, the run kept (got ${forged.length})`);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('cofee-player')).carried === true), 'refused carry should not be offered again');

  // A server without the carry-over route: not an outage. The run posts,
  // the board stays, and the best waits for a later run.
  const ID3 = 'aaaaaaaa-bbbb-4ccc-8ddd-000000000000';
  await page.setRequestInterception(true);
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
  page.on('request', (req) => {
    if (!req.url().endsWith('/scores/carryover')) return req.continue();
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: cors, body: '' });
    return req.respond({ status: 404, contentType: 'application/json', headers: cors, body: '{"error":"not_found"}' });
  });
  await page.evaluate(() => {
    localStorage.setItem('cofee-bonk-best', JSON.stringify({ score: 4000, ms: 40000 }));
    localStorage.setItem('cofee-player', JSON.stringify({ id: 'aaaaaaaa-bbbb-4ccc-8ddd-000000000000', name: 'Early Bird', seen: true }));
  });
  await page.reload({ waitUntil: 'load' });
  await sleep(600);
  await playLow(true);
  await page.waitForSelector('.ec-global.is-done', { timeout: 4000 }).catch(() => {});
  check(mine(ID3).length === 1, 'run should post when carry-over is missing');
  check(await page.evaluate(() => !document.querySelector('.lb-tab').hidden), 'board should stay when carry-over is missing');
  check(await page.evaluate(() => !JSON.parse(localStorage.getItem('cofee-player')).carried), 'best should wait for a server that takes it');
  if (errors.length) problems.push(`errors: ${errors.join(' | ')}`);
  console.log(`${problems.length ? '✗' : '✓'} carry-over${problems.length ? '\n   ' + problems.join('\n   ') : ''}`);
  failures += problems.length ? 1 : 0;
  await mock.close();
  await page.close();
}

// Easy mode: no clock, no time-out, and the run counts nowhere: not the
// personal best, not the global board.
{
  const mock = await startMockHighscores({ port: 0, host: '127.0.0.1', quiet: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !boardNoise(m)) errors.push(m.text()); });
  await page.setViewport(VIEWPORTS[0]);
  await page.goto(`${url.replace(/&hs=[^&]*/, '')}&hs=${encodeURIComponent(mock.url)}`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.setItem('cofee-player', JSON.stringify({ id: '11111111-2222-4333-8444-555555555555', name: 'Easy Tester' })));
  await sleep(500);
  const problems = [];
  const check = (ok, what) => { if (!ok) problems.push(what); };
  const bestBefore = await page.evaluate(() => localStorage.getItem('cofee-bonk-best'));
  await page.tap('#easymode');
  await sleep(300);
  await page.screenshot({ path: join(shots, 'easy-1-play.png') });
  check(await page.evaluate(() => window.__cofee.game.easy === true), 'easy flag not set');
  check((await page.$eval('#timer', (e) => e.textContent)) === '∞', 'timer should show ∞');
  // Walk off so the clock would start, then wait past where it would run out.
  await page.evaluate(() => { const c = window.__cofee; c.teleport(c.player.x + 300, c.player.y + 200); c.game.timeLeft = 0.5; });
  await sleep(1500);
  const st = await page.evaluate(() => ({ phase: window.__cofee.game.phase, t: window.__cofee.game.timeLeft }));
  check(st.phase === 'play' && st.t === 0.5, `clock ran in easy mode (${JSON.stringify(st)})`);
  await page.evaluate(() => { window.__cofee.game.elapsed = 12.5; window.__cofee.bonkAll(); });
  await page.waitForSelector('#endcard.is-on', { timeout: 8000 }).catch(() => {});
  await sleep(1200);
  await page.screenshot({ path: join(shots, 'easy-2-endcard.png') });
  const end = await page.evaluate(() => ({
    tag: document.querySelector('.ec-new')?.textContent || '',
    global: !document.querySelector('.ec-global').hidden,
    mode: document.querySelector('[data-mode]').textContent,
    best: localStorage.getItem('cofee-bonk-best')
  }));
  check(/EASY MODE/.test(end.tag), 'endcard should say EASY MODE');
  check(!end.global, 'no global block in easy mode');
  check(end.best === bestBefore, 'easy run changed the personal best');
  check(![...mock.store.runs.values()].some((r) => r.name === 'Easy Tester'), 'easy run was posted to the board');
  // Replays stay easy; the switch goes back to the timed game.
  await page.tap('[data-replay]');
  await sleep(300);
  check(await page.evaluate(() => window.__cofee.game.easy === true), 'replay should stay in easy mode');
  await page.evaluate(() => { window.__cofee.game.elapsed = 40; window.__cofee.bonkAll(); });
  await page.waitForSelector('#endcard.is-on', { timeout: 8000 }).catch(() => {});
  await sleep(1200);
  check(end.mode === 'Play the timed game', 'mode switch label');
  await page.tap('[data-mode]');
  await sleep(300);
  check(await page.evaluate(() => window.__cofee.game.easy === false), 'switch back to the timed game');
  check(!/∞/.test(await page.$eval('#timer', (e) => e.textContent)), 'timer back in the timed game');
  if (errors.length) problems.push(`errors: ${errors.join(' | ')}`);
  console.log(`${problems.length ? '✗' : '✓'} easy mode${problems.length ? '\n   ' + problems.join('\n   ') : ''}`);
  failures += problems.length ? 1 : 0;
  await mock.close();
  await page.close();
}

await browser.close();
console.log(`screenshots: ${shots}`);
process.exit(failures ? 1 : 0);
