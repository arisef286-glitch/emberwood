/* Emberwood — procedural chiptune sound effects and ambient music.
   No audio files: everything is synthesised with the Web Audio API. */
(function (root) {
  'use strict';

  let ctx = null;
  let master = null;
  let sfxBus = null;
  let musicBus = null;
  let noiseBuffer = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;
  let nextNoteTime = 0;
  let musicPaused = false;
  let musicIntensity = 1;

  const MUSIC_VOLUME = 0.5;
  const CHORDS = [
    [45, 52, 57, 60, 64], // Am
    [41, 48, 53, 57, 60], // F
    [48, 55, 60, 64, 67], // C
    [43, 50, 55, 59, 62]  // G
  ];
  const ARP = [0, 2, 1, 3, 2, 4, 3, 2, 0, 2, 4, 3, 2, 1, 3, 2];
  const STEP_LEN = 0.26;

  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function ensure() {
    if (ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.65;
      master.connect(ctx.destination);

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.9;
      sfxBus.connect(master);

      musicBus = ctx.createGain();
      musicBus.gain.value = 0.0;
      musicBus.connect(master);

      const len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (err) {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(function () {});
    return c;
  }

  function tone(opts) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + (opts.delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = opts.type || 'square';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t0 + opts.dur);
    }
    const vol = opts.vol == null ? 0.05 : opts.vol;
    const attack = opts.attack == null ? 0.005 : opts.attack;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    let node = osc;
    if (opts.lowpass) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(opts.lowpass, t0);
      node.connect(f);
      node = f;
    }
    node.connect(gain);
    gain.connect(opts.bus || sfxBus);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.03);
  }

  function noise(opts) {
    const c = ensure();
    if (!c || muted || !noiseBuffer) return;
    const t0 = c.currentTime + (opts.delay || 0);
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = c.createBiquadFilter();
    filter.type = opts.filterType || 'lowpass';
    filter.frequency.setValueAtTime(opts.freq || 1200, t0);
    if (opts.freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t0 + opts.dur);
    filter.Q.value = opts.q || 0.8;
    const gain = c.createGain();
    const vol = opts.vol == null ? 0.05 : opts.vol;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + (opts.attack || 0.006));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(opts.bus || sfxBus);
    src.start(t0);
    src.stop(t0 + opts.dur + 0.03);
  }

  const SOUNDS = {
    click: function () {
      tone({ type: 'square', freq: 520, freqEnd: 380, dur: 0.06, vol: 0.04 });
    },
    hover: function () {
      tone({ type: 'triangle', freq: 740, dur: 0.035, vol: 0.022 });
    },
    shoot: function () {
      const f = 620 + Math.random() * 160;
      tone({ type: 'square', freq: f, freqEnd: f * 0.45, dur: 0.085, vol: 0.028 });
      noise({ freq: 3000, freqEnd: 900, dur: 0.05, vol: 0.016, filterType: 'bandpass', q: 1.5 });
    },
    hit: function () {
      const f = 150 + Math.random() * 50;
      tone({ type: 'square', freq: f, freqEnd: 75, dur: 0.07, vol: 0.035 });
      noise({ freq: 1800, freqEnd: 500, dur: 0.05, vol: 0.025 });
    },
    crit: function () {
      tone({ type: 'square', freq: 880, freqEnd: 1320, dur: 0.08, vol: 0.04 });
      noise({ freq: 4000, freqEnd: 900, dur: 0.06, vol: 0.03 });
    },
    kill: function () {
      tone({ type: 'triangle', freq: 320, freqEnd: 90, dur: 0.16, vol: 0.05 });
      noise({ freq: 1000, freqEnd: 200, dur: 0.14, vol: 0.04 });
    },
    bossDie: function () {
      tone({ type: 'sawtooth', freq: 160, freqEnd: 36, dur: 0.8, vol: 0.08, lowpass: 600 });
      noise({ freq: 900, freqEnd: 80, dur: 0.8, vol: 0.08 });
      [523, 659, 784, 1047].forEach(function (f, i) {
        tone({ type: 'triangle', freq: f, dur: 0.22, vol: 0.05, delay: 0.25 + i * 0.09 });
      });
    },
    pickup: function (pitch) {
      const p = pitch || 1;
      tone({ type: 'sine', freq: 760 * p, freqEnd: 1140 * p, dur: 0.07, vol: 0.03, attack: 0.002 });
    },
    heal: function () {
      [523, 659, 784].forEach(function (f, i) {
        tone({ type: 'sine', freq: f, dur: 0.18, vol: 0.05, delay: i * 0.07 });
      });
    },
    hurt: function () {
      tone({ type: 'sawtooth', freq: 240, freqEnd: 62, dur: 0.28, vol: 0.09, lowpass: 900 });
      noise({ freq: 700, freqEnd: 150, dur: 0.2, vol: 0.07 });
    },
    dash: function () {
      noise({ freq: 500, freqEnd: 2600, dur: 0.14, vol: 0.055, filterType: 'bandpass', q: 0.7 });
      tone({ type: 'triangle', freq: 240, freqEnd: 520, dur: 0.12, vol: 0.025 });
    },
    levelup: function () {
      [392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        tone({ type: 'triangle', freq: f, dur: 0.24, vol: 0.075, delay: i * 0.085 });
        tone({ type: 'square', freq: f * 2, dur: 0.12, vol: 0.015, delay: i * 0.085 });
      });
    },
    choose: function () {
      [523.25, 783.99].forEach(function (f, i) {
        tone({ type: 'triangle', freq: f, dur: 0.16, vol: 0.06, delay: i * 0.06 });
      });
    },
    boss: function () {
      tone({ type: 'sawtooth', freq: 82, freqEnd: 41, dur: 1.3, vol: 0.12, lowpass: 420, attack: 0.08 });
      tone({ type: 'square', freq: 61, freqEnd: 36, dur: 1.2, vol: 0.05, lowpass: 300, attack: 0.1 });
      noise({ freq: 300, freqEnd: 90, dur: 1.2, vol: 0.07, attack: 0.12 });
    },
    charge: function () {
      tone({ type: 'sawtooth', freq: 110, freqEnd: 70, dur: 0.6, vol: 0.05, lowpass: 500 });
    },
    roar: function () {
      tone({ type: 'square', freq: 180, freqEnd: 95, dur: 0.3, vol: 0.04, lowpass: 700 });
    },
    campfire: function () {
      noise({ freq: 1400, freqEnd: 500, dur: 0.35, vol: 0.045, filterType: 'bandpass', q: 0.7 });
      [440, 554.37, 659.25].forEach(function (f, i) {
        tone({ type: 'sine', freq: f, dur: 0.35, vol: 0.045, delay: i * 0.08 });
      });
    },
    wave: function () {
      tone({ type: 'triangle', freq: 220, freqEnd: 329.63, dur: 0.5, vol: 0.055, delay: 0.02 });
      tone({ type: 'triangle', freq: 329.63, freqEnd: 440, dur: 0.5, vol: 0.045, delay: 0.22 });
    },
    dawn: function () {
      [261.63, 329.63, 392, 523.25, 659.25, 783.99].forEach(function (f, i) {
        tone({ type: 'triangle', freq: f, dur: 0.9, vol: 0.06, delay: i * 0.12 });
      });
    },
    victory: function () {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
      notes.forEach(function (f, i) {
        tone({ type: 'triangle', freq: f, dur: 0.5, vol: 0.075, delay: i * 0.13 });
        tone({ type: 'square', freq: f / 2, dur: 0.3, vol: 0.022, delay: i * 0.13, lowpass: 1200 });
      });
      [523.25, 659.25, 783.99].forEach(function (f) {
        tone({ type: 'sine', freq: f, dur: 1.4, vol: 0.055, delay: 0.95 });
      });
    },
    gameover: function () {
      [392, 329.63, 261.63, 196, 130.81].forEach(function (f, i) {
        tone({ type: 'triangle', freq: f, dur: 0.55, vol: 0.075, delay: i * 0.2 });
        tone({ type: 'square', freq: f / 2, dur: 0.4, vol: 0.02, delay: i * 0.2, lowpass: 500 });
      });
    }
  };

  function play(name, arg) {
    const c = ensure();
    if (!c || muted) return;
    if (c.state === 'suspended') c.resume().catch(function () {});
    const fn = SOUNDS[name];
    if (fn) {
      try { fn(arg); } catch (err) { /* audio should never break gameplay */ }
    }
  }

  function scheduleStep(step, time) {
    const c = ctx;
    if (!c || !musicBus) return;
    const bar = Math.floor(step / 16) % CHORDS.length;
    const chord = CHORDS[bar];
    const idx = step % 16;
    const arpNote = chord[ARP[idx]];
    const baseVol = musicPaused ? 0 : 1;

    function pluck(midi, when, dur, vol, type) {
      const osc = c.createOscillator();
      const g = c.createGain();
      const f = c.createBiquadFilter();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), when);
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1500, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol, when + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(f); f.connect(g); g.connect(musicBus);
      osc.start(when); osc.stop(when + dur + 0.03);
    }

    if (baseVol > 0) {
      pluck(arpNote, time, 0.26, 0.045 * baseVol, 'triangle');
      if (idx % 4 === 0) {
        pluck(chord[0] - 12, time, 1.1, 0.085 * baseVol, 'sine');
        pluck(chord[0] - 24, time, 1.2, 0.05 * baseVol, 'triangle');
      }
      if (idx % 8 === 4) pluck(chord[2] - 12, time, 0.55, 0.035 * baseVol, 'sine');
      if (musicIntensity >= 2 && idx % 2 === 0) {
        // Soft pulse when the night grows dangerous.
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(92, time);
        o.frequency.exponentialRampToValueAtTime(42, time + 0.12);
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(0.075 * baseVol, time + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
        o.connect(g); g.connect(musicBus);
        o.start(time); o.stop(time + 0.2);
      }
      if (idx % 4 === 2) {
        // Faint shaker.
        const src = c.createBufferSource();
        src.buffer = noiseBuffer;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 5200;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(0.016 * baseVol, time + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
        src.connect(hp); hp.connect(g); g.connect(musicBus);
        src.start(time); src.stop(time + 0.08);
      }
    }
  }

  function musicTick() {
    if (!ctx || !musicBus) return;
    if (ctx.state !== 'running') return;
    if (nextNoteTime < ctx.currentTime - 0.3) nextNoteTime = ctx.currentTime + 0.05;
    while (nextNoteTime < ctx.currentTime + 0.18) {
      scheduleStep(musicStep, nextNoteTime);
      nextNoteTime += STEP_LEN;
      musicStep = (musicStep + 1) % 64;
    }
  }

  function startMusic() {
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(function () {});
    if (musicBus) {
      musicBus.gain.cancelScheduledValues(c.currentTime);
      musicBus.gain.setValueAtTime(0.9, c.currentTime);
    }
    musicPaused = false;
    if (!musicTimer) {
      musicStep = 0;
      nextNoteTime = c.currentTime + 0.1;
      musicTimer = root.setInterval(musicTick, 60);
    }
  }

  function stopMusic() {
    if (musicBus && ctx) {
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setTargetAtTime(0.0, ctx.currentTime, 0.25);
    }
    if (musicTimer) {
      root.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function setMusicPaused(paused) {
    musicPaused = !!paused;
    if (!ctx || !musicBus) return;
    if (!paused) musicBus.gain.setTargetAtTime(0.9, ctx.currentTime, 0.08);
  }

  function setIntensity(level) {
    musicIntensity = level;
  }

  function setMuted(value) {
    muted = !!value;
    if (master && ctx) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(muted ? 0 : 0.65, ctx.currentTime, 0.03);
    }
  }

  function isMuted() { return muted; }
  function isReady() { return !!ctx; }

  root.Emberwood = root.Emberwood || {};
  root.Emberwood.SFX = {
    unlock: unlock, play: play, startMusic: startMusic, stopMusic: stopMusic,
    setMusicPaused: setMusicPaused, setIntensity: setIntensity,
    setMuted: setMuted, isMuted: isMuted, isReady: isReady
  };
})(typeof window !== 'undefined' ? window : globalThis);
