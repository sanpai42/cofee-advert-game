// Scoring. Three ways to earn, each with a built-in cost, so no single
// strategy runs away with it:
//
//   Bonks     100 each.
//   Combos    a bonk within the combo window of the last adds comboStep
//             per link (capped). Waiting for students to bunch up costs time.
//   Assists   a bonk landed with equipment (hoop, slide, see-saw) pays
//             assistFirst the first time per tool, assistRepeat after that.
//             Setting one up costs time; variety pays more than farming one.
//   Speed     on a win, perSecond for every second under par. Elapsed time
//             includes time spent on equipment, so every detour is a trade.
//
// Ties: two runs on the same score are split by finish time, kept to the
// millisecond. The best record stores both.
//
// Rough maths, for a 10-bonk win: a pure speedrun (~35 s, few combos) and a
// tool tour (all three tools, ~50 s) and a combo hunter (~45 s, three or four
// chains) all land around 2,000-2,400. The winner is whoever makes the
// smarter small calls: which tool is worth the walk, when to wait for a
// chain, when to just run.

import { CONFIG } from './config.js';

const KEY = 'cofee-bonk-best';

export class Score {
  constructor() {
    const b = readBest();
    this.best = b.score;
    this.bestMs = b.ms;
    this.reset();
  }

  reset() {
    this.total = 0;
    this.parts = { bonks: 0, combos: 0, assists: 0, speed: 0 };
    this.toolsUsed = new Set();
    this.isNewBest = false;
    this.ms = null; // finish time of a win, in milliseconds
    this.prevBest = null; // the record this run was measured against
  }

  // A bonk landed. combo: 1 for a lone bonk, 2+ inside the combo window.
  // assist: the tool's name ('hoop', 'slide', 'seesaw', 'swing') or false.
  bonk({ combo = 1, assist = false } = {}) {
    const S = CONFIG.score;
    let points = S.bonk;
    this.parts.bonks += S.bonk;
    const links = Math.min(combo, S.comboCap) - 1;
    if (links > 0) {
      const c = links * S.comboStep;
      points += c;
      this.parts.combos += c;
    }
    if (assist) {
      const tool = typeof assist === 'string' ? assist : 'tool';
      const a = this.toolsUsed.has(tool) ? S.assistRepeat : S.assistFirst;
      this.toolsUsed.add(tool);
      points += a;
      this.parts.assists += a;
    }
    this.total += points;
    return points;
  }

  // The round is over. Returns the speed bonus (0 unless won). An unranked
  // round (easy mode) still scores, but never touches the best.
  finish({ won, elapsed, ranked = true }) {
    const S = CONFIG.score;
    const speed = won ? Math.max(0, Math.round((S.par - elapsed) * S.perSecond)) : 0;
    this.parts.speed = speed;
    this.total += speed;
    this.ms = won ? Math.round(elapsed * 1000) : null;
    this.prevBest = { score: this.best, ms: this.bestMs };
    if (ranked && beats({ score: this.total, ms: this.ms }, this.prevBest)) {
      this.isNewBest = this.best > 0;
      this.best = this.total;
      this.bestMs = this.ms;
      writeBest({ score: this.best, ms: this.bestMs });
    }
    return speed;
  }
}

export function formatScore(n) {
  return Math.round(n).toLocaleString('en-US');
}

// Higher score wins; on the same score, the faster finish wins. A run with
// no finish time (a loss) never wins a tie.
export function beats(a, b) {
  if (a.score !== b.score) return a.score > b.score;
  return a.ms != null && (b.ms == null || a.ms < b.ms);
}

// 42317 -> "42.317s", 62317 -> "1:02.317".
export function formatTime(ms) {
  const m = Math.floor(ms / 60000);
  const sec = ((ms % 60000) / 1000).toFixed(3);
  return m ? `${m}:${sec.padStart(6, '0')}` : `${sec}s`;
}

// Ad webviews may block storage; the best score then lasts the session.
// Older builds stored a bare number (score only).
function readBest() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { score: 0, ms: null };
    const v = JSON.parse(raw);
    if (typeof v === 'number') return { score: v, ms: null };
    return { score: +v.score || 0, ms: Number.isFinite(v.ms) ? v.ms : null };
  } catch { return { score: 0, ms: null }; }
}
function writeBest(v) {
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ }
}
