// CoFee playable ad: bootstrap, game loop, and the bonk that ties it together.

import { C, LOGO_MARK_SVG } from './brand.js';
import { CONFIG } from './config.js';
import { Camera } from './camera.js';
import { lineOfSight } from './collision.js';
import { Fog } from './fog.js';
import { FX, hitWord, ZAP } from './fx.js';
import { Score, formatScore, formatTime } from './score.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Player } from './player.js';
import { Endcard } from './endcard.js';
import { Board, onSwipe } from './leaderboard.js';
import { paintGround, buildProps } from './render.js';
import { paintStreet, drawStreet } from './street.js';
import { createStudents, updateStudents, drawStudent, remaining, bonkable, bonk, sortKey, stun } from './students.js';
import { Interactions } from './interact.js';
import { SIGHT_BLOCKERS, SOLIDS, PLAYER_START, SWINGS, SEESAW, SLIDE, MERRY, COURT, bushAt } from './world.js';
import { startTutorials } from './tutorial.js';
import { findPath } from './pathfind.js';
import * as ad from './ad.js';
import { Quality, weakDevice } from './quality.js';

const $ = (sel) => document.querySelector(sel);
const P = CONFIG.player;
const TAU = Math.PI * 2;
const { w: WORLD_W, h: WORLD_H } = CONFIG.world;

// ------------------------------------------------------------------ setup

const canvas = $('#game');
// Opaque: the compositor never has to blend the game with the page.
const ctx = canvas.getContext('2d', { alpha: false });
const scratch = document.createElement('canvas');
const camera = new Camera();
const fog = new Fog();
const fx = new FX();
const audio = new Audio();
const ground = paintGround(weakDevice ? 3.5e6 : 6e6);
const street = paintStreet(ground.scale);
const player = new Player(PLAYER_START.x, PLAYER_START.y);

const scene = {
  time: 0,
  player,
  swingPhase: SWINGS.seats.map((_, i) => i * 1.7),
  swingAmp: SWINGS.seats.map(() => 0),
  swingOccupied: SWINGS.seats.map(() => false),
  seesawTilt: 0.4,
  merryAngle: 0,
  seesawRiders: 0
};
// Sprite sharpness: about the most screen pixels per world unit we'll show.
const props = buildProps(scene, weakDevice ? 2 : Math.max(1.5, Math.min(2, window.devicePixelRatio || 1) * 1.4));

const hud = {
  root: $('#hud'),
  count: $('#count'),
  pips: $('#pips'),
  timer: $('#timer'),
  mute: $('#mute'),
  bonk: $('#bonk'),
  giveup: $('#giveup'),
  timeBonus: $('#timebonus'),
  score: $('#score'),
  scoreDelta: $('#scoredelta'),
  hint: $('#hint'),
  questBest: $('#questbest'),
  easy: $('#easymode'),
  toast: $('#toast')
};

const endcard = new Endcard($('#endcard'), {
  onCta: () => { audio.tap(); ad.openCta('store'); },
  onDemo: () => { audio.tap(); ad.openCta('demo'); },
  onReplay: () => { audio.tap(); restart(); },
  onMode: () => { audio.tap(); easy = !easy; ad.track('easy_mode', { on: easy }); restart(); },
  onTab: (id) => { audio.tap(); ad.track('endcard_tab', { tab: id }); }
});

// The global high-score board: invisible unless its API answers.
const board = new Board($('#app'), { onSound: () => audio.tap() });
onSwipe($('#endcard'), 1, () => board.open());

let students = [];
let game = null;
// Easy mode: no clock, just bonking for fun. It isn't ranked: no personal
// best, no global board. Picked on the quest card; kept for replays.
let easy = false;
const score = new Score();
// Returning players see the record to beat on the quest card.
if (score.best > 0) {
  hud.questBest.innerHTML = `<span>High score</span>${formatScore(score.best)}${score.bestMs != null ? `<i>${formatTime(score.bestMs)}</i>` : ''}`;
  hud.questBest.hidden = false;
}
let dpr = 1;
let cssW = 1;
let cssH = 1;
let paused = false;
const quality = new Quality(() => resize());

function newGame() {
  return {
    phase: 'play', // play → ending → end
    easy,
    timeLeft: CONFIG.startTime,
    elapsed: 0,
    bonked: 0,
    combo: 0,
    comboT: 0,
    hitstop: 0,
    slowmo: 1,
    endT: 0,
    won: false,
    moveTarget: null, // { x, y } or { student }
    lastTick: Math.ceil(CONFIG.startTime),
    // 1 = full fog; eases toward 0 while Latte is up on the slide.
    fogK: 1,
    usedSlide: false,
    usedMerry: false,
    revealT: 0,
    scoutK: 0,
    started: false,
    // The clock waits until Latte walks a few metres from spawn (or bonks).
    clockOn: false,
    assistSwing: false,
    stormK: 0, // storm hammer atmosphere, 0..1
    sheetT: 1.2,
    toastedThree: false,
    nearest: null,
    nearestDist: Infinity,
    // Auto-bonk: who's been in range, and for how long without a break.
    autoTarget: null,
    autoT: 0
  };
}

function restart() {
  game = newGame();
  score.reset();
  showScore(0);
  students = createStudents();
  for (const s of students) {
    if (s.activity === 'swing') scene.swingOccupied[s.seat] = true;
    if (s.activity === 'seesaw') scene.seesawRiders++;
  }
  scene.swingAmp = scene.swingOccupied.map((o) => (o ? 1 : 0));
  scene.seesawRiders = students.filter((s) => s.activity === 'seesaw').length;
  player.reset(PLAYER_START.x, PLAYER_START.y);
  scene.seesawForce = undefined;
  interactions.reset();
  camera.snap(player.x, player.y);
  fx.clear();
  balls.length = 0;
  endcard.hide();
  endcardCovers = false;
  input.usedKeys = false;
  document.body.classList.toggle('is-easy', easy);
  board.setContext(input.firstDone ? 'play' : 'quest');
  hud.root.classList.remove('is-hidden');
  hud.bonk.classList.remove('is-hidden');
  hud.giveup.classList.remove('is-hidden');
  measureHud();
  buildPips();
  updateHud();
  input.enabled = true;
  if (audio.ctx) audio.startMusic();
  if (input.firstDone) ad.track('retry');
}

// ------------------------------------------------------------------ input

const input = new Input(canvas, $('#joy'), $('#knob'), hud.bonk);

// Mobile browsers only let audio start from a gesture they count as
// "activation": the finger lifting (pointerup / touchend), a click or a
// key, never the touch going down. The game reacts on pointerdown (and
// cancels the click that would follow), so every such gesture retries.
// They stay on for the whole session: iOS can suspend audio again later (a
// call, a trip to another app), and resuming only works inside a gesture.
// unlock() does nothing while audio is running.
for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) {
  window.addEventListener(ev, () => { if (!paused) audio.unlock(); }, true);
}

startTutorials(hud.hint);

input.on('first', () => {
  audio.unlock();
  audio.startMusic();
  hud.hint.classList.add('is-gone');
  board.setContext('play');
  // The quest card flies off; a comic shout kicks off the chase.
  setTimeout(() => fx.word("LET'S GO!", player.x, player.y - 70, { color: C.yellow6, size: 1.2 }), 250);
  ad.track('first_interaction');
});

input.on('bonk', () => tryBonk());

// The quest card's Easy mode button (or E): start the round with no clock.
function startEasy() {
  if (input.firstDone) return;
  easy = true;
  game.easy = true;
  document.body.classList.add('is-easy');
  updateTimer();
  ad.track('easy_mode', { on: true });
  input.first();
}
hud.easy.addEventListener('click', (e) => { e.stopPropagation(); startEasy(); });
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'e' && !input.firstDone && !e.target.closest?.('input, textarea')) startEasy();
});

input.on('tap', (sx, sy) => {
  if (game.phase !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const w = camera.screenToWorld(sx - rect.left, sy - rect.top);
  // Tapped a student you can see? Chase them and bonk on arrival.
  let hit = null, best = 34;
  for (const s of students) {
    if (s.state === 'bonked' || s.vis < 0.5) continue;
    const d = Math.hypot(s.x - w.x, s.y - s.z - 20 - w.y);
    if (d < best) { best = d; hit = s; }
  }
  if (hit) {
    if (bonkable(hit) && Math.hypot(hit.x - player.x, hit.y - player.y) < bonkRange()) tryBonk(hit);
    else game.moveTarget = { student: hit };
  } else {
    game.moveTarget = { x: w.x, y: w.y };
  }
});

hud.giveup.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  finish(false, 'gaveup');
});

hud.mute.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  setMuted(!audio.muted);
  ad.track('mute_toggle', { muted: audio.muted });
});

function setMuted(m) {
  audio.setMuted(m);
  hud.mute.setAttribute('aria-pressed', String(m));
  hud.mute.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
}

// ------------------------------------------------------------------ bonking

function nearestBonkable(range, ox = player.x, oy = player.y) {
  let best = null, bd = range;
  for (const s of students) {
    if (!bonkable(s)) continue;
    const d = Math.hypot(s.x - ox, s.y - oy);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// The storm hammer reaches a little further and bonks almost instantly.
function bonkRange() { return P.bonkRange * (player.thunder ? CONFIG.thunder.rangeMul : 1); }
function autoBonkDelay(target) {
  const d = player.thunder ? CONFIG.thunder.autoBonkDelay : P.autoBonkDelay;
  // Frozen in fright after an ambush: they go down fast.
  // Winding up a warp: a split second to catch her before she's gone.
  const quick = target && ((target.state === 'alert' && target.startled) || target.state === 'warp');
  return quick ? Math.min(d, P.startledBonkDelay) : d;
}

// Dug up in the sandbox: a few seconds of storm hammer.
function powerUpThunder() {
  player.thunderT = CONFIG.thunder.duration;
  // A dramatic freeze as three bolts hit around Latte.
  game.hitstop = 0.28;
  fx.lightning(player.x, player.y, { life: 0.6, height: 560, forks: 3 });
  fx.screenFlash(ZAP, 0.55, 0.6, true);
  fx.impactFrames(player.x, player.y - 30, 0.22, 'thunder');
  impactVictim = null;
  fx.word('MJÖLNIR!', player.x, player.y - 90, { big: true, color: ZAP, size: 1.15, life: 1.6 });
  camera.addShake(18);
  audio.thunder();
  audio.angels();
  try { navigator.vibrate?.([60, 40, 120]); } catch { /* not allowed in iframes */ }
  ad.track('power_up', { kind: 'thunder' });
}

function tryBonk(target) {
  if (game.phase !== 'play') return;
  const t = target || nearestBonkable(bonkRange() * 1.1);
  if (player.bonk(t)) audio.swing();
}

const playerHooks = {
  onStep: (sand) => {
    audio.step(sand);
    if (sand) fx.dust(player.x, player.y, 2);
  },
  onSteam: (x, y) => fx.steam(x, y),
  onClimb: () => {
    game.usedSlide = true;
    game.moveTarget = null;
    audio.climb();
  },
  onSlide: (x, y) => {
    audio.slide();
    fx.word('WHEEE!', x + 30, y - 40, { color: C.yellow6, size: 1, life: 0.9 });
  },
  // Landing off the slide: a slam that bonks anyone waiting at the bottom.
  onLand: (x, y) => landingSlam(x, y, 'slide'),
  onRide: () => {
    game.usedMerry = true;
    game.moveTarget = null;
    audio.tap();
    fx.word('HOP!', player.x, player.y - 56, { color: '#ffffff', size: 0.8 });
  },
  onFling: (x, y) => {
    audio.juke();
    fx.dust(x, y, 6);
    fx.word('YEET!', x, y - 56, { color: C.yellow6, size: 1 });
  },
  onSlam: (target, head) => {
    // Forgiving: the locked target if still close, else anyone under the mallet.
    let victim = null;
    if (target && bonkable(target) && Math.hypot(target.x - player.x, target.y - player.y) < bonkRange() * 1.45) victim = target;
    if (!victim) {
      for (const s of students) {
        if (bonkable(s) && Math.hypot(s.x - head.x, s.y - head.y) < (player.thunder ? 34 * CONFIG.thunder.rangeMul : 34)) { victim = s; break; }
      }
    }
    const assist = game.assistSwing;
    game.assistSwing = false;
    if (victim) landBonk(victim, { assist });
    else {
      fx.dust(head.x, head.y, 6);
      fx.word('SWISH', head.x, head.y - 30, { color: '#ffffff', size: 0.9 });
      audio.miss();
      camera.addShake(2);
    }
  }
};

// assist: the tool that landed it ('hoop', 'slide', 'seesaw', 'swing'), or false.
// Assisted bonks pay a flat CONFIG.assistBonus in time and score extra.
function landBonk(s, { assist = false } = {}) {
  // Knocked off the swing or see-saw: free the seat, land on the ground.
  if (s.state === 'idle' && s.activity === 'swing') { scene.swingOccupied[s.seat] = false; s.y += 12; s.z = 0; }
  if (s.state === 'idle' && s.activity === 'seesaw') s.y = Math.max(s.y, SEESAW.y + 22);
  bonk(s);
  game.bonked++;
  game.clockOn = true;
  game.combo = game.comboT > 0 ? game.combo + 1 : 1;
  game.comboT = CONFIG.comboWindow;
  const combo = game.combo;

  // Freeze, flash, shake: the hit should feel like it stopped time.
  const thunder = player.thunder;
  game.hitstop = CONFIG.hitstop + Math.min(combo, 4) * 0.015 + (thunder ? 0.03 : 0);
  fx.impactFrames(s.x, s.y - 18, 0.1 + Math.min(combo, 4) * 0.01 + (thunder ? 0.04 : 0), thunder ? 'thunder' : 'ink');
  impactVictim = s;
  camera.addShake(7 + combo * 1.5 + (thunder ? 6 : 0));
  fx.bonkBurst(s.x, s.y - 12, combo);
  if (thunder) {
    // A bolt from the blue (well, green) onto the victim.
    fx.lightning(s.x, s.y, { life: 0.4, height: 500, forks: 2 + Math.min(combo, 3) });
    fx.screenFlash(ZAP, 0.4, 0.5, true);
  }
  fx.word(hitWord(combo, thunder), s.x, s.y - 62, { big: true, color: thunder ? ZAP : C.yellow6, size: 1 + Math.min(combo - 1, 3) * 0.12 + (thunder ? 0.1 : 0) });
  if (combo > 1) fx.word(`x${combo} COMBO`, s.x + 30, s.y - 30, { color: C.yellow6, size: 0.9, life: 1 });
  audio.bonk(combo);
  if (thunder) audio.thunder();
  try { navigator.vibrate?.(combo > 1 ? [20, 30, 40] : 35); } catch { /* not allowed in iframes */ }
  if (game.moveTarget?.student === s) game.moveTarget = null;

  const points = score.bonk({ combo, assist });
  showScore(points);

  const left = CONFIG.studentCount - game.bonked;
  const bonus = left > 0 && !game.easy ? (assist ? CONFIG.assistBonus : timeBonus(s)) : 0;
  if (bonus) {
    // Equipment bonks pay in full, even past the usual cap.
    const cap = assist ? CONFIG.timeCap + CONFIG.assistBonus : CONFIG.timeCap;
    game.timeLeft = Math.max(game.timeLeft, Math.min(cap, game.timeLeft + bonus));
    showTimeBonus(bonus);
    if (assist) fx.word(`ASSIST +${bonus}s`, s.x + 34, s.y - 96, { color: '#ffffff', size: 0.8, life: 1.1 });
  }

  ad.track('student_bonked', { n: game.bonked, combo, bonus, assist, points, score: score.total, t: Math.round(game.elapsed * 10) / 10 });
  updateHud(true);

  if (left === 0) finish(true);
  else if (left === 3 && !game.toastedThree) { game.toastedThree = true; toast('3 LEFT!'); }
  else if (left === 1) toast('LAST ONE!');
}

let impactVictim = null;

// Coming down off the slide, the see-saw or the swing: a slam that bonks anyone close.
function landingSlam(x, y, tool) {
  fx.dust(x, y, 10);
  camera.addShake(6);
  fx.word('KA-THUD!', x, y - 40, { color: '#ffffff', size: 0.8 });
  const s = nearestBonkable(bonkRange() * 1.4, x, y);
  if (s && game.phase === 'play') {
    player.cooldown = 0;
    game.assistSwing = tool || 'tool'; // the swing this triggers counts as an assist
    tryBonk(s);
    if (!player.swing) game.assistSwing = false; // no swing started after all
  }
}

const balls = [];

function shoot(x, y, hx, hy) {
  balls.push({ phase: 'hoop', t: 0, sx: x, sy: y, tx: hx, ty: hy, x, y, gx: x, gy: y + 58 });
  audio.swing();
}

function updateBalls(dt) {
  for (const b of balls) {
    b.t += dt;
    if (b.phase === 'hoop') {
      const k = Math.min(1, b.t / 0.45);
      b.x = b.sx + (b.tx - b.sx) * k;
      b.y = b.sy + (b.ty - b.sy) * k - Math.sin(k * Math.PI) * 70;
      b.gx = b.x; b.gy = b.sy + 58 + (b.ty + 62 - b.sy - 58) * k;
      if (k < 1) continue;
      fx.word('SWISH!', b.tx + 20, b.ty - 20, { color: '#ffffff', size: 0.9 });
      audio.tap();
      b.target = nearestBonkable(440, b.tx, b.ty + 62);
      Object.assign(b, { phase: b.target ? 'home' : 'drop', t: 0, sx: b.x, sy: b.y });
    } else if (b.phase === 'home') {
      const s = b.target;
      const k = Math.min(1, b.t / 0.55);
      b.x = b.sx + (s.x - b.sx) * k;
      b.y = b.sy + (s.y - s.z - 26 - b.sy) * k - Math.sin(k * Math.PI) * 60;
      b.gx = b.x; b.gy = b.sy + 62 + (s.y - b.sy - 62) * k;
      if (k < 1) continue;
      if (bonkable(s) && game.phase === 'play') {
        fx.word('BOINK!', s.x - 24, s.y - 80, { color: '#ff8a3d', size: 0.9 });
        landBonk(s, { assist: 'hoop' });
      }
      b.done = true;
    } else {
      const k = Math.min(1, b.t / 0.35);
      b.y = b.sy + 62 * k * k;
      if (k >= 1) b.done = true;
    }
  }
  for (let i = balls.length - 1; i >= 0; i--) if (balls[i].done) balls.splice(i, 1);
}

// Everything interact.js needs from the game.
const interactions = new Interactions({
  scene,
  fx,
  audio,
  camera,
  students: () => students,
  nearestBonkable,
  slam: (x, y, tool) => landingSlam(x, y, tool),
  shoot,
  addTime(sec, cap = CONFIG.timeCap) {
    const before = game.timeLeft;
    game.timeLeft = Math.max(before, Math.min(cap, before + sec));
    const added = Math.round(game.timeLeft - before);
    if (added > 0) showTimeBonus(added);
  },
  freeze(x, y, r, dur) {
    for (const s of students) if (Math.hypot(s.x - x, s.y - y) < r) stun(s, scene, dur);
    audio.alert();
  },
  reveal(sec, opts) { reveal(sec, opts); },
  thunder() { powerUpThunder(); },
  onUse(id) {
    ad.track('interact', { item: id });
  }
});

// Seconds a bonk buys: about what it takes to run to the nearest student
// still dodging, plus a little to corner them.
function timeBonus(from) {
  let d = Infinity;
  for (const o of students) {
    if (o.state === 'bonked') continue;
    d = Math.min(d, Math.hypot(o.x - from.x, o.y - from.y));
  }
  const run = d / P.speed;
  return Math.max(CONFIG.bonusMin, Math.min(CONFIG.bonusMax, Math.round(CONFIG.bonusBase + run * CONFIG.bonusPerRunSec)));
}

// The score bubble under the HUD: total, plus a "+points" that pops.
function showScore(points, label = '') {
  hud.score.textContent = formatScore(score.total);
  if (!points) { hud.scoreDelta.classList.remove('is-on'); return; }
  hud.scoreDelta.textContent = `${label ? label + ' ' : ''}+${formatScore(points)}`;
  hud.scoreDelta.classList.remove('is-on');
  void hud.scoreDelta.offsetWidth;
  hud.scoreDelta.classList.add('is-on');
  const bubble = hud.score.parentElement;
  bubble.classList.remove('pop');
  void bubble.offsetWidth;
  bubble.classList.add('pop');
}

function showTimeBonus(sec) {
  if (game.easy) return;
  const el = hud.timeBonus;
  el.textContent = `+${sec}s`;
  el.classList.remove('is-on');
  void el.offsetWidth;
  el.classList.add('is-on');
  hud.timer.parentElement.classList.remove('is-bonus');
  void hud.timer.offsetWidth;
  hud.timer.parentElement.classList.add('is-bonus');
}

// ------------------------------------------------------------------ scouting

// The one reveal effect, shared by everything that shows where the students
// are (the CoFee app on a bench, the dome lookout, ...): for `sec` seconds
// the camera zooms out, every student gets an edge arrow, and their
// last-seen marks track them live through the fog.
function reveal(sec, { quiet = false } = {}) {
  game.revealT = Math.max(game.revealT, sec);
  if (quiet) return;
  const left = remaining(students).length;
  fx.word(`CoFee: ${left} DUE!`, player.x, player.y - 70, { big: true, size: 0.75, life: 1.2 });
  audio.kaching(1, 0);
}

function isScouting() {
  return game.phase === 'play' && (player.elevated || game.revealT > 0);
}

// ------------------------------------------------------------------ flow

// reason: 'complete', 'timeout' or 'gaveup'.
function finish(won, reason = won ? 'complete' : 'timeout') {
  if (game.phase !== 'play') return;
  game.phase = 'ending';
  game.won = won;
  game.reason = reason;
  game.endT = 0;
  game.moveTarget = null;
  input.enabled = false;
  input.release();
  hud.bonk.classList.add('is-hidden');
  hud.giveup.classList.add('is-hidden');
  const speed = score.finish({ won, elapsed: game.elapsed, ranked: !game.easy });
  if (speed) setTimeout(() => showScore(speed, 'SPEED'), 700);
  if (won) {
    game.slowmo = 0.3;
    ad.track('complete', { seconds: Math.round(game.elapsed), ms: score.ms, score: score.total });
    setTimeout(() => toast('ALL BONKED!', 'big'), 250);
  } else if (reason === 'gaveup') {
    audio.giveUp();
    ad.track('give_up', { bonked: game.bonked, t: Math.round(game.elapsed), score: score.total });
    toast('FAIR ENOUGH!', 'big');
  } else {
    audio.timeUp();
    ad.track('timeout', { bonked: game.bonked, score: score.total });
    toast("TIME'S UP!", 'big');
  }
}

function showEndcard() {
  game.phase = 'end';
  audio.stopMusic();
  audio.jingle();
  hud.root.classList.add('is-hidden');
  endcard.show({
    won: game.won,
    gaveUp: game.reason === 'gaveup',
    bonked: game.bonked,
    total: CONFIG.studentCount,
    ms: score.ms,
    score: score.total,
    best: score.best,
    bestMs: score.bestMs,
    prevBest: score.prevBest,
    newBest: score.isNewBest,
    easy: game.easy
  });
  ad.track('endcard_shown', { won: game.won, reason: game.reason, score: score.total, easy: game.easy });
  board.setContext('end');
  board.endOfRun(endcard.globalEl, {
    ranked: !game.easy, // easy mode never goes on the board
    localBest: score.prevBest, // the personal best from before this run
    score: score.total,
    ms: score.ms,
    won: game.won,
    bonked: game.bonked,
    parts: { ...score.parts },
    // Mobile (touch) or PC (keyboard): a PC player using the mouse counts as PC.
    device: input.usedKeys || !coarsePointer() ? 'keyboard' : 'touch'
  });
}

function coarsePointer() {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch { return 'ontouchstart' in window; }
}

let toastTimer = null;
function toast(text, kind = '') {
  hud.toast.textContent = text;
  hud.toast.className = `toast is-on ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { hud.toast.className = 'toast'; }, 1300);
}

// ------------------------------------------------------------------ HUD

function buildPips() {
  hud.pips.innerHTML = Array.from({ length: CONFIG.studentCount }, () => '<i></i>').join('');
}

// DOM writes only when something changed: setting the same text or CSS
// variable every frame still costs a style/layout pass on weak phones.
function setText(el, v) { if (el._v !== v) { el._v = v; el.textContent = v; } }
function setVar(el, name, v) {
  const key = '_' + name;
  if (el[key] !== v) { el[key] = v; el.style.setProperty(name, v); }
}

function updateHud(pop) {
  const left = CONFIG.studentCount - (game?.bonked ?? 0);
  hud.count.textContent = String(left);
  [...hud.pips.children].forEach((p, i) => p.classList.toggle('is-done', i < game.bonked));
  if (pop) {
    hud.count.parentElement.classList.remove('pop');
    void hud.count.offsetWidth;
    hud.count.parentElement.classList.add('pop');
  }
}

function updateTimer() {
  if (game.easy) {
    setText(hud.timer, '∞');
    hud.timer.parentElement.classList.remove('is-urgent', 'is-paused');
    return;
  }
  const t = Math.max(0, Math.ceil(game.timeLeft));
  setText(hud.timer, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
  hud.timer.parentElement.classList.toggle('is-urgent', t <= 5 && !player.busy);
  hud.timer.parentElement.classList.toggle('is-paused', (player.busy || !game.clockOn) && game.phase === 'play');
  if (t > game.lastTick) game.lastTick = t; // a bonk bought more time
  if (t < game.lastTick && game.phase === 'play') {
    game.lastTick = t;
    if (t <= 5 && t > 0) audio.tick(t <= 3);
  }
}

// ------------------------------------------------------------------ simulation

const studentHooks = {
  onAlert: (s) => {
    if (s.vis > 0.5) {
      audio.alert();
      audio.scream(s.id);
      if (s.startled) fx.word(['GASP!!', 'EEP!!', 'YIPE!!'][s.id % 3], s.x - 16, s.y - 58, { color: C.yellow6, size: 1.05 });
      else fx.word(['EEK!', 'YIKES!', 'UH-OH!', 'NOPE!'][s.id % 4], s.x - 16, s.y - 58, { color: '#ffffff', size: 0.85 });
    }
  },
  onJuke: (s) => {
    if (s.vis > 0.5) {
      audio.juke();
      fx.word('ZOOP!', s.x, s.y - 50, { color: '#9be7ff', size: 0.8 });
      fx.dust(s.x, s.y, 4);
    }
  },
  onSlide: (s) => {
    audio.slide();
    fx.word('WHEEE!', s.x + 26, s.y - 70, { color: C.yellow6, size: 0.9, life: 0.9 });
  },
  onWinded: (s) => {
    if (s.vis > 0.5) fx.word('HUFF!', s.x, s.y - 52, { color: '#ffffff', size: 0.75 });
  },
  onHuff: (s) => {
    if (s.vis > 0.5) audio.huff();
  },
  onSweat: (s) => { if (s.vis > 0.3) fx.sweat(s.x, s.y - s.z - 30); },
  // The alien girl's warp home to the swings, phase by phase.
  onWarp: (s, phase) => {
    const seen = s.vis > 0.3;
    const MAGIC = '#b388ff';
    if (phase === 'windup') {
      if (seen) { audio.charge(CONFIG.alien.windup); fx.word('ZORP!', s.x, s.y - 62, { color: MAGIC, size: 1 }); }
      fx.sparkles(s.x, s.y, 8, { z: 20 });
    } else if (phase === 'vanish') {
      if (seen) audio.tone({ freq: 500, to: 2200, type: 'triangle', dur: 0.22, vol: 0.18 });
      fx.sparkles(s.x, s.y, 16, { z: 24, speed: 160 });
      fx.rings.push({ x: s.x, y: s.y, age: 0, life: 0.35, r0: 8, r1: 46, color: MAGIC });
    } else if (phase === 'trail') {
      fx.sparkles(s.x, s.y, 1, { z: s.z, speed: 30 });
    } else if (phase === 'appear') {
      audio.tone({ freq: 1900, to: 900, type: 'triangle', dur: 0.2, vol: 0.14 });
      audio.tone({ freq: 1400, to: 2400, type: 'sine', dur: 0.18, vol: 0.1, at: 0.08 });
      fx.sparkles(s.x, s.y, 14, { z: s.z + 10, speed: 140 });
      fx.rings.push({ x: s.x, y: s.y, age: 0, life: 0.3, r0: 50, r1: 10, color: MAGIC });
      fx.word('TA-DA!', s.x, s.y - s.z - 56, { color: C.yellow6, size: 0.9 });
    } else if (phase === 'fizzle') {
      if (seen) audio.tone({ freq: 700, to: 160, type: 'sawtooth', dur: 0.35, vol: 0.08 });
      fx.word('fizzle...', s.x, s.y - 58, { color: '#d7d0e6', size: 0.8 });
      fx.sparkles(s.x, s.y, 5, { z: 30, speed: 40, colors: ['#9a94a8', '#c9c3d6'] });
    }
  }
};

// Stay within bonk range of the same student for a full second and Latte
// swings on her own. Losing them (or switching to someone closer) resets
// the charge; a manual bonk still works any time.
function updateAutoBonk(dt) {
  if (game.phase !== 'play') { game.autoTarget = null; game.autoT = 0; return; }
  const t = nearestBonkable(bonkRange() * 1.1);
  if (!t || t !== game.autoTarget) {
    game.autoTarget = t;
    game.autoT = 0;
    return;
  }
  if (player.swinging) return;
  game.autoT += dt;
  if (game.autoT >= autoBonkDelay(t)) {
    game.autoT = 0;
    tryBonk(t);
  }
}

function showAutoCharge() {
  const k = game.autoTarget && game.phase === 'play' ? Math.min(1, game.autoT / autoBonkDelay(game.autoTarget)) : 0;
  setVar(hud.bonk, '--charge', k.toFixed(2));
  hud.bonk.classList.toggle('is-thunder', player.thunder && game.phase === 'play');
  setVar(hud.bonk, '--thunder', (player.thunderT / CONFIG.thunder.duration).toFixed(2));
}

// Tap-to-move and tap-to-chase follow an A* path around the equipment.
// Chasing a moving student re-plans a few times a second.
function moveVector(dt) {
  const v = input.vector();
  if (v.x || v.y || input.dragging) {
    game.moveTarget = null;
    return v;
  }
  const mt = game.moveTarget;
  if (!mt) return { x: 0, y: 0 };
  mt.t = (mt.t || 0) + dt;
  let tx, ty;
  if (mt.student) {
    // Keep heading for them even while they're up on the slide.
    if (mt.student.state === 'bonked') { game.moveTarget = null; return { x: 0, y: 0 }; }
    tx = mt.student.x; ty = mt.student.y;
    if (bonkable(mt.student) && Math.hypot(tx - player.x, ty - player.y) < bonkRange() * 0.9) {
      tryBonk(mt.student);
      game.moveTarget = null;
      return { x: 0, y: 0 };
    }
    if (mt.t > 12) { game.moveTarget = null; return { x: 0, y: 0 }; }
  } else {
    tx = mt.x; ty = mt.y;
    if (mt.t > 6) { game.moveTarget = null; return { x: 0, y: 0 }; }
  }
  mt.replan = (mt.replan ?? 0) - dt;
  if (!mt.path || mt.replan <= 0) {
    mt.path = findPath(player.x, player.y, tx, ty);
    mt.replan = mt.student ? 0.35 : Infinity;
    if (!mt.path.length) { game.moveTarget = null; return { x: 0, y: 0 }; }
  }
  let wp = mt.path[0];
  while (wp && mt.path.length > 1 && Math.hypot(wp.x - player.x, wp.y - player.y) < 12) {
    mt.path.shift();
    wp = mt.path[0];
  }
  const dx = wp.x - player.x, dy = wp.y - player.y;
  const d = Math.hypot(dx, dy);
  const last = mt.path.length === 1;
  if (last && !mt.student && d < 8) { game.moveTarget = null; return { x: 0, y: 0 }; }
  const m = last && !mt.student ? Math.min(1, d / 40) : 1;
  return { x: (dx / (d || 1)) * m, y: (dy / (d || 1)) * m };
}

function simulate(dt) {
  scene.time += dt;
  if (game.phase === 'play') {
    // Learning the controls is free: the clock starts once Latte is a few
    // metres from the Dream School door.
    if (!game.clockOn && Math.hypot(player.x - PLAYER_START.x, player.y - PLAYER_START.y) > CONFIG.clockStartDistance) game.clockOn = true;
    if (game.clockOn) game.elapsed += dt;
    // The clock pauses while Latte is using playground equipment.
    if (!player.busy && game.clockOn && !game.easy) game.timeLeft -= dt;
    if (game.timeLeft <= 0 && !game.easy) { game.timeLeft = 0; finish(false); }
  }
  game.revealT = Math.max(0, game.revealT - dt);
  // The storm hammer's charge runs down with the clock.
  if (player.thunderT > 0 && game.phase === 'play' && !player.busy) {
    player.thunderT = Math.max(0, player.thunderT - dt);
    if (Math.random() < dt * 10) fx.zap(player.x + player.face * 20, player.y - 4, 1);
    // Sheet lightning flickering across the sky now and then.
    game.sheetT -= dt;
    if (game.sheetT <= 0) {
      game.sheetT = 1.6 + Math.random() * 2.2;
      fx.screenFlash('#d6ffe8', 0.3, 0.2, true);
      audio.farThunder();
    }
    if (player.thunderT === 0) {
      fx.word('fizzle...', player.x, player.y - 70, { color: '#ffffff', size: 0.75 });
      fx.dust(player.x, player.y - 30, 4);
      audio.miss();
    }
  }
  game.comboT = Math.max(0, game.comboT - dt);

  const v = game.phase === 'play' ? moveVector(dt) : { x: 0, y: 0 };
  player.update(dt, v.x, v.y, playerHooks);
  if (player.mode === 'act') interactions.update(player, dt, game.phase === 'play' ? input.vector() : { x: 0, y: 0 });
  else if (game.phase === 'play') interactions.tryStart(player);
  updateStudents(students, dt, { player, scene, hooks: studentHooks });
  updateAutoBonk(dt);
  scene.merryAngle += dt * (player.riding ? player.rideW : 0.9);
  game.fogK += ((player.elevated ? 0.1 : 1) - game.fogK) * Math.min(1, dt * 6);
  // Scouting (up high, or a reveal from the app): the camera pulls back and
  // edge arrows point at every student.
  const scouting = isScouting();
  camera.zoomTarget = scouting ? CONFIG.camera.scoutZoom : 1;
  game.scoutK += ((scouting ? 1 : 0) - game.scoutK) * Math.min(1, dt * 8);
  game.stormK += ((player.thunder && game.phase === 'play' ? 1 : 0) - game.stormK) * Math.min(1, dt * 3);
  showAutoCharge();

  // Playground animation
  SWINGS.seats.forEach((_, i) => {
    scene.swingPhase[i] += dt * 2.6;
    const target = scene.swingOccupied[i] ? 1 : 0;
    scene.swingAmp[i] += (target - scene.swingAmp[i]) * Math.min(1, dt * 0.8);
  });
  const riding = students.filter((s) => s.activity === 'seesaw' && s.state === 'idle').length === 2;
  const forced = scene.seesawForce !== undefined;
  const tiltTarget = forced ? scene.seesawForce : riding ? Math.sin(scene.time * 2.2) * 0.9 : 0.5;
  scene.seesawTilt += (tiltTarget - scene.seesawTilt) * Math.min(1, dt * (riding || forced ? 20 : 3));

  // No look-ahead while spinning on the roundabout, or the view would swirl.
  camera.update(dt, player.x, player.y, player.riding ? 0 : player.vx, player.riding ? 0 : player.vy);
  updateBalls(dt);
  fx.update(dt);
  updateVisibility(dt);
  updateTimer();
}

// Fog of war for characters: a student is shown only if Latte has a clear
// line to their head, body or feet. They fade rather than pop.
function updateVisibility(dt) {
  let nearest = null, nd = Infinity;
  for (const s of students) {
    const pts = [[s.x, s.y], [s.x, s.y - s.z - 14], [s.x, s.y - s.z - 28]];
    let seen = player.elevated ? true : s.state === 'bonked' && s.vis > 0.5
      ? lineOfSight(player.x, player.y, s.x, s.y, SIGHT_BLOCKERS)
      : pts.some(([x, y]) => lineOfSight(player.x, player.y, x, y, SIGHT_BLOCKERS));
    // Tucked inside a bush: hidden, unless Latte is in the same bush.
    if (seen && !player.elevated && s.state !== 'bonked') {
      const b = bushAt(s.x, s.y);
      if (b && b !== bushAt(player.x, player.y)) seen = false;
    }
    const shown = seen && camera.isVisible(s.x, s.y - 20, 40);
    s.vis += ((shown ? 1 : 0) - s.vis) * Math.min(1, dt * (shown ? 14 : 8));
    if (shown || (game.revealT > 0 && s.state !== 'bonked')) {
      s.seen = true;
      s.lastSeen = { x: s.x, y: s.y, t: scene.time };
    }
    if (s.state !== 'bonked') {
      const d = Math.hypot(s.x - player.x, s.y - player.y);
      if (d < nd) { nd = d; nearest = s; }
    }
  }
  game.nearest = nearest;
  game.nearestDist = nd;
  hud.bonk.classList.toggle('is-ready', !!nearestBonkable(bonkRange() * 1.1) && game.phase === 'play');
}

// ------------------------------------------------------------------ render

// Reused every frame, so drawing allocates (almost) nothing for the GC.
const drawList = [];
const playerItem = { y: 0, draw: () => player.draw(ctx, scene.time) };

function render(t) {
  const scale = dpr * camera.zoom;
  // The ground, street and walkway cover the whole view unless it reaches
  // past them; only then is a background fill (one more full-screen pass) needed.
  const { street: STREET_H, edge: EDGE } = CONFIG.world;
  if (camera.left < -EDGE || camera.top < -STREET_H || camera.left + camera.viewW > WORLD_W + EDGE || camera.top + camera.viewH > WORLD_H + EDGE) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#3f8a52';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.setTransform(scale, 0, 0, scale, -camera.left * scale, -camera.top * scale);

  // Ground: just the slice in view.
  const gx = Math.max(0, camera.left), gy = Math.max(0, camera.top);
  const gw = Math.min(WORLD_W - gx, camera.viewW), gh = Math.min(WORLD_H - gy, camera.viewH);
  if (gh > 0) ctx.drawImage(ground.canvas, gx * ground.scale, gy * ground.scale, gw * ground.scale, gh * ground.scale, gx, gy, gw, gh);
  drawStreet(ctx, street, camera, scene.time);

  drawGroundMarkers(t);
  drawDigSpot(t);
  drawCourtBall(t);

  // Depth-sorted scene
  const items = drawList;
  items.length = 0;
  for (const p of props) if (camera.isVisible(p.cx, p.cy, p.r)) items.push(p);
  for (const s of students) {
    if (s.vis < 0.02) continue;
    const it = s.drawItem || (s.drawItem = {
      y: 0,
      draw: () => {
        ctx.globalAlpha = Math.min(1, s.vis);
        drawStudent(ctx, s);
        ctx.globalAlpha = 1;
      }
    });
    it.y = sortKey(s);
    items.push(it);
  }
  playerItem.y = player.sortKey;
  items.push(playerItem);
  items.sort(byDepth);
  for (let i = 0; i < items.length; i++) items[i].draw(ctx, scene.time);

  fog.draw(ctx, camera, { x: player.x, y: player.y }, SIGHT_BLOCKERS, game.phase === 'end' ? 0 : game.fogK);

  // Above the fog: last-seen marks, effects
  ctx.setTransform(scale, 0, 0, scale, -camera.left * scale, -camera.top * scale);
  drawGhosts(t);
  drawUseHints(t);
  drawBalls();
  fx.drawWorld(ctx);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawStorm(t);
  drawGuide(t);
  drawMinimap();

  fx.drawImpact(ctx, camera, dpr, (s) => {
    player.draw(s, scene.time, { silhouette: true });
    if (impactVictim) drawStudent(s, impactVictim, { silhouette: true });
  }, scratch);
  fx.drawFlash(ctx);
}

function byDepth(a, b) { return a.y - b.y; }

// The bonk range ring, the target under your mallet, and the tap-to-move marker.
function drawGroundMarkers(t) {
  if (game.phase !== 'play') return;
  const n = game.nearest;
  const inRange = nearestBonkable(bonkRange() * 1.1);
  if (n && game.nearestDist < 150 && n.vis > 0.5) {
    ctx.save();
    if (inRange) {
      const pulse = 1 + Math.sin(t * 14) * 0.05;
      ctx.strokeStyle = player.thunder ? ZAP : 'rgba(255, 255, 255, 0.95)';
      ctx.fillStyle = player.thunder ? 'rgba(93, 255, 160, 0.3)' : 'rgba(5, 165, 87, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(player.x, player.y, bonkRange() * pulse, bonkRange() * 0.55 * pulse, 0, 0, TAU); ctx.fill(); ctx.stroke();
      // Crosshair under the victim-to-be
      ctx.strokeStyle = C.yellow6;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.ellipse(inRange.x, inRange.y, 17, 9, 0, 0, TAU); ctx.stroke();
      // Auto-bonk charge: a solid ring that fills around them over a second.
      if (game.autoTarget === inRange && game.autoT > 0) {
        const k = Math.min(1, game.autoT / autoBonkDelay(game.autoTarget));
        ctx.setLineDash([]);
        ctx.lineCap = 'round';
        const rx = 27, ry = 15;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.ellipse(inRange.x, inRange.y, rx, ry, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = k > 0.8 ? C.red5 : C.primary5;
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.ellipse(inRange.x, inRange.y, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + k * TAU); ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 7]);
      ctx.lineDashOffset = -t * 20;
      ctx.beginPath(); ctx.ellipse(player.x, player.y, bonkRange(), bonkRange() * 0.55, 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
  const mt = game.moveTarget;
  if (mt && !mt.student) {
    const k = (t * 2) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${1 - k})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(mt.x, mt.y, 6 + k * 10, (6 + k * 10) * 0.55, 0, 0, TAU); ctx.stroke();
  }
}

// Where you last saw a student who has since slipped into the fog.
function drawGhosts(t) {
  if (game.phase === 'end') return;
  for (const s of students) {
    if (s.state === 'bonked' || !s.lastSeen || s.vis > 0.4) continue;
    const age = scene.time - s.lastSeen.t;
    if (age > 6) continue;
    const a = Math.max(0, 1 - age / 6) * 0.85;
    const { x, y } = s.lastSeen;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.strokeStyle = C.red5;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y - 30 + Math.sin(t * 4 + s.id) * 2, 9, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.red5;
    ctx.font = '900 12px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', x, y - 29 + Math.sin(t * 4 + s.id) * 2);
    ctx.restore();
  }
}

// A little bobbing sign over the nearest piece of equipment you can use.
function drawUseHints(t) {
  if (game.phase !== 'play' || player.mode !== 'walk') return;
  const reach = 170;
  const cands = [];
  const sign = interactions.nearestSign(player, reach);
  if (sign) cands.push(sign);
  const tcx = SLIDE.tower.x + SLIDE.tower.w / 2, tcy = SLIDE.tower.y + SLIDE.tower.h / 2;
  const ds = Math.hypot(player.x - tcx, player.y - (tcy + 80));
  if (ds < reach) cands.push({ x: tcx, y: SLIDE.tower.y - 112, text: 'SLIDE!', d: ds });
  const dm = Math.hypot(player.x - MERRY.x, player.y - MERRY.y);
  if (dm < reach) cands.push({ x: MERRY.x, y: MERRY.y - 62, text: 'HOP ON!', d: dm });
  if (!cands.length) return;
  const s = cands.sort((a, b) => a.d - b.d)[0];
  const bob = Math.sin(t * 5) * 3;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (reach - s.d) / 50);
  ctx.font = '900 11px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(s.text).width + 16;
  ctx.fillStyle = C.primary8;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  roundRect(ctx, s.x - w / 2, s.y - 10 + bob, w, 20, 10);
  ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s.x - 5, s.y + 10 + bob); ctx.lineTo(s.x, s.y + 16 + bob); ctx.lineTo(s.x + 5, s.y + 10 + bob); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(s.text, s.x, s.y + 0.5 + bob);
  ctx.restore();
}

// The buried coin in the sandbox: an X with a twinkle.
// The basketball, resting at the free-throw spot whenever a shot is ready
// and the hoop kid isn't dribbling it, so the SHOOT! spot has a ball to
// pick up. It gives a little bounce now and then to catch the eye.
let hoopItem = null;
function drawCourtBall(t) {
  if (game.phase === 'end') return;
  hoopItem = hoopItem || interactions.items.find((i) => i.id === 'hoop');
  if (!hoopItem || interactions.active?.item === hoopItem || !interactions.ready(hoopItem)) return;
  if (students.some((s) => s.activity === 'hoop' && s.state === 'idle')) return;
  const x = COURT.hoopX + 14, y = COURT.y + 136;
  const k = (t * 0.6) % 1;
  const hop = k < 0.25 ? Math.sin((k / 0.25) * Math.PI) * 7 : 0;
  ctx.fillStyle = 'rgba(20, 60, 30, 0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 1, 6.5 - hop * 0.3, 2.6, 0, 0, TAU); ctx.fill();
  const by = y - 6 - hop;
  ctx.fillStyle = '#ff8a3d';
  ctx.beginPath(); ctx.arc(x, by, 6.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#a0461a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, by, 6.5, 0, TAU);
  ctx.moveTo(x - 6.5, by); ctx.lineTo(x + 6.5, by);
  ctx.moveTo(x, by - 6.5); ctx.lineTo(x, by + 6.5);
  ctx.stroke();
}

function drawDigSpot(t) {
  const d = scene.digSpot;
  if (!d || scene.time < d.readyAt || game.phase === 'end') return;
  ctx.save();
  // A hammer handle poking out of the sand, humming with green sparks.
  ctx.fillStyle = 'rgba(120, 80, 30, 0.35)';
  ctx.beginPath(); ctx.ellipse(d.x, d.y + 2, 13, 5, 0, 0, TAU); ctx.fill();
  ctx.translate(d.x, d.y);
  ctx.rotate(0.35 + Math.sin(t * 20) * 0.03);
  ctx.fillStyle = '#5b3a1e';
  ctx.strokeStyle = '#2e1c0d';
  ctx.lineWidth = 1;
  ctx.fillRect(-2.5, -20, 5, 20); ctx.strokeRect(-2.5, -20, 5, 20);
  ctx.strokeStyle = '#8a5a30';
  for (let y = -17; y < 0; y += 4) { ctx.beginPath(); ctx.moveTo(-2.5, y); ctx.lineTo(2.5, y + 2); ctx.stroke(); }
  ctx.fillStyle = '#9aa3a8';
  ctx.beginPath(); ctx.arc(0, -21, 3.4, 0, TAU); ctx.fill();
  ctx.restore();
  const tw = (Math.sin(t * 9) + 1) / 2;
  ctx.save();
  ctx.strokeStyle = ZAP;
  ctx.globalAlpha = 0.5 + tw * 0.5;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  const frame = Math.floor(t * 12);
  ctx.beginPath();
  for (let i = 0; i < 2; i++) {
    const a = ((frame * 37 + i * 140) % 360) * Math.PI / 180;
    const x0 = d.x + 6 + Math.cos(a) * 6, y0 = d.y - 18 + Math.sin(a) * 6;
    ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(a) * 6 + 2, y0 + Math.sin(a) * 6 - 2); ctx.lineTo(x0 + Math.cos(a) * 11, y0 + Math.sin(a) * 11);
  }
  ctx.stroke();
  ctx.restore();
}

// Basketballs in flight: up to the hoop, then homing on a student.
function drawBalls() {
  for (const b of balls) {
    ctx.fillStyle = 'rgba(20, 60, 30, 0.2)';
    ctx.beginPath(); ctx.ellipse(b.gx, b.gy, 6, 2.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath(); ctx.arc(b.x, b.y, 7, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#a0461a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(b.x - 7, b.y); ctx.lineTo(b.x + 7, b.y); ctx.moveTo(b.x, b.y - 7); ctx.lineTo(b.x, b.y + 7); ctx.stroke();
  }
}

// Points to the nearest dodger: an arrow on the screen edge when they're
// off-screen, or a little chevron orbiting Latte when they're hidden in fog.
// While the storm hammer is out the sky darkens: a deep green vignette that
// breathes, so the lightning pops.
// Painted once into a small texture and stretched over the screen, rather
// than building a full-screen gradient every frame.
let vignette = null;
function drawStorm(t) {
  if (game.stormK < 0.01) return;
  if (!vignette) {
    vignette = document.createElement('canvas');
    vignette.width = vignette.height = 128;
    const v = vignette.getContext('2d');
    const g = v.createRadialGradient(64, 64, 64 * 0.35, 64, 64, 64 * Math.SQRT2);
    g.addColorStop(0, 'rgba(2, 26, 12, 0)');
    g.addColorStop(1, 'rgba(2, 26, 12, 1)');
    v.fillStyle = g;
    v.fillRect(0, 0, 128, 128);
  }
  ctx.globalAlpha = Math.min(1, game.stormK * (0.5 + Math.sin(t * 3) * 0.06));
  ctx.drawImage(vignette, 0, 0, cssW, cssH);
  ctx.globalAlpha = 1;
}

// Where the Give up button ends, measured on resize rather than per frame
// (reading layout mid-frame forces the browser to recompute it).
let giveupBottom = 200;
function measureHud() {
  const bar = document.getElementById('hud');
  if (bar) camera.topInset = bar.offsetTop + bar.offsetHeight;
  const r = document.getElementById('giveup')?.getBoundingClientRect();
  if (r && r.bottom > 0) giveupBottom = r.bottom;
}

// Where an arrow from the screen centre towards `ang` meets the screen
// edge, kept inside the HUD and control areas.
function edgePoint(ang, m = 34) {
  const top = 92, bottom = cssH - 120;
  const cx = cssW / 2, cy = (top + bottom) / 2;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const sx = dx ? (dx > 0 ? (cssW - m - cx) / dx : (m - cx) / dx) : Infinity;
  const sy = dy ? (dy > 0 ? (bottom - cy) / dy : (top - cy) / dy) : Infinity;
  const k = Math.min(sx, sy);
  let x = cx + dx * k, y = cy + dy * k;
  // Keep clear of the minimap and Give up button in the top-right corner.
  const mapBottom = giveupBottom + m * 0.6;
  if (x > cssW - 100 && y < mapBottom) y = mapBottom;
  return { x, y, dx, dy };
}

function drawEdgeArrow(ang, t, { label = '', r = 15, alpha = 1, phase = 0 } = {}) {
  const e = edgePoint(ang, r + 19);
  const bob = Math.sin(t * 6 + phase) * 3;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(e.x + e.dx * bob, e.y + e.dy * bob);
  ctx.fillStyle = C.red5;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.rotate(ang);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(r + 7, 0); ctx.lineTo(r - 2, -7); ctx.lineTo(r - 2, 7); ctx.closePath(); ctx.fill();
  ctx.rotate(-ang);
  if (label) {
    ctx.font = `900 ${r > 12 ? 10 : 8}px "DM Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0.5);
  }
  ctx.restore();
}

function drawGuide(t) {
  if (game.phase !== 'play') return;
  const n = game.nearest;
  if (!n) return;
  const p = camera.worldToScreen(player.x, player.y);
  const angTo = (s) => { const q = camera.worldToScreen(s.x, s.y); return Math.atan2(q.y - p.y, q.x - p.x); };
  const meters = (s) => `${Math.round(Math.hypot(s.x - player.x, s.y - player.y) / 10)}m`;

  // Scouting: an arrow for every student off screen, with their distance.
  if (game.scoutK > 0.02) {
    for (const s of students) {
      if (s.state === 'bonked' || camera.isVisible(s.x, s.y, -12)) continue;
      drawEdgeArrow(angTo(s), t, { label: meters(s), r: s === n ? 15 : 12, alpha: game.scoutK, phase: s.id });
    }
    if (game.scoutK > 0.5) return;
  }

  const onScreen = camera.isVisible(n.x, n.y, -12);
  const anyVisible = students.some((s) => s.state !== 'bonked' && s.vis > 0.5 && camera.isVisible(s.x, s.y, -12));
  const ang = angTo(n);
  if (!onScreen && n.vis < 0.5) {
    drawEdgeArrow(ang, t, { label: meters(n) });
  } else if (!anyVisible && n.vis < 0.5) {
    const r = 44;
    const x = p.x + Math.cos(ang) * r;
    const y = p.y - 18 * camera.zoom + Math.sin(ang) * r;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.globalAlpha = 0.6 + Math.sin(t * 8) * 0.3;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = C.red5;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-5, -7); ctx.lineTo(-1, 0); ctx.lineTo(-5, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

let minimapBg = null, minimapKey = '';

// Top-right map. With fog on, it only shows students where you last saw them.
function drawMinimap() {
  if (game.phase === 'end') return;
  const mw = cssW < 420 ? 66 : 84;
  const k = mw / WORLD_W;
  const mh = WORLD_H * k;
  const x0 = cssW - mw - 12 - safeRight();
  const y0 = 64 + safeTop();
  // The map's backdrop and equipment never change: paint them once per size.
  const key = `${mw}x${dpr}`;
  if (minimapKey !== key) {
    minimapKey = key;
    const c = minimapBg || (minimapBg = document.createElement('canvas'));
    c.width = Math.ceil((mw + 8) * dpr);
    c.height = Math.ceil((mh + 8) * dpr);
    const m = c.getContext('2d');
    m.setTransform(dpr, 0, 0, dpr, 4 * dpr, 4 * dpr);
    m.globalAlpha = 0.92;
    m.fillStyle = 'rgba(2, 58, 30, 0.72)';
    m.strokeStyle = 'rgba(255,255,255,0.8)';
    m.lineWidth = 1.5;
    roundRect(m, -3, -3, mw + 6, mh + 6, 8); m.fill(); m.stroke();
    m.fillStyle = 'rgba(255,255,255,0.18)';
    for (const s of SOLIDS) {
      if (s.type === 'circle') { m.beginPath(); m.arc(s.x * k, s.y * k, Math.max(1, s.r * k), 0, TAU); m.fill(); }
      else m.fillRect(s.x * k, s.y * k, Math.max(1, s.w * k), Math.max(1, s.h * k));
    }
  }
  ctx.save();
  ctx.drawImage(minimapBg, x0 - 4, y0 - 4, minimapBg.width / dpr, minimapBg.height / dpr);
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + camera.left * k, y0 + camera.top * k, camera.viewW * k, camera.viewH * k);
  for (const s of students) {
    if (s.state === 'bonked') {
      ctx.fillStyle = C.primary4;
      ctx.beginPath(); ctx.arc(x0 + s.x * k, y0 + s.y * k, 2, 0, TAU); ctx.fill();
    } else if (s.vis > 0.5) {
      ctx.fillStyle = C.red5;
      ctx.beginPath(); ctx.arc(x0 + s.x * k, y0 + s.y * k, 2.6, 0, TAU); ctx.fill();
    } else if (s.lastSeen) {
      ctx.fillStyle = 'rgba(246, 101, 90, 0.5)';
      ctx.beginPath(); ctx.arc(x0 + s.lastSeen.x * k, y0 + s.lastSeen.y * k, 2, 0, TAU); ctx.fill();
    }
  }
  ctx.fillStyle = C.yellow6;
  ctx.strokeStyle = '#fff';
  ctx.beginPath(); ctx.arc(x0 + player.x * k, y0 + player.y * k, 3.2, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

const rootStyle = getComputedStyle(document.documentElement);
function safeTop() { return parseFloat(rootStyle.getPropertyValue('--sat')) || 0; }
function safeRight() { return parseFloat(rootStyle.getPropertyValue('--sar')) || 0; }

// ------------------------------------------------------------------ loop

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  // 90 Hz screens run at 90; 120 Hz ones are held to 60 (half the work).
  if (now - last < 10.5) return;
  const ms = now - last;
  let dt = Math.min(1 / 30, ms / 1000);
  last = now;
  if (paused) return;
  if (game.phase === 'play') quality.sample(ms);

  fx.updateRealtime(dt);
  if (game.hitstop > 0) {
    game.hitstop -= dt;
  } else {
    if (game.phase === 'ending') {
      game.endT += dt;
      game.slowmo += (1 - game.slowmo) * Math.min(1, dt * 1.5);
      dt *= game.slowmo;
      if (game.endT > (game.won ? 1.5 : game.reason === 'gaveup' ? 1.0 : 1.4)) showEndcard();
    }
    if (game.phase !== 'end') simulate(dt);
  }
  if (game.phase !== 'end' || !endcardCovers) render(now / 1000);
}

// Once the endcard has faded in fully there's no need to keep drawing behind it.
let endcardCovers = false;
$('#endcard').addEventListener('transitionend', (e) => {
  if (e.target === e.currentTarget) endcardCovers = !e.currentTarget.hidden;
});

function resize() {
  const vw = window.visualViewport?.width ?? window.innerWidth;
  const vh = window.visualViewport?.height ?? window.innerHeight;
  cssW = Math.round(document.documentElement.clientWidth || vw);
  cssH = Math.round(Math.min(vh, window.innerHeight) || vh);
  dpr = quality.dpr(cssW, cssH);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  camera.resize(cssW, cssH);
  fog.resize(canvas.width, canvas.height);
  if (game) camera.snap(camera.x, camera.y);
  measureHud();
}

// ------------------------------------------------------------------ boot

function boot() {
  document.querySelectorAll('[data-logo]').forEach((el) => { el.innerHTML = LOGO_MARK_SVG; });
  resize();
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 120));

  // No pinch-zoom, double-tap zoom, long-press menus or rubber-banding.
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (!e.target.closest('.ec-scroll, .lb-scroll')) e.preventDefault(); }, { passive: false });
  let lastTouch = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouch < 300 && !e.target.closest('button, input')) e.preventDefault();
    lastTouch = now;
  }, { passive: false });

  ad.onVisibility((visible) => {
    paused = !visible;
    if (visible) { last = performance.now(); audio.resume(); } else { audio.suspend(); input.release(); }
  });
  ad.onDeviceMute((m) => setMuted(m));

  restart();
  if (location.search.includes('muted')) setMuted(true);
  ad.track('start');
  requestAnimationFrame(frame);
  board.probe();

  if (location.search.includes('debug')) {
    window.__cofee = {
      get game() { return game; },
      get students() { return students; },
      player,
      camera,
      scene,
      fx,
      fog,
      score,
      board,
      audio,
      quality,
      get dpr() { return dpr; },
      bonkNearest: () => { const s = remaining(students).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (s) landBonk(s); },
      bonkAll: () => { for (const s of remaining(students)) landBonk(s); },
      timeout: () => { game.timeLeft = 0.01; },
      teleport: (x, y) => {
        // Drop out of any equipment first, so tests start from plain walking.
        interactions.active = null;
        Object.assign(player, { mode: 'walk', modeT: 0, z: 0, vx: 0, vy: 0, carry: null, sortOverride: null, leanOverride: null, swing: null, cooldown: 0, useCd: 0 });
        player.x = x; player.y = y; camera.snap(x, y);
      }
    };
  }
}

ad.whenReady(boot);
