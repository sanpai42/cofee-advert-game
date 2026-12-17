// Global high scores: a temporary online board, next to the local best.
//
// It's off inside any ad container (MRAID, Meta, Google's ExitApi), so the ad
// still makes no network requests there. In a plain browser it asks the API's
// health check first and shows nothing until that answers. If any later call
// fails (the server is down or gone), it hides again and the game is exactly
// as it was before the board existed.
//
// What the player sees:
//   - On the endcard, the first time: a name box. The name is kept in
//     localStorage, and every later run is posted under it automatically.
//   - Their global rank, with "See the board".
//   - Once per player, their personal best from before (localStorage) is
//     carried over to the board too, so returning players keep their record.
//   - A board that slides in from the left: an arrow tab on the left edge
//     (on the quest card and the endcard), or a swipe right on the endcard.
//     One row per player (their best run), ten to a page. Tap a row to
//     expand it: the full name, score, time, device and when.
//   - Until they've opened it once, the board nudges: 2 s into the quest
//     card and each endcard, its edge (and the tab) tugs in and back once.
//
//   ?hs=<base url>   use another server, e.g. scripts/mock-highscores.mjs
//   ?hs=off          turn the board off
//
// The API: GET /health, POST /scores, GET /scores?page&limit&player.

import { beats, formatScore, formatTime } from './score.js';
import { inAdContainer, track } from './ad.js';

const API = 'https://highscores.dev.cofee.life/v1/game-highscore';
const KEY = 'cofee-player';
const PAGE_SIZE = 10;
const TIMEOUT_MS = 5000;
export const NAME_MAX = 16;

const TROPHY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V17h3v2H8v-2h3v-2.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm10 4v3a2 2 0 0 0 1-2V7zM6 7v1a2 2 0 0 0 1 2V7z" fill="currentColor"/><rect x="7" y="20" width="10" height="2" rx="1" fill="currentColor"/></svg>';
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DEVICE_ICON = {
  touch: '<svg viewBox="0 0 24 24" aria-label="Phone" role="img"><rect x="6" y="2" width="12" height="20" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="18" r="1.2" fill="currentColor"/></svg>',
  keyboard: '<svg viewBox="0 0 24 24" aria-label="Keyboard" role="img"><rect x="2" y="6" width="20" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 10h1M9 10h1M12 10h1M15 10h1M18 10h0M7 14h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
};

function apiBase() {
  let q = null;
  try { q = new URLSearchParams(location.search).get('hs'); } catch { /* old webview */ }
  if (q === 'off') return null;
  return (q || API).replace(/\/+$/, '');
}

// Names: letters, digits, spaces and . _ ' -, at most NAME_MAX characters.
export function cleanName(s) {
  return String(s || '')
    .replace(/[^\p{L}\p{N} ._'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function randomHex(n) {
  const b = new Uint8Array(Math.ceil(n / 2));
  try { crypto.getRandomValues(b); } catch { for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 256) | 0; }
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').slice(0, n);
}

// The API wants an opaque id with each run.
function buildId() {
  return randomHex(21) + Date.now().toString(16).padStart(11, '0').slice(-11);
}

function uuid() {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch { /* insecure context (LAN dev) */ }
  const b = new Uint8Array(16);
  try { crypto.getRandomValues(b); } catch { for (let i = 0; i < 16; i++) b[i] = (Math.random() * 256) | 0; }
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// Who's playing: a random id (so one player is one row on the board) and
// the name they chose. Storage may be blocked; then both last the session.
function loadPlayer() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked or bad JSON */ }
  if (!p || typeof p !== 'object') p = {};
  const player = {
    id: typeof p.id === 'string' && /^[0-9a-f-]{36}$/i.test(p.id) ? p.id : uuid(),
    name: cleanName(p.name),
    seen: p.seen === true, // has opened the board; no more peeking
    carried: p.carried === true // their pre-board best is on the board (or can't be)
  };
  savePlayer(player);
  return player;
}
function savePlayer(p) {
  try { localStorage.setItem(KEY, JSON.stringify({ id: p.id, name: p.name, seen: p.seen, carried: p.carried })); } catch { /* blocked */ }
}

// "16 Dec, 11:42" in the player's own time, or '' if there's no date.
function playedAt(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  try {
    return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
  } catch { return ''; }
}

class HttpError extends Error {
  constructor(status, body) {
    super(`HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

// A swipe: mostly horizontal, at least 60 px, in under 0.7 s. dir 1 = right.
export function onSwipe(el, dir, cb) {
  let sx = null, sy = 0, st = 0;
  el.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { sx = null; return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = performance.now();
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (sx == null) return;
    const t = e.changedTouches[0];
    const dx = (t.clientX - sx) * dir;
    const dy = Math.abs(t.clientY - sy);
    sx = null;
    if (dx > 60 && dy < dx * 0.6 && performance.now() - st < 700) cb();
  }, { passive: true });
}

export class Board {
  // root: where the tab and panel live. onSound: a tap sound for buttons.
  constructor(root, { onSound = () => {} } = {}) {
    this.base = inAdContainer() || typeof fetch !== 'function' ? null : apiBase();
    this.online = false;
    this.context = 'quest'; // quest | play | end
    this.page = 1;
    this.pages = 1;
    this.isOpen = false;
    this.player = loadPlayer();
    this.slot = null; // the endcard's global block
    this.run = null; // the last finished run, for a rename re-post
    this.sound = onSound;
    this.loadSeq = 0;
    if (!this.base) return;

    this.tab = document.createElement('button');
    this.tab.className = 'lb-tab';
    this.tab.hidden = true;
    this.tab.setAttribute('aria-label', 'Global high scores');
    this.tab.innerHTML = `${TROPHY}${CHEVRON}`;
    this.tab.addEventListener('click', () => { this.sound(); this.open(); });

    this.el = document.createElement('aside');
    this.el.className = 'lb';
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Global high scores');
    this.el.innerHTML = `
      <div class="lb-backdrop" data-close></div>
      <div class="lb-panel">
        <header class="lb-head">
          <span class="lb-cup">${TROPHY}</span>
          <h2>Global high scores</h2>
          <button class="lb-close" data-close aria-label="Close">${CHEVRON}</button>
        </header>
        <div class="lb-cols" aria-hidden="true"><span>#</span><span>Player</span><span>Score</span><span>Time</span></div>
        <div class="lb-scroll"><ol class="lb-list" data-list></ol></div>
        <button class="lb-you" data-you hidden></button>
        <nav class="lb-pager">
          <button data-prev aria-label="Previous page">${CHEVRON}</button>
          <span data-pageno></span>
          <button data-next aria-label="Next page">${CHEVRON}</button>
        </nav>
      </div>`;
    this.list = this.el.querySelector('[data-list]');
    this.youEl = this.el.querySelector('[data-you]');
    this.pageEl = this.el.querySelector('[data-pageno]');
    this.prevEl = this.el.querySelector('[data-prev]');
    this.nextEl = this.el.querySelector('[data-next]');
    this.el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { this.sound(); this.close(); }));
    this.prevEl.addEventListener('click', () => { this.sound(); this.load(this.page - 1); });
    this.nextEl.addEventListener('click', () => { this.sound(); this.load(this.page + 1); });
    this.youEl.addEventListener('click', () => { this.sound(); if (this.youPage) this.load(this.youPage); });
    // Tap a row to expand it (names get clipped); one open at a time.
    // Your own row arrives open (see row()), so the first tap elsewhere closes it.
    this.list.addEventListener('click', (e) => {
      const btn = e.target.closest('.lb-row');
      if (!btn) return;
      this.sound();
      const item = btn.parentElement;
      const open = !item.classList.contains('is-open');
      for (const li of this.list.querySelectorAll('.lb-item.is-open')) {
        li.classList.toggle('is-open', false);
        li.firstElementChild.setAttribute('aria-expanded', 'false');
      }
      item.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
    onSwipe(this.el, -1, () => this.close());
    this.el.querySelector('.lb-panel').addEventListener('animationend', (e) => {
      if (e.animationName === 'lb-peek') this.endPeek();
    });

    // While the board is open, keys belong to it: they mustn't start the
    // round behind it. Capture on window runs before the game's listener.
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') this.close();
      else if (e.key === 'ArrowLeft' && !this.prevEl.disabled) this.load(this.page - 1);
      else if (e.key === 'ArrowRight' && !this.nextEl.disabled) this.load(this.page + 1);
      else if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') e.preventDefault();
      e.stopImmediatePropagation();
    }, true);

    root.appendChild(this.tab);
    root.appendChild(this.el);
  }

  // ---------------------------------------------------------------- network

  async call(path, body) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(this.base + path, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        signal: ctl ? ctl.signal : undefined
      });
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (!res.ok) throw new HttpError(res.status, data);
      if (!data || typeof data !== 'object') throw new HttpError(res.status, null);
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  // A refusal the player can fix (a bad name, too many posts) keeps the
  // board up. Anything else means the server isn't there: hide it all.
  failed(err) {
    const s = err && err.status;
    if (s && s >= 400 && s < 500 && s !== 404 && s !== 405) return err;
    this.setOnline(false);
    return null;
  }

  // Ask the server if it's there. Safe to call again: it only asks while
  // the board is hidden.
  async probe() {
    if (!this.base || this.online) return this.online;
    try {
      const r = await this.call('/health');
      this.setOnline(r.ok === true);
      if (this.online && this.context === 'quest') this.peek(2000);
    } catch {
      this.setOnline(false);
    }
    return this.online;
  }

  setOnline(on) {
    this.online = on;
    if (!this.base) return;
    if (!on) {
      this.close();
      if (this.slot) this.slot.hidden = true;
    }
    this.updateTab();
  }

  // ---------------------------------------------------------------- UI

  // quest: before the first move; play: a round is on; end: the endcard.
  setContext(ctx) {
    this.context = ctx;
    if (ctx === 'play') { this.close(); this.endPeek(); }
    this.updateTab();
  }

  updateTab() {
    if (!this.tab) return;
    this.tab.hidden = !(this.online && this.context !== 'play');
  }

  open() {
    if (!this.online || this.isOpen || this.context === 'play') return;
    this.isOpen = true;
    this.endPeek();
    this.el.hidden = false;
    this.tab.classList.remove('is-nudge');
    if (!this.player.seen) { this.player.seen = true; savePlayer(this.player); }
    requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add('is-open')));
    track('leaderboard_open', { context: this.context });
    this.load(this.youPage || 1);
  }

  // The nudge: after `delay` ms the panel's edge tugs about 5% into the
  // screen, the tab riding on it, and back, once. Click-through.
  peek(delay) {
    if (!this.el || this.player.seen) return;
    clearTimeout(this.peekTimer);
    this.peekTimer = setTimeout(async () => {
      const ok = () => this.online && !this.isOpen && this.context !== 'play';
      if (!ok()) return;
      await this.load(this.youPage || 1);
      if (!ok()) return;
      this.el.hidden = false;
      for (const el of [this.el, this.tab]) el.classList.toggle('is-peek', false);
      void this.el.offsetWidth; // restart the animation
      for (const el of [this.el, this.tab]) el.classList.add('is-peek');
    }, delay);
  }

  endPeek() {
    clearTimeout(this.peekTimer);
    if (!this.el || !this.el.classList.contains('is-peek')) return;
    for (const el of [this.el, this.tab]) el.classList.toggle('is-peek', false);
    if (!this.isOpen) this.el.hidden = true;
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.remove('is-open');
    setTimeout(() => { if (!this.isOpen) this.el.hidden = true; }, 320);
  }

  async load(page) {
    page = Math.max(1, page | 0); // the server clamps the top end
    const seq = ++this.loadSeq;
    this.list.classList.add('is-loading');
    if (!this.list.children.length) this.list.innerHTML = '<li class="lb-msg">Loading…</li>';
    let data;
    try {
      data = await this.call(`/scores?page=${page}&limit=${PAGE_SIZE}&player=${encodeURIComponent(this.player.id)}`);
    } catch (e) {
      if (seq === this.loadSeq && this.failed(e)) this.list.innerHTML = '<li class="lb-msg">Couldn\'t load the board.</li>';
      return;
    }
    if (seq !== this.loadSeq) return;
    this.list.classList.remove('is-loading');
    this.page = data.page || page;
    this.pages = Math.max(1, data.pages || 1);
    const items = Array.isArray(data.items) ? data.items : [];
    this.list.innerHTML = items.length
      ? items.map((r) => this.row(r)).join('')
      : '<li class="lb-msg">No scores yet. Be the first!</li>';
    this.list.parentElement.scrollTop = 0;
    this.pageEl.textContent = `Page ${this.page} of ${this.pages}`;
    this.prevEl.disabled = this.page <= 1;
    this.nextEl.disabled = this.page >= this.pages;
    // You, when you're not on this page.
    const you = data.you;
    this.youPage = you && you.page;
    const youHere = items.some((r) => r.you);
    this.youEl.hidden = !you || youHere;
    if (you && !youHere) {
      this.youEl.innerHTML = `<span>You</span><b>#${formatScore(you.rank)}</b><span>${formatScore(you.score)}</span><span class="lb-go">Show me ${CHEVRON}</span>`;
    }
  }

  // A tile: the row (a button), and the stats it expands to.
  row(r) {
    const rank = Number(r.rank) || 0;
    const medal = rank >= 1 && rank <= 3 ? ` is-top is-top-${rank}` : '';
    const score = formatScore(Number(r.score) || 0);
    const time = Number.isFinite(r.ms) ? formatTime(r.ms) : null;
    const when = playedAt(r.at);
    const stats = [
      ['Score', score],
      ['Time', time || 'Did not finish'],
      ['Played on', r.device === 'touch' ? 'Phone' : r.device === 'keyboard' ? 'PC' : '?'],
      when && ['When', when],
      r.carried && ['From', 'An earlier version']
    ].filter(Boolean);
    // Your own row starts expanded; tapping any other row folds it away.
    return `<li class="lb-item${medal}${r.you ? ' is-you is-open' : ''}">
      <button class="lb-row" type="button" aria-expanded="${r.you ? 'true' : 'false'}">
        <span class="lb-rank">${formatScore(rank)}</span>
        <span class="lb-name"><span>${esc(r.name || '???')}</span>${r.you ? '<em>you</em>' : ''}<i class="lb-dev">${DEVICE_ICON[r.device] || ''}</i></span>
        <b class="lb-score">${score}</b>
        <span class="lb-time">${time || '–'}</span>
      </button>
      <dl class="lb-more">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    </li>`;
  }

  // ------------------------------------------------------------ endcard

  // A round ended and the endcard is up. slot: the endcard's global block.
  // run: { ranked, localBest, score, ms, won, bonked, parts, device }. An
  // unranked run (easy mode) is never posted. localBest is the personal best
  // from before this run: after a ranked run, once per player, it's carried
  // over to the board, so people who played before the board keep their record.
  async endOfRun(slot, { ranked = true, localBest = null, ...run }) {
    this.slot = slot;
    this.run = ranked && run.score > 0 ? { ...run, runId: uuid(), build: buildId() } : null;
    this.carry = null;
    if (ranked && !this.player.carried) {
      const best = localBest && localBest.score > 0 ? localBest : null;
      // Nothing older to carry, or this run already beat it: done for good.
      if (!best || (this.run && !beats(best, this.run))) this.setCarried();
      else this.carry = { score: best.score, ms: best.ms, device: run.device, runId: uuid(), build: buildId() };
    }
    slot.hidden = true;
    if (!this.base) return;
    // The board may have been down at load; ask again (cheap, one request).
    if (!(await this.probe())) return;
    this.peek(2000); // once the endcard has settled
    if (!this.run && !this.carry) return;
    if (this.player.name) this.submit();
    else this.ask();
  }

  setCarried() {
    this.player.carried = true;
    savePlayer(this.player);
  }

  ask(error = '') {
    const s = this.slot;
    const c = this.carry && !this.player.carried ? this.carry : null;
    s.hidden = false;
    s.className = 'ec-global is-ask';
    s.innerHTML = `
      <form class="ecg-form" novalidate>
        <label for="ecg-name">Put your ${this.run ? 'score' : 'best'} on the <b>global board</b></label>
        ${c && this.run ? `<p class="ecg-carry">Your best from before, <b>${formatScore(c.score)}</b>${c.ms != null ? ` (${formatTime(c.ms)})` : ''}, goes on too.</p>` : ''}
        ${c && !this.run ? `<p class="ecg-carry">Your best from before: <b>${formatScore(c.score)}</b>${c.ms != null ? ` (${formatTime(c.ms)})` : ''}</p>` : ''}
        <div class="ecg-row">
          <input id="ecg-name" name="name" maxlength="${NAME_MAX}" placeholder="Your name" autocomplete="nickname" autocapitalize="words" spellcheck="false" enterkeyhint="send" value="${esc(this.player.name)}" />
          <button type="submit" class="ecg-send">Submit</button>
        </div>
        <p class="ecg-err" role="alert">${esc(error)}</p>
      </form>
      <button class="ecg-view" data-view>See the board ${CHEVRON}</button>`;
    const form = s.querySelector('form');
    const input = form.querySelector('input');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = cleanName(input.value);
      if (!name) { form.querySelector('.ecg-err').textContent = 'Type a name first.'; input.focus(); return; }
      this.sound();
      input.blur();
      this.player.name = name;
      savePlayer(this.player);
      this.submit();
    });
    s.querySelector('[data-view]').addEventListener('click', () => { this.sound(); this.open(); });
  }

  // Posts this run, then (once) the carried-over best. Re-posting the same
  // run_id only renames: that's how "change" works.
  async submit() {
    const s = this.slot;
    const run = this.run;
    const carry = this.carry;
    if (!run && !carry) return;
    s.hidden = false;
    s.className = 'ec-global is-sending';
    s.innerHTML = `<p class="ecg-status">Posting your ${run ? 'score' : 'best'}…</p>`;
    const stale = () => run !== this.run || carry !== this.carry;
    let r = null;
    if (run) {
      try {
        r = await this.call('/scores', {
          run_id: run.runId,
          player_id: this.player.id,
          name: this.player.name,
          score: run.score,
          ms: run.ms,
          won: run.won,
          bonked: run.bonked,
          parts: run.parts,
          device: run.device,
          build: run.build
        });
      } catch (e) {
        if (stale()) return;
        const err = this.failed(e);
        if (!err) return;
        // A name problem: ask again, with the server's reason. Anything else
        // (a run it won't accept, too many posts): say so, keep the endcard.
        const body = err.body || {};
        if (body.field === 'name') { this.ask(typeof body.message === 'string' ? body.message : 'Try another name.'); return; }
        s.className = 'ec-global';
        s.innerHTML = `<p class="ecg-status">${err.status === 429 ? 'Too many tries. Give it a minute.' : "This run couldn't go on the board."}</p>`;
        return;
      }
    }
    let carried = false;
    if (carry) {
      try {
        r = await this.call('/scores/carryover', {
          run_id: carry.runId,
          player_id: this.player.id,
          name: this.player.name,
          score: carry.score,
          ms: carry.ms,
          device: carry.device,
          build: carry.build
        });
        carried = true;
        this.setCarried();
      } catch (e) {
        if (stale()) return;
        const status = e && e.status;
        // 404/405: this server doesn't take carry-overs (yet). Not an outage:
        // keep the board, and try again after a later run.
        if (status !== 404 && status !== 405) {
          const err = this.failed(e);
          if (!err) return;
          if ((err.body || {}).field === 'name') { this.ask(err.body.message || 'Try another name.'); return; }
          // Already carried, out of range, or the carry-over has closed: it
          // won't go on, so stop offering it. A busy server can retry later.
          if (status !== 429) { this.carry = null; this.setCarried(); }
        }
      }
    }
    if (stale()) return;
    if (!r) {
      s.className = 'ec-global';
      s.innerHTML = '<p class="ecg-status">Your earlier best couldn\'t go on the board this time.</p>';
      return;
    }
    track('leaderboard_submit', { rank: r.rank, best: !!r.is_best, carried });
    this.youPage = Math.ceil((r.rank || 1) / PAGE_SIZE);
    s.className = 'ec-global is-done';
    s.innerHTML = `
      <p class="ecg-rank"><span>${r.is_best === false ? 'Your best' : 'Global rank'}</span><b>#${formatScore(r.rank || 0)}</b><span>of ${formatScore(r.total || 0)}</span></p>
      ${carried ? '<p class="ecg-carry">Your best from before is on the board too.</p>' : ''}
      <p class="ecg-meta">as <b>${esc(this.player.name)}</b> <button data-rename>change</button></p>
      <button class="ecg-view" data-view>See the board ${CHEVRON}</button>`;
    s.querySelector('[data-rename]').addEventListener('click', () => { this.sound(); this.ask(); s.querySelector('input').select(); });
    s.querySelector('[data-view]').addEventListener('click', () => { this.sound(); this.open(); });
    this.tab.classList.add('is-nudge');
  }
}
