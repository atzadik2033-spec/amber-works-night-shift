/* Amber Works: Night Shift — procedural Web Audio (no asset files). */
(function (root) {
  'use strict';

  function Sound() {
    this.ctx = null; this.master = null; this.ambient = null; this.hiddenGain = null;
    this.noiseBuf = null; this.volume = 0.7; this.heartTimer = 0; this.clankTimer = 6;
    this.growlTimer = 0; this.ready = false; this.intense = true;
    this.stingTimer = 0; this.groanTimer = 5; this.breathTimer = 0;
  }

  Sound.prototype.init = function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(function () {}); return; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      var c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = this.volume; this.master.connect(c.destination);

      var len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      this.ambient = c.createGain(); this.ambient.gain.value = 0.55; this.ambient.connect(this.master);
      this.hiddenGain = c.createGain(); this.hiddenGain.gain.value = 1; this.hiddenGain.connect(this.master);

      var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.Q.value = 0.8;
      var ng = c.createGain(); ng.gain.value = 0.075;
      src.connect(lp); lp.connect(ng); ng.connect(this.ambient); src.start();

      [[43, 0.034], [55.5, 0.017], [64.2, 0.011]].forEach(function (o) {
        var osc = c.createOscillator(), g = c.createGain();
        osc.type = 'sine'; osc.frequency.value = o[0]; g.gain.value = o[1];
        osc.connect(g); g.connect(this.ambient); osc.start();
        var lfo = c.createOscillator(), lg = c.createGain();
        lfo.type = 'sine'; lfo.frequency.value = 0.07 + Math.random() * 0.09; lg.gain.value = o[1] * 0.45;
        lfo.connect(lg); lg.connect(g.gain); lfo.start();
      }, this);
      this.ready = true;
    } catch (e) { this.ctx = null; this.ready = false; }
  };

  Sound.prototype.setVolume = function (v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
  };
  Sound.prototype.setIntense = function (on) { this.intense = !!on; };

  Sound.prototype._env = function (gainNode, t0, attack, hold, release, peak) {
    var g = gainNode.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.setValueAtTime(Math.max(0.0002, peak), t0 + attack + hold);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release);
  };
  Sound.prototype.tone = function (type, freq, dur, peak, opts) {
    if (!this.ctx) return;
    opts = opts || {};
    var c = this.ctx, t0 = c.currentTime + (opts.delay || 0);
    var osc = c.createOscillator(), g = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + dur);
    if (opts.vibRate) {
      var lfo = c.createOscillator(), lg = c.createGain();
      lfo.type = 'sine'; lfo.frequency.value = opts.vibRate; lg.gain.value = opts.vibDepth || 40;
      lfo.connect(lg); lg.connect(osc.frequency);
      lfo.start(t0); lfo.stop(t0 + dur + 0.08);
    }
    g.gain.value = 0.0001;
    this._env(g, t0, opts.attack || 0.008, Math.max(0.01, dur * 0.25), dur * 0.75, peak);
    var out = g;
    if (opts.lowpass) {
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.lowpass; f.Q.value = opts.q || 1;
      g.connect(f); out = f;
    }
    osc.connect(g);
    if (opts.pan && c.createStereoPanner) {
      var pn = c.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, opts.pan));
      out.connect(pn); pn.connect(opts.dest || this.master);
    } else out.connect(opts.dest || this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.08);
  };
  Sound.prototype.noise = function (dur, peak, opts) {
    if (!this.ctx || !this.noiseBuf) return;
    opts = opts || {};
    var c = this.ctx, t0 = c.currentTime + (opts.delay || 0);
    var src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    src.playbackRate.value = opts.rate || 1;
    var f = c.createBiquadFilter(); f.type = opts.type || 'bandpass';
    f.frequency.setValueAtTime(opts.freq || 800, t0); f.Q.value = opts.q || 0.9;
    if (opts.toFreq) f.frequency.exponentialRampToValueAtTime(opts.toFreq, t0 + dur);
    var g = c.createGain(); g.gain.value = 0.0001;
    this._env(g, t0, opts.attack || 0.006, Math.max(0.01, dur * 0.3), dur * 0.7, peak);
    src.connect(f); f.connect(g);
    if (opts.pan && c.createStereoPanner) {
      var p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      g.connect(p); p.connect(opts.dest || this.master);
    } else g.connect(opts.dest || this.master);
    src.start(t0, Math.random() * 2); src.stop(t0 + dur + 0.08);
  };

  Sound.prototype.click = function () { this.tone('triangle', 540, 0.05, 0.07, { to: 680 }); };
  Sound.prototype.select = function () { this.tone('sine', 760, 0.055, 0.06); };
  Sound.prototype.solve = function () {
    this.tone('triangle', 520, 0.1, 0.1); this.tone('triangle', 780, 0.14, 0.1, { delay: 0.085 });
    this.tone('sine', 1040, 0.2, 0.07, { delay: 0.17 });
  };
  Sound.prototype.error = function () {
    this.tone('sawtooth', 150, 0.16, 0.13, { to: 96, lowpass: 700 });
    this.tone('square', 110, 0.14, 0.06, { delay: 0.1, lowpass: 600 });
  };
  Sound.prototype.unlock = function () {
    this.noise(0.14, 0.16, { freq: 220, type: 'lowpass' });
    this.tone('triangle', 392, 0.22, 0.11, { to: 523 }); this.tone('triangle', 523, 0.3, 0.11, { delay: 0.2, to: 784 });
    this.tone('sine', 1046, 0.5, 0.06, { delay: 0.42 });
  };
  Sound.prototype.alarm = function () {
    for (var i = 0; i < 4; i++) {
      this.tone('square', i % 2 ? 466 : 622, 0.2, 0.055, { delay: i * 0.22, lowpass: 1400 });
    }
  };
  Sound.prototype.door = function () {
    this.noise(0.45, 0.22, { freq: 160, type: 'lowpass', toFreq: 60 });
    this.tone('sawtooth', 74, 0.5, 0.12, { to: 42, lowpass: 280 });
  };
  Sound.prototype.step = function (running) {
    this.noise(0.075, running ? 0.13 : 0.075, { freq: running ? 540 : 390, q: 0.8, rate: 0.8 + Math.random() * 0.3 });
    this.tone('sine', running ? 82 : 68, 0.085, running ? 0.13 : 0.075, { to: 42 });
  };
  Sound.prototype.monsterStep = function (dist, pan) {
    var v = Math.max(0, 1 - dist / 16) * 0.22;
    if (v < 0.012) return;
    this.noise(0.14, v, { freq: 135, type: 'lowpass', pan: pan, rate: 0.55 });
    this.tone('sine', 54, 0.18, v * 0.7, { to: 33 });
  };
  Sound.prototype.heart = function (intensity) {
    var p = 0.26 + intensity * 0.3;
    this.tone('sine', 74, 0.12, p, { to: 42, lowpass: 240 });
    this.tone('triangle', 112, 0.09, p * 0.32, { to: 58, lowpass: 320 });
    this.tone('sine', 63, 0.11, p * 0.76, { to: 38, delay: 0.17, lowpass: 200 });
  };
  Sound.prototype.growl = function (dist, pan, chasing) {
    var v = Math.max(0, 1 - dist / 20); if (v < 0.03) return;
    var c = this.ctx; if (!c) return;
    var t0 = c.currentTime, g = c.createGain(), f = c.createBiquadFilter(), osc = c.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(54 + Math.random() * 12, t0);
    osc.frequency.linearRampToValueAtTime(36, t0 + 1.1);
    f.type = 'lowpass'; f.frequency.value = chasing ? 420 : 260; f.Q.value = 1.6;
    g.gain.value = 0.0001;
    this._env(g, t0, 0.14, 0.45, 0.6, (chasing ? 0.28 : 0.12) * v);
    osc.connect(f); f.connect(g);
    if (c.createStereoPanner) {
      var pn = c.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(pn); pn.connect(this.hiddenGain);
    } else g.connect(this.hiddenGain);
    osc.start(t0); osc.stop(t0 + 1.3);
    this.noise(0.9, 0.07 * v, { freq: 190, type: 'bandpass', q: 2.2, pan: pan, attack: 0.2 });
  };
  Sound.prototype.whisper = function (pan) {
    this.noise(0.7, 0.035, { freq: 1400, toFreq: 640, type: 'bandpass', q: 4, pan: pan, attack: 0.25 });
  };
  // Somewhere out in the plant a worker is caught: a panicked scream that cuts off, then wet crunching.
  Sound.prototype.scream = function (pan, vol) {
    var v = vol == null ? 0.3 : vol;
    pan = pan || 0;
    var w = 0.9 + Math.random() * 0.25;   // slight pitch variance between victims
    this.tone('sawtooth', 320 * w, 0.3, v, { to: 590 * w, delay: 0.02, lowpass: 1500, q: 3, attack: 0.06, pan: pan });
    this.tone('triangle', 500 * w, 0.24, v * 0.85, { to: 760 * w, delay: 0.12, attack: 0.05, pan: pan * 0.7 });
    this.tone('square', 640 * w, 0.3, v * 0.3, { to: 900 * w, delay: 0.05, lowpass: 1700, pan: pan });
    // the scream stops abruptly, then something heavy and wet on the floor
    this.noise(0.22, v * 1.5, { freq: 1100, toFreq: 190, type: 'bandpass', q: 0.9, delay: 0.42, pan: pan });
    this.tone('sine', 92, 0.28, v * 1.1, { to: 30, delay: 0.42, lowpass: 360, pan: pan });
    this.noise(0.34, v * 0.8, { freq: 430, toFreq: 95, type: 'bandpass', q: 2.4, delay: 0.68, pan: pan });
    this.noise(0.5, v * 0.5, { freq: 520, type: 'bandpass', q: 2.8, delay: 0.98, pan: pan, attack: 0.08 });
  };
  Sound.prototype.clank = function (pan, vol) {
    var v = vol == null ? 0.045 : vol, f = 90 + Math.random() * 320;
    this.tone('triangle', f, 0.5, v, { to: f * 0.62, lowpass: 1600, pan: pan });
    this.noise(0.16, v * 0.9, { freq: f * 2.4, type: 'bandpass', q: 7, pan: pan });
  };
  Sound.prototype.hit = function () {
    this.noise(0.32, 0.46, { freq: 300, type: 'lowpass', toFreq: 70 });
    this.tone('sawtooth', 130, 0.55, 0.28, { to: 34, lowpass: 800 });
    this.tone('square', 62, 0.7, 0.18, { to: 28, lowpass: 240 });
    if (this.intense) this.noise(0.55, 0.3, { freq: 1800, toFreq: 350, q: 2.5, attack: 0.01 });
  };
  // The roar it lets out the instant it sees you and again and again while it is chasing.
  Sound.prototype.sting = function (pan) {
    pan = pan || 0;
    this.stingTimer = 1.25 + Math.random() * 0.95;
    var w = 0.94 + Math.random() * 0.14;
    // A huge chesty roar: low detuned growls fluttering with rough guttural vibrato.
    this.tone('sawtooth', 96 * w, 1.9, 0.42, { to: 50 * w, lowpass: 720, q: 3, attack: 0.02, pan: pan, vibRate: 26, vibDepth: 12 });
    this.tone('sawtooth', 215 * w, 1.75, 0.4, { to: 120 * w, lowpass: 1800, q: 5, attack: 0.018, pan: pan, vibRate: 24, vibDepth: 38 });
    this.tone('sawtooth', 242 * w, 1.65, 0.32, { to: 135 * w, lowpass: 1900, q: 4, attack: 0.02, pan: pan * 0.8, delay: 0.03, vibRate: 28, vibDepth: 44 });
    // A ragged, still-angry edge cutting through the roar without turning shrill.
    this.tone('sawtooth', 540 * w, 1.4, 0.22, { to: 330 * w, lowpass: 2800, q: 4, attack: 0.012, pan: pan, delay: 0.04, vibRate: 19, vibDepth: 55 });
    this.tone('square', 760 * w, 0.95, 0.13, { to: 430 * w, lowpass: 3000, attack: 0.01, pan: pan * 0.6, delay: 0.06 });
    // Wet, throaty breath blasting through the open jaws.
    this.noise(1.6, 0.36, { freq: 1000, toFreq: 360, type: 'bandpass', q: 1.5, attack: 0.015, pan: pan });
    this.noise(0.85, 0.2, { freq: 1900, toFreq: 600, type: 'bandpass', q: 2, attack: 0.02, delay: 0.4, pan: pan });
  };
  // Far-off metal stress: something huge moving in the dark somewhere in the building.
  Sound.prototype.groan = function (pan) {
    var f = 42 + Math.random() * 26;
    this.tone('sawtooth', f, 2.6, 0.05, { to: f * 0.72, lowpass: 190, attack: 0.7, pan: pan });
    this.noise(1.8, 0.03, { freq: 240, toFreq: 120, type: 'bandpass', q: 5, pan: pan, attack: 0.5 });
  };
  // Heavy wet breathing when it is close and has not spotted you yet.
  Sound.prototype.breath = function (dist, pan) {
    var v = Math.max(0, 1 - dist / 6) * 0.16;
    if (v < 0.01) return;
    this.noise(1.1, v, { freq: 520, toFreq: 300, type: 'bandpass', q: 1.4, pan: pan, attack: 0.45 });
    this.noise(0.9, v * 0.7, { freq: 340, toFreq: 200, type: 'bandpass', q: 1.6, pan: pan, attack: 0.3, delay: 1.15 });
  };
  Sound.prototype.jumpscare = function () {
    this.noise(0.65, 0.55, { freq: 2400, toFreq: 180, q: 1.1 });
    this.tone('sawtooth', 340, 0.65, 0.36, { to: 36, lowpass: 1200 });
    this.tone('square', 1800, 0.25, 0.08, { to: 70 });
  };
  // Jaws slamming shut on you: a wet, heavy crunch (delay in seconds).
  Sound.prototype.crunch = function (delay) {
    this.noise(0.24, 0.55, { freq: 1100, toFreq: 200, type: 'bandpass', q: 0.7, attack: 0.004, delay: delay || 0 });
    this.tone('square', 96, 0.34, 0.36, { to: 30, lowpass: 420, delay: delay || 0 });
    this.noise(0.5, 0.2, { freq: 480, toFreq: 120, q: 2.4, delay: (delay || 0) + 0.05 });
  };
  // The wet swallow as the screen goes dark.
  Sound.prototype.gulp = function (delay) {
    delay = delay || 0;
    this.tone('sine', 240, 0.55, 0.3, { to: 44, lowpass: 320, attack: 0.06, delay: delay });
    this.noise(0.42, 0.2, { freq: 340, toFreq: 88, type: 'bandpass', q: 3, attack: 0.08, delay: delay + 0.1 });
    this.noise(0.3, 0.14, { freq: 160, toFreq: 60, type: 'bandpass', q: 2, attack: 0.02, delay: delay + 0.42 });
  };
  Sound.prototype.win = function () {
    [392, 523, 659, 784, 1046].forEach(function (f, i) { this.tone('triangle', f, 0.6, 0.11, { delay: i * 0.16 }); }, this);
    this.noise(2.2, 0.06, { freq: 200, type: 'lowpass', attack: 0.8 });
  };

  // Per-frame audio state; called from the game loop.
  Sound.prototype.tick = function (dt, state) {
    if (!this.ctx) return;
    var c = this.ctx;
    if (this.hiddenGain) this.hiddenGain.gain.setTargetAtTime(state.hidden ? 0.38 : 1, c.currentTime, 0.15);
    if (state.paused) { this.heartTimer = 0; return; }
    var threat = Math.max(0, Math.min(1, state.threat || 0));
    this.heartTimer -= dt;
    if ((state.chasing || threat > 0.08) && this.heartTimer <= 0) {
      var hInt = state.chasing ? Math.max(0.65, threat) : threat;
      this.heart(hInt);
      this.heartTimer = state.chasing ? 0.72 - 0.2 * hInt : 1.05 - threat * 0.62;
    }
    this.growlTimer -= dt;
    if (state.monsterDist < 18 && state.monsterVisible && this.growlTimer <= 0) {
      this.growl(state.monsterDist, state.monsterPan || 0, state.chasing);
      this.growlTimer = state.chasing ? 1.5 + Math.random() * 1.2 : 4 + Math.random() * 4;
    }
    this.clankTimer -= dt;
    if (this.clankTimer <= 0) {
      this.clank(Math.random() * 1.8 - 0.9, 0.022 + Math.random() * 0.035);
      this.clankTimer = 5 + Math.random() * 11;
    }
    this.stingTimer -= dt;
    if (state.chasing && this.stingTimer <= 0) { this.sting(state.monsterPan || 0); }
    this.groanTimer -= dt;
    if (this.groanTimer <= 0) { this.groan(Math.random() * 1.8 - 0.9); this.groanTimer = 9 + Math.random() * 14; }
    this.breathTimer -= dt;
    if (state.monsterDist < 5.5 && !state.chasing && this.breathTimer <= 0) {
      this.breath(state.monsterDist, state.monsterPan || 0); this.breathTimer = 1.8 + Math.random() * 1.2;
    }
  };

  root.Sound = Sound;
  if (typeof module !== 'undefined' && module.exports) module.exports = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
