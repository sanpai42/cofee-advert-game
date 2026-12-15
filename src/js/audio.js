// Every sound is synthesised with Web Audio: no files, nothing to load.
// Browsers only allow audio after a gesture, so unlock() is called from the
// first touch or key press.

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this.musicOn = false;
    this.nextBeat = 0;
    this.beat = 0;
    this.timer = null;
  }

  unlock() {
    if (this.ctx) {
      // iOS reports 'interrupted' after a call or an app switch.
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    // A brick-wall limiter last, so the big thunder never hard-clips.
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.12;
    comp.connect(limiter);
    limiter.connect(this.ctx.destination);
    this.comp = limiter;
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(comp);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.22;
    this.musicGain.connect(this.master);
    // A big, dark hall for the thunder: a convolver fed a decaying-noise impulse.
    this.reverb = this.ctx.createConvolver();
    // 2.2 s is plenty of hall, and the convolver runs for the whole session,
    // so a shorter impulse is real CPU saved on the audio thread. It's built
    // when the page is idle, not inside the first touch (that would stall it
    // on a slow phone); until then sounds simply play dry.
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
    idle(() => { this.reverb.buffer = this.hallImpulse(2.2); }, { timeout: 1500 });
    // Two shared seconds of white noise; each noise() plays a random slice.
    const nlen = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, nlen, this.ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;
    const verbOut = this.ctx.createGain();
    verbOut.gain.value = 0.9;
    this.reverb.connect(verbOut);
    verbOut.connect(this.master);
    // The thunder has its own, quieter bus so it can be huge without clipping.
    this.stormBus = this.ctx.createGain();
    this.stormBus.gain.value = 0.55;
    this.stormBus.connect(this.master);
    // iOS starts contexts suspended even inside a gesture on some versions.
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02);
  }

  // Pause everything while the ad isn't visible.
  suspend() { this.ctx?.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  // ---------------------------------------------------------------- primitives

  // Stereo impulse response: noise with an exponential tail, darker as it fades.
  hallImpulse(seconds) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.9 - k * 0.75); // gets duller over time
        d[i] = lp * Math.pow(1 - k, 2.4);
      }
    }
    return buf;
  }

  // Also send a node into the hall, at `amount`.
  toVerb(node, amount) {
    if (!amount || !this.reverb) return;
    const s = this.ctx.createGain();
    s.gain.value = amount;
    node.connect(s);
    s.connect(this.reverb);
  }

  tone({ freq, to, type = 'sine', dur = 0.15, vol = 0.3, attack = 0.005, at = 0, dest, verb = 0 }) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest || this.master);
    this.toVerb(g, verb);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise({ dur = 0.1, vol = 0.2, freq = 1200, q = 1, type = 'bandpass', to, at = 0, attack = 0, verb = 0 }) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true; // long rumbles wrap around the shared buffer
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    if (attack) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
    } else {
      g.gain.setValueAtTime(vol, t);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    this.toVerb(g, verb);
    src.start(t, Math.random() * 1.9);
    src.stop(t + dur + 0.02);
  }

  // Electric sizzle: sparse bursts of noise, like arcs jumping. Denser at the
  // start, thinning out as it decays.
  crackle({ dur = 0.6, vol = 0.6, at = 0, freq = 1800, density = 0.004, verb = 0.4 }) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const rate = this.ctx.sampleRate;
    const len = Math.ceil(rate * dur);
    const buf = this.ctx.createBuffer(1, len, rate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      if (Math.random() < density * (1 - k * 0.85)) {
        const burst = 20 + Math.random() * (k < 0.3 ? 400 : 140);
        const amp = (0.4 + Math.random() * 0.6) * (1 - k * 0.6);
        for (let j = 0; j < burst && i + j < len; j++) d[i + j] += (Math.random() * 2 - 1) * amp * (1 - j / burst);
      }
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    this.toVerb(g, verb);
    src.start(t);
  }

  // ---------------------------------------------------------------- effects

  // The mallet: a thump, a crack, and a rubber-toy squeak whose pitch climbs with the combo.
  bonk(combo = 1) {
    const up = 2 ** (Math.min(combo - 1, 8) / 12 * 2);
    this.tone({ freq: 160, to: 45, type: 'sine', dur: 0.22, vol: 0.9 });
    this.noise({ dur: 0.08, vol: 0.5, freq: 2400, q: 0.8 });
    this.tone({ freq: 700 * up, to: 1250 * up, type: 'square', dur: 0.09, vol: 0.12, at: 0.02 });
    this.tone({ freq: 1250 * up, to: 600 * up, type: 'square', dur: 0.12, vol: 0.1, at: 0.11 });
    // Cartoon boing
    this.tone({ freq: 220 * up, to: 520 * up, type: 'triangle', dur: 0.32, vol: 0.25, at: 0.04 });
    // ...and the fee lands in the till.
    this.kaching(combo, 0.13);
  }

  // Cash register: a mechanical "ka" (drawer clunk and rattle), then a
  // bright bell "ching" with a few coin jingles. The bell climbs a little
  // with the combo, like the till filling up.
  kaching(combo = 1, at = 0) {
    const up = 2 ** (Math.min(combo - 1, 6) / 12);
    // Ka: a low clunk plus a short metallic rattle.
    this.tone({ freq: 140, to: 90, type: 'square', dur: 0.05, vol: 0.18, at });
    this.noise({ dur: 0.05, vol: 0.35, freq: 3200, q: 3, at });
    this.noise({ dur: 0.07, vol: 0.18, freq: 5200, q: 6, at: at + 0.035 });
    // Ching: inharmonic bell partials with a long, shimmering decay.
    const bellAt = at + 0.07;
    const base = 2093 * up; // C7
    [[1, 0.22, 0.9], [2.76, 0.1, 0.6], [5.4, 0.06, 0.4], [1.5, 0.08, 0.7]].forEach(([ratio, vol, dur]) => {
      this.tone({ freq: base * ratio, type: 'sine', dur, vol, attack: 0.002, at: bellAt });
    });
    // A second, slightly detuned strike for the shimmer.
    this.tone({ freq: base * 1.006, type: 'sine', dur: 0.8, vol: 0.12, attack: 0.002, at: bellAt + 0.012 });
    // Coins jingling into the drawer.
    for (let i = 0; i < 4; i++) {
      this.tone({ freq: 3400 + Math.random() * 1800, type: 'triangle', dur: 0.07, vol: 0.05, attack: 0.002, at: bellAt + 0.09 + i * 0.045 + Math.random() * 0.02 });
    }
  }

  swing() {
    this.noise({ dur: 0.16, vol: 0.18, freq: 600, to: 2600, q: 1.4 });
  }

  miss() {
    this.noise({ dur: 0.12, vol: 0.18, freq: 300, type: 'lowpass' });
  }

  step(sand) {
    const f = sand ? 300 : 520 + Math.random() * 80;
    this.noise({ dur: 0.04, vol: sand ? 0.08 : 0.05, freq: f, q: 2 });
  }

  alert() {
    this.tone({ freq: 900, to: 1700, type: 'square', dur: 0.08, vol: 0.08 });
    this.tone({ freq: 1300, to: 2100, type: 'square', dur: 0.08, vol: 0.07, at: 0.08 });
  }

  // The divine wind-up: energy gathering, a rising whine and hiss.
  // Played while Latte digs the hammer out, so the strike lands on the beat.
  charge(dur = 0.45) {
    this.noise({ dur, vol: 0.35, freq: 300, to: 7000, q: 3, attack: dur * 0.9, verb: 0.3 });
    this.tone({ freq: 140, to: 1800, type: 'sawtooth', dur, vol: 0.08, attack: dur * 0.9, verb: 0.3 });
    this.crackle({ dur, vol: 0.25, density: 0.0015, freq: 3000, verb: 0.2 });
  }

  // Storm hammer thunder, Zeus style: an electric sizzle and a ripping tear,
  // a splitting crack, a chest-thumping boom, then thunder rolling away
  // through a huge hall.
  thunder() {
    if (!this.ready) return;
    const master = this.master;
    this.master = this.stormBus; // everything below plays through the storm bus
    try { this.thunderLayers(); } finally { this.master = master; }
  }

  // The heavens open: a small choir of angels singing "aaah" in harmony.
  // Each voice is two detuned saws with a vibrato that comes in late, all
  // shaped by one "ah" vowel (three formant filters) and bathed in the hall.
  angels(dur = 3, at = 0.15) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const end = t + dur;

    // "ah" formants for high voices
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(1, t + 0.5);   // swell in
    out.gain.setValueAtTime(1, end - 0.9);
    out.gain.exponentialRampToValueAtTime(0.0001, end);  // fade away
    out.connect(this.master);
    this.toVerb(out, 1.2);
    const formants = [[850, 7, 1], [1250, 9, 0.55], [2900, 12, 0.3]].map(([f, q, gain]) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      bp.connect(g); g.connect(out);
      return bp;
    });
    // Soften the buzz before the vowel
    const pre = ctx.createBiquadFilter();
    pre.type = 'lowpass'; pre.frequency.value = 4200;
    for (const bp of formants) pre.connect(bp);

    // D major, spread like a choir: A4, D5, F#5, A5, D6
    const notes = [69, 74, 78, 81, 86];
    notes.forEach((n, i) => {
      for (const det of [-7, 6]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = NOTE(n);
        o.detune.value = det + (Math.random() - 0.5) * 4;
        // Vibrato, arriving after the note settles
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 5 + Math.random() * 0.8;
        const depth = ctx.createGain();
        depth.gain.setValueAtTime(0, t);
        depth.gain.linearRampToValueAtTime(NOTE(n) * 0.006, t + 0.7);
        lfo.connect(depth); depth.connect(o.frequency);
        const v = ctx.createGain();
        v.gain.value = (i === notes.length - 1 ? 0.09 : 0.13);
        o.connect(v); v.connect(pre);
        o.start(t); lfo.start(t);
        o.stop(end + 0.05); lfo.stop(end + 0.05);
      }
    });
    // A faint shimmer an octave above the top voice
    this.tone({ freq: NOTE(93), type: 'sine', dur: dur * 0.8, vol: 0.045, attack: 0.6, at: at + 0.2, verb: 1 });
  }

  thunderLayers() {
    // The tear: a crackling sizzle and a sweep ripping down the spectrum
    this.crackle({ dur: 0.6, vol: 0.9, density: 0.006, verb: 0.5 });
    this.noise({ dur: 0.4, vol: 0.9, freq: 8000, to: 700, q: 1.2, verb: 0.4 });
    // Crack: two snaps
    this.noise({ dur: 0.12, vol: 1.0, freq: 2500, type: 'highpass', verb: 0.6 });
    this.noise({ dur: 0.1, vol: 0.8, freq: 1800, type: 'highpass', at: 0.05, verb: 0.5 });
    // Zap down the bolt
    this.tone({ freq: 3000, to: 60, type: 'sawtooth', dur: 0.4, vol: 0.2, verb: 0.3 });
    // Boom
    this.tone({ freq: 95, to: 26, type: 'sine', dur: 1.2, vol: 1.0, attack: 0.004, verb: 0.5 });
    this.tone({ freq: 60, to: 28, type: 'triangle', dur: 1.5, vol: 0.6, attack: 0.01, at: 0.02, verb: 0.4 });
    this.noise({ dur: 0.6, vol: 0.9, freq: 700, to: 110, type: 'lowpass', verb: 0.8 });
    // Rolling thunder: waves of rumble, each farther away
    const waves = 4;
    for (let i = 0; i < waves; i++) {
      const at = 0.18 + i * (0.32 + Math.random() * 0.22);
      this.noise({ dur: 1 + Math.random() * 0.7, vol: 0.85 * (1 - i / (waves + 1)), freq: 400 - i * 40, to: 55, type: 'lowpass', at, attack: 0.12, verb: 0.7 });
      if (i < 2) this.crackle({ dur: 0.35, vol: 0.3, density: 0.002, freq: 2200, at: at + 0.05, verb: 0.6 });
    }
  }

  // Distant sheet lightning while the storm hammer is out: a soft far rumble.
  farThunder() {
    this.noise({ dur: 1.6, vol: 0.32, freq: 260, to: 50, type: 'lowpass', attack: 0.3, verb: 0.6 });
    this.crackle({ dur: 0.3, vol: 0.12, density: 0.0015, freq: 2500, verb: 0.8 });
  }

  // A tiny, faint, cartoon kid's scream ("aiee!") when a student spots Latte.
  // A sawtooth voice through two vowel formants, pitch jumping up then
  // sagging, with a wobble. Each student has their own pitch.
  scream(voice = 0) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (now - (this.lastScream || 0) < 0.25) return; // don't stack a chorus
    this.lastScream = now;
    const t = now + 0.01;
    const base = 560 + ((voice * 3) % 5) * 65 + Math.random() * 40;
    const dur = 0.4 + Math.random() * 0.14;

    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base * 0.75, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.7, t + 0.06);
    o.frequency.linearRampToValueAtTime(base * 1.5, t + dur * 0.6);
    o.frequency.exponentialRampToValueAtTime(base * 0.85, t + dur);
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 13;
    lfoGain.gain.value = base * 0.07;
    lfo.connect(lfoGain);
    lfoGain.connect(o.frequency);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.04, t + 0.03);
    g.gain.setValueAtTime(0.04, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    // "ah" sliding to "ee": F1 drops, F2 rises.
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass'; f1.Q.value = 5;
    f1.frequency.setValueAtTime(1000, t);
    f1.frequency.linearRampToValueAtTime(450, t + dur);
    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass'; f2.Q.value = 7;
    f2.frequency.setValueAtTime(1600, t);
    f2.frequency.linearRampToValueAtTime(2700, t + dur * 0.7);
    const mix = ctx.createGain();
    mix.gain.value = 1;

    o.connect(g);
    g.connect(f1); g.connect(f2);
    f1.connect(mix); f2.connect(mix);
    mix.connect(this.master);
    o.start(t); lfo.start(t);
    o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }

  juke() {
    this.tone({ freq: 500, to: 1400, type: 'triangle', dur: 0.12, vol: 0.12 });
  }

  slide() {
    this.tone({ freq: 1500, to: 300, type: 'sine', dur: 0.6, vol: 0.14 });
  }

  huff() {
    this.noise({ dur: 0.18, vol: 0.06, freq: 900, q: 0.7 });
  }

  tick(urgent) {
    this.tone({ freq: urgent ? 1320 : 880, type: 'square', dur: 0.05, vol: urgent ? 0.1 : 0.06 });
  }

  timeUp() {
    [0, 0.18, 0.36].forEach((at, i) => this.tone({ freq: [392, 330, 262][i], type: 'sawtooth', dur: 0.22, vol: 0.12, at }));
  }

  // See-saw spring.
  boing() {
    this.tone({ freq: 160, to: 640, type: 'triangle', dur: 0.4, vol: 0.25 });
    this.tone({ freq: 640, to: 300, type: 'sine', dur: 0.3, vol: 0.1, at: 0.25 });
  }

  slurp() {
    this.noise({ dur: 0.35, vol: 0.12, freq: 700, to: 1800, q: 4 });
    this.tone({ freq: 300, to: 520, type: 'sine', dur: 0.3, vol: 0.06 });
  }

  // Dream School's bell.
  bell() {
    this.tone({ freq: 2637, type: 'sine', dur: 0.6, vol: 0.2, attack: 0.002 });
    this.tone({ freq: 2637 * 2.4, type: 'sine', dur: 0.35, vol: 0.06, attack: 0.002 });
  }

  // Quick rising steps up the ladder.
  climb() {
    [0, 0.08, 0.16, 0.24].forEach((at, i) => this.tone({ freq: 500 + i * 140, type: 'square', dur: 0.05, vol: 0.06, at }));
  }

  // Sad trombone: wah, wah, wah, waaah.
  giveUp() {
    [[392, 0], [370, 0.28], [349, 0.56]].forEach(([f, at]) => this.tone({ freq: f, to: f * 0.96, type: 'sawtooth', dur: 0.24, vol: 0.1, at }));
    this.tone({ freq: 330, to: 300, type: 'sawtooth', dur: 0.8, vol: 0.1, at: 0.84 });
  }

  tap() {
    this.tone({ freq: 660, to: 990, type: 'triangle', dur: 0.06, vol: 0.12 });
  }

  // Bright arpeggio for the CoFee reveal.
  jingle() {
    const notes = [72, 76, 79, 84, 79, 84, 88];
    notes.forEach((n, i) => {
      this.tone({ freq: NOTE(n), type: 'triangle', dur: 0.35, vol: 0.2, at: i * 0.09 });
      this.tone({ freq: NOTE(n + 12), type: 'sine', dur: 0.3, vol: 0.06, at: i * 0.09 });
    });
    this.tone({ freq: NOTE(60), type: 'sine', dur: 0.9, vol: 0.18, at: 0.54 });
    this.tone({ freq: NOTE(64), type: 'sine', dur: 0.9, vol: 0.12, at: 0.54 });
    this.tone({ freq: NOTE(67), type: 'sine', dur: 0.9, vol: 0.12, at: 0.54 });
  }

  // ---------------------------------------------------------------- music

  // A light bouncy loop, scheduled ahead in small batches.
  startMusic() {
    if (this.musicOn || !this.ctx) return;
    this.musicOn = true;
    this.beat = 0;
    this.nextBeat = this.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.schedule(), 60);
  }

  stopMusic() {
    this.musicOn = false;
    clearInterval(this.timer);
  }

  schedule() {
    if (!this.ready) return;
    const spb = 60 / 132 / 2; // eighth notes at 132 bpm
    const bass = [48, 0, 55, 0, 53, 0, 55, 52, 45, 0, 52, 0, 50, 0, 52, 55];
    const lead = [72, 0, 74, 76, 0, 79, 76, 0, 74, 0, 72, 0, 69, 72, 0, 0, 72, 0, 74, 76, 0, 79, 81, 0, 79, 76, 74, 0, 72, 0, 0, 0];
    while (this.nextBeat < this.ctx.currentTime + 0.25) {
      const at = this.nextBeat - this.ctx.currentTime;
      const b = bass[this.beat % bass.length];
      if (b) this.tone({ freq: NOTE(b), type: 'triangle', dur: spb * 1.6, vol: 0.5, at, dest: this.musicGain });
      const l = lead[this.beat % lead.length];
      if (l) this.tone({ freq: NOTE(l), type: 'square', dur: spb * 0.9, vol: 0.12, at, dest: this.musicGain });
      if (this.beat % 2 === 0) this.noise({ dur: 0.03, vol: 0.05, freq: 7000, type: 'highpass', at });
      this.nextBeat += spb;
      this.beat++;
    }
  }
}
