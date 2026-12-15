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
// Rough maths, for a 10-bonk win: a pure speedrun (~35 s, few combos) and a
// tool tour (all three tools, ~50 s) and a combo hunter (~45 s, three or four
// chains) all land around 2,000-2,400. The winner is whoever makes the
// smarter small calls: which tool is worth the walk, when to wait for a
// chain, when to just run.

import { CONFIG } from './config.js';

const KEY = 'cofee-bonk-best';

export class Score {
  constructor() {
    this.best = readBest();
    this.reset();
  }

  reset() {
    this.total = 0;
    this.parts = { bonks: 0, combos: 0, assists: 0, speed: 0 };
    this.toolsUsed = new Set();
    this.isNewBest = false;
  }

  // A bonk landed. combo: 1 for a lone bonk, 2+ inside the combo window.
  // assist: the tool's name ('hoop', 'slide', 'seesaw') or false.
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

  // The round is over. Returns the speed bonus (0 unless won).
  finish({ won, elapsed }) {
    const S = CONFIG.score;
    const speed = won ? Math.max(0, Math.round((S.par - elapsed) * S.perSecond)) : 0;
    this.parts.speed = speed;
    this.total += speed;
    if (this.total > this.best) {
      this.isNewBest = this.best > 0;
      this.best = this.total;
      writeBest(this.best);
    }
    return speed;
  }
}

export function formatScore(n) {
  return Math.round(n).toLocaleString('en-US');
}

// Ad webviews may block storage; the best score then lasts the session.
function readBest() {
  try { return +localStorage.getItem(KEY) || 0; } catch { return 0; }
}
function writeBest(v) {
  try { localStorage.setItem(KEY, String(v)); } catch { /* storage blocked */ }
}
