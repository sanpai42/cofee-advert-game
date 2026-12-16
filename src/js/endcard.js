// The payoff: CoFee's pitch, with Latte reformed (mallet retired, halo on).

import { COPY, FEATURES, LOGO_MARK_SVG, WORDMARK_SVG } from './brand.js';
import { formatTime } from './score.js';

const AUTO_ROTATE_MS = 2800;

// Latte in her cup at endcard size: LatteInMug's cup and LatteCatFace's
// paths, plus a halo, her retired mallet and the phone that replaced it.
const REFORMED_LATTE = `
<svg class="ec-latte" viewBox="0 0 120 100" aria-hidden="true">
  <defs>
    <clipPath id="ec-rim"><rect x="0" y="-12" width="40" height="27.6"/></clipPath>
  </defs>
  <ellipse cx="58" cy="90" rx="44" ry="6" fill="rgba(0,0,0,.18)"/>
  <!-- retired mallet, lying down with a little zzz -->
  <g transform="translate(78 80) rotate(-8)">
    <rect x="-24" y="-2.5" width="30" height="5" rx="2" fill="#b77b43"/>
    <rect x="6" y="-9" width="20" height="18" rx="4" fill="#f6655a"/>
    <ellipse cx="6" cy="0" rx="4" ry="10" fill="#fdf3d3"/><ellipse cx="26" cy="0" rx="4" ry="10" fill="#fdf3d3"/>
  </g>
  <text class="ec-zzz" x="104" y="64">z</text><text class="ec-zzz ec-zzz-2" x="110" y="56">z</text>
  <g transform="translate(14 10) scale(2.2)">
    <ellipse cx="20" cy="33" rx="13" ry="2" fill="hsl(151 45% 80%)"/>
    <path d="M29.2 18h1.6a3.6 3.6 0 0 1 0 7.2h-2.4" fill="none" stroke="hsl(151 55% 50%)" stroke-width="1.8"/>
    <g clip-path="url(#ec-rim)">
      <g transform="translate(6 3.2) scale(.7) translate(0 -4)">
        <path d="M7 20V12Q7 8.5 8.5 6.5L9 1.5L14.5 5Q20 3.5 25.5 5L31 1.5L31.5 6.5Q33 8.5 33 12V20Z" fill="#f5cd47" stroke="#ae9232" stroke-width="1" stroke-linejoin="round"/>
        <path d="M10.2 4L13 5.8L10.6 7.4Z" fill="#f9e08b"/><path d="M29.8 4L27 5.8L29.4 7.4Z" fill="#f9e08b"/>
        <path d="M18 5.2V7.2M20 4.9V7.6M22 5.2V7.2" stroke="#ae9232" stroke-width="1" stroke-linecap="round"/>
        <!-- content eyes: happy arcs -->
        <path d="M13.3 13.6Q15.5 10.8 17.7 13.6M22.3 13.6Q24.5 10.8 26.7 13.6" fill="none" stroke="#262626" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M19 16h2l-1 1.2z" fill="#e88a8a"/>
        <ellipse cx="12" cy="16" rx="1.8" ry="1" fill="#f6a5a0" opacity=".7"/><ellipse cx="28" cy="16" rx="1.8" ry="1" fill="#f6a5a0" opacity=".7"/>
      </g>
    </g>
    <path d="M10 15.5h20v8.5a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z" fill="hsl(151 55% 55%)"/>
    <ellipse cx="20" cy="15.5" rx="10" ry="2" fill="hsl(151 50% 45%)"/>
    <ellipse cx="20" cy="15.6" rx="8.6" ry="1.3" fill="#6b4226"/>
    <path d="M11 15.4a2.6 1.7 0 0 1 5.2 0zM23.8 15.4a2.6 1.7 0 0 1 5.2 0z" fill="#f5cd47" stroke="#ae9232" stroke-width=".6"/>
    <ellipse class="ec-halo" cx="20" cy="-1.5" rx="7" ry="1.8" fill="none" stroke="#f9e08b" stroke-width="1.2"/>
  </g>
  <!-- the phone she holds now -->
  <g class="ec-phone" transform="translate(2 34) rotate(-10)">
    <rect width="26" height="44" rx="5" fill="#262626"/>
    <rect x="2.5" y="4" width="21" height="36" rx="2.5" fill="#fff"/>
    <circle cx="13" cy="17" r="6.5" fill="#05a557"/>
    <path d="M10 17l2.2 2.2 4-4.4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="6" y="27" width="14" height="2.6" rx="1.3" fill="#b2e3cb"/>
    <rect x="8" y="32" width="10" height="2.2" rx="1.1" fill="#e6f6ee"/>
  </g>
</svg>`;

const MOCKS = {
  remind: `
    <div class="mock mock-chat">
      <div class="chat-head"><span class="chat-avatar">${LOGO_MARK_SVG}</span><span><b>CoFee Academy</b><small>WhatsApp · now</small></span></div>
      <div class="chat-bubble">
        Hi! Aarav's term fee of <b>₹2,400</b> is due on 20 Dec.
        <span class="chat-link">Pay securely in one tap</span>
        <span class="chat-meta">9:41 <i>✓✓</i></span>
      </div>
      <div class="chat-reply">Paid! Thank you 🙏</div>
    </div>`,
  pay: `
    <div class="mock mock-pay">
      <small>Amount due</small>
      <div class="pay-amt">₹2,400</div>
      <div class="pay-modes"><span class="is-on">UPI</span><span>Card</span><span>Installments</span></div>
      <div class="pay-done">✓ Paid via UPI</div>
    </div>`,
  receipt: `
    <div class="mock mock-receipt">
      <div class="rc-row"><b>Receipt #CF-1042</b><small>15 Dec</small></div>
      <div class="rc-row"><span>Term fee · Grade 4</span><span>₹2,000</span></div>
      <div class="rc-row"><span>Activity fee</span><span>₹400</span></div>
      <div class="rc-row rc-total"><b>Total</b><b>₹2,400</b></div>
      <div class="rc-stamp">PAID</div>
    </div>`,
  track: `
    <div class="mock mock-track">
      <div class="tr-head"><small>Collected this month</small><b>86%</b></div>
      <div class="tr-bars">
        <span style="--h:92%"><i>A</i></span><span style="--h:78%"><i>B</i></span><span style="--h:96%"><i>C</i></span><span style="--h:70%"><i>D</i></span><span style="--h:88%"><i>E</i></span>
      </div>
      <div class="tr-foot"><span class="dot dot-paid"></span>Paid <span class="dot dot-due"></span>Due</div>
    </div>`
};

export class Endcard {
  constructor(root, { onCta, onDemo, onReplay, onMode, onTab }) {
    this.root = root;
    this.tab = 0;
    this.timer = null;
    this.userPicked = false;
    root.innerHTML = `
      <div class="ec-scroll">
        <div class="ec-inner">
          <div class="ec-brand">${WORDMARK_SVG}</div>
          <p class="ec-result" data-result></p>
          <div class="ec-score" data-score></div>
          <div class="ec-global" data-global hidden></div>
          <div class="ec-hero">
            <div class="ec-hearts" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
            ${REFORMED_LATTE}
          </div>
          <h1 class="ec-hook">${COPY.hook}</h1>
          <p class="ec-sub">${COPY.sub}</p>
          <div class="ec-card">
            <div class="ec-tabs" role="tablist">
              ${FEATURES.map((f, i) => `<button role="tab" class="ec-tab" data-tab="${i}" aria-selected="${i === 0}">${f.tab}</button>`).join('')}
            </div>
            <div class="ec-panels">
              ${FEATURES.map((f, i) => `
                <div class="ec-panel${i === 0 ? ' is-on' : ''}" role="tabpanel" data-panel="${i}">
                  ${MOCKS[f.id]}
                  <div class="ec-copy"><b>${f.title}</b><span>${f.body}</span></div>
                </div>`).join('')}
            </div>
          </div>
          <ul class="ec-stats">
            ${COPY.stats.map(([n, l]) => `<li><b>${n}</b><span>${l}</span></li>`).join('')}
          </ul>
          <div class="ec-ctas">
            <button class="btn btn-primary" data-cta>Get CoFee</button>
            <button class="btn btn-ghost" data-demo>Book a demo</button>
          </div>
          <div class="ec-again">
            <button class="ec-replay" data-replay>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z" fill="currentColor"/></svg>
              Play again
            </button>
            <button class="ec-mode" data-mode></button>
          </div>
        </div>
      </div>`;

    this.resultEl = root.querySelector('[data-result]');
    this.scoreEl = root.querySelector('[data-score]');
    // The global board's block (leaderboard.js fills it, or leaves it hidden).
    this.globalEl = root.querySelector('[data-global]');
    this.hookEl = root.querySelector('.ec-hook');
    root.querySelector('[data-cta]').addEventListener('click', onCta);
    root.querySelector('[data-demo]').addEventListener('click', onDemo);
    root.querySelector('[data-replay]').addEventListener('click', onReplay);
    this.modeEl = root.querySelector('[data-mode]');
    this.modeEl.addEventListener('click', onMode);
    root.querySelectorAll('[data-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        this.userPicked = true;
        clearInterval(this.timer);
        this.select(Number(b.dataset.tab));
        onTab?.(FEATURES[this.tab].id);
      })
    );
  }

  select(i) {
    this.tab = i;
    this.root.querySelectorAll('[data-tab]').forEach((b, j) => b.setAttribute('aria-selected', String(i === j)));
    this.root.querySelectorAll('[data-panel]').forEach((p, j) => p.classList.toggle('is-on', i === j));
  }

  show({ won, gaveUp, bonked, total, ms = null, score = 0, best = 0, bestMs = null, prevBest = null, newBest = false, easy = false }) {
    this.resultEl.innerHTML = won
      ? `You bonked all ${total} in <b>${formatTime(ms)}</b>. CoFee collects in one tap.`
      : gaveUp
        ? `You gave up at <b>${bonked}/${total}</b>. ${COPY.timeoutHook}`
        : `You bonked <b>${bonked}/${total}</b>. ${COPY.timeoutHook}`;
    // A small scoreboard: this run, then the high score. Same score? The
    // clock decides, to the millisecond, so both rows carry their time.
    const fmt = (n) => Math.round(n).toLocaleString('en-US');
    const time = (t) => (t == null ? '' : formatTime(t));
    const tiedPrev = newBest && prevBest && prevBest.score === score && prevBest.ms != null && ms != null;
    const tag = easy ? '<p class="ec-new is-easy">EASY MODE <span>· not ranked</span></p>'
      : !newBest ? ''
      : `<p class="ec-new">NEW HIGH SCORE!${tiedPrev ? ` <span>${formatTime(prevBest.ms - ms).replace('s', '')}s faster</span>` : ''}</p>`;
    this.scoreEl.classList.toggle('is-new', newBest);
    this.scoreEl.classList.toggle('is-easy', easy);
    this.modeEl.textContent = easy ? 'Play the timed game' : 'Easy mode: no timer';
    this.scoreEl.innerHTML = `${tag}
      <p class="ec-row"><span>Score</span><b>${fmt(score)}</b><i>${time(ms)}</i></p>
      <p class="ec-row is-high"><span>High score</span><b>${fmt(best)}</b><i>${time(bestMs)}</i></p>`;
    this.root.classList.toggle('is-timeout', !won);
    this.root.querySelector('.ec-scroll').scrollTop = 0;
    this.select(0);
    this.userPicked = false;
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (!this.userPicked) this.select((this.tab + 1) % FEATURES.length);
    }, AUTO_ROTATE_MS);
    this.root.hidden = false;
    // Next frame, so the entrance transition runs.
    requestAnimationFrame(() => requestAnimationFrame(() => this.root.classList.add('is-on')));
  }

  hide() {
    clearInterval(this.timer);
    this.root.classList.remove('is-on');
    this.root.hidden = true;
  }
}
