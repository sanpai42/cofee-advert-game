// Balance check: a bot chases the nearest student with tap-to-chase and
// reports, per round, the bonks, the clock at each bonk and the score.
// It never uses equipment, the fountain, the dome or the storm hammer, and
// never sneaks on purpose (any ambushes are luck).
//   default  it knows where everyone is (ignores the fog), so it measures
//            whether the chase itself is winnable
//   FOG=1    it only chases students Latte can see, else heads for where it
//            last saw one, else sweeps the playground, like a human would
//   node scripts/playtest.mjs          (ROUNDS=8 FOG=1 node scripts/playtest.mjs)
import puppeteer from 'puppeteer-core';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
const url = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '../dist/index.html')).href + '?debug&muted';
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new' });
const ROUNDS = +process.env.ROUNDS || 3;
const FOG = !!process.env.FOG;
const results = [];
for (let run = 0; run < ROUNDS; run++) {
  const page = await browser.newPage();
  let errs = 0;
  page.on('pageerror', (e) => { if (errs++ < 3) console.log('ERR', e.message); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.goto(url);
  await new Promise(r => setTimeout(r, 300));
  const result = await page.evaluate((FOG) => new Promise((resolve) => {
    const c = window.__cofee;
    const log = [];
    let startles = 0;
    let sweep = 0;
    const SWEEP = [[300, 300], [850, 350], [850, 800], [300, 800], [300, 1200], [850, 1200]];
    const states = {};
    let minLeft = Infinity;
    const iv = setInterval(() => {
      const g = c.game;
      if (g.phase === 'play') minLeft = Math.min(minLeft, g.timeLeft);
      for (const s of c.students) {
        states[s.state] = (states[s.state] || 0) + 1;
        if (s.state === 'alert' && s.startled && !s.__counted) { s.__counted = true; startles++; }
        if (s.state !== 'alert') s.__counted = false;
      }
      if (g.phase !== 'play') { clearInterval(iv); resolve({ startles, bonked: g.bonked, score: c.score.total, parts: c.score.parts, elapsed: g.elapsed.toFixed(1), minLeft: +minLeft.toFixed(1), log, states, player: [Math.round(c.player.x), Math.round(c.player.y)], left: c.students.filter(s => s.state !== 'bonked').map(s => `${s.kind}/${s.activity}/${s.state}@${Math.round(s.x)},${Math.round(s.y)},z${Math.round(s.z)}`) }); return; }
      const near = (a, b) => Math.hypot(a.x - c.player.x, a.y - c.player.y) - Math.hypot(b.x - c.player.x, b.y - c.player.y);
      const rem = c.students.filter(s => s.state !== 'bonked');
      if (!FOG) {
        rem.sort(near);
        if (rem[0] && !g.moveTarget) g.moveTarget = { student: rem[0] };
      } else {
        const seen = rem.filter((s) => s.vis > 0.5).sort(near);
        if (seen[0] && !g.moveTarget?.student) g.moveTarget = { student: seen[0] };
        else if (!g.moveTarget) {
          const clue = rem.filter((s) => s.lastSeen && c.scene.time - s.lastSeen.t < 6).map((s) => s.lastSeen).sort(near)[0];
          if (clue && Math.hypot(clue.x - c.player.x, clue.y - c.player.y) > 40) g.moveTarget = { x: clue.x, y: clue.y };
          else { const [x, y] = SWEEP[sweep++ % SWEEP.length]; g.moveTarget = { x, y }; }
        }
      }
      if (g.bonked > log.length) log.push(`${g.elapsed.toFixed(0)}s/${g.timeLeft.toFixed(0)}`);
    }, 50);
  }), FOG);
  results.push(result);
  console.log(JSON.stringify(result));
  await page.close();
}
const wins = results.filter((r) => r.bonked === 10);
console.log(`\nwins ${wins.length}/${results.length}` +
  (wins.length ? `, closest calls on wins: ${wins.map((r) => r.minLeft + 's').join(' ')}` : '') +
  `, bonks per round: ${results.map((r) => r.bonked).join(' ')}`);
await browser.close();
