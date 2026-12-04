/* ------------------------------------------------------------------ *
 * audio.js — synthesized cues (no asset files), speech for NSDR cues
 * ------------------------------------------------------------------ */
(function () {
  'use strict';

  const NSP = (window.NSP = window.NSP || {});
  const store = NSP.store;

  let ctx = null;
  let master = null;
  let muted = Boolean(store.get('muted', false));
  let voiceEnabled = Boolean(store.get('voice', false));
  let unlocked = false;

  function audioContext() {
    if (muted) return null;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    const c = audioContext();
    if (c && c.state === 'suspended') c.resume().catch(function () {});
  }

  /* Unlock WebAudio on the first real gesture (browser autoplay policy). */
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (eventName) {
    window.addEventListener(eventName, unlock, { once: true, passive: true });
  });

  function tone(options) {
    const c = audioContext();
    if (!c || !master) return;

    const freq = options.freq || 440;
    const dur = options.dur || 0.18;
    const type = options.type || 'sine';
    const gainValue = options.gain == null ? 0.05 : options.gain;
    const delay = options.delay || 0;
    const slide = options.slide || 0;

    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainValue, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  const cues = {
    tick: function () {
      tone({ freq: 760, dur: 0.05, type: 'triangle', gain: 0.022 });
    },
    inhale: function () {
      tone({ freq: 420, dur: 0.5, type: 'sine', gain: 0.032, slide: 220 });
    },
    exhale: function () {
      tone({ freq: 600, dur: 0.55, type: 'sine', gain: 0.028, slide: -240 });
    },
    start: function () {
      tone({ freq: 330, dur: 0.4, type: 'sine', gain: 0.04, slide: 110 });
    },
    stop: function () {
      tone({ freq: 300, dur: 0.3, type: 'sine', gain: 0.035, slide: -120 });
    },
    focus: function () {
      tone({ freq: 528, dur: 0.9, type: 'sine', gain: 0.03 });
      tone({ freq: 792, dur: 0.9, type: 'sine', gain: 0.015, delay: 0.12 });
    },
    chime: function () {
      [523.25, 659.25, 783.99].forEach(function (freq, index) {
        tone({ freq: freq, dur: 1.1, type: 'sine', gain: 0.04, delay: index * 0.14 });
      });
    },
    success: function () {
      [587.33, 739.99, 880, 1174.66].forEach(function (freq, index) {
        tone({ freq: freq, dur: 0.5, type: 'sine', gain: 0.042, delay: index * 0.09 });
      });
    },
    error: function () {
      tone({ freq: 190, dur: 0.22, type: 'triangle', gain: 0.05, slide: -70 });
    },
    rest: function () {
      tone({ freq: 396, dur: 1.8, type: 'sine', gain: 0.035 });
      tone({ freq: 264, dur: 2.2, type: 'sine', gain: 0.022, delay: 0.08 });
    },
    reward: function () {
      [659.25, 783.99, 987.77, 1318.51].forEach(function (freq, index) {
        tone({ freq: freq, dur: 0.4, type: 'triangle', gain: 0.045, delay: index * 0.07 });
      });
    },
    gong: function () {
      [174.61, 261.63, 349.23].forEach(function (freq, index) {
        tone({ freq: freq, dur: 3.4, type: 'sine', gain: 0.03 / (index + 1), delay: index * 0.05 });
      });
    },
  };

  function play(name) {
    const fn = cues[name];
    if (fn) fn();
  }

  function setMuted(value) {
    muted = Boolean(value);
    store.set('muted', muted);
    if (!muted) {
      audioContext();
      play('tick');
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function setVoice(value) {
    voiceEnabled = Boolean(value);
    store.set('voice', voiceEnabled);
    if (!voiceEnabled) cancelSpeech();
    return voiceEnabled;
  }

  function isVoiceEnabled() {
    return voiceEnabled;
  }

  function speak(text, options) {
    if (muted) return;
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
    const opts = options || {};
    if (!voiceEnabled && !opts.force) return;

    try {
      const utterance = new SpeechSynthesisUtterance(String(text));
      utterance.rate = opts.rate || 0.86;
      utterance.pitch = opts.pitch || 0.92;
      utterance.volume = opts.volume || 0.9;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /Samantha|Serena|Daniel|Google UK English Female|Microsoft (Aria|Jenny)/i.test(v.name)) ||
        voices.find((v) => /en[-_]/i.test(v.lang));
      if (preferred) utterance.voice = preferred;
      window.speechSynthesis.speak(utterance);
    } catch (_err) {
      /* speech is a bonus, never a failure */
    }
  }

  function cancelSpeech() {
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch (_err) {
      /* ignore */
    }
  }

  NSP.audio = {
    play: play,
    tone: tone,
    setMuted: setMuted,
    isMuted: isMuted,
    setVoice: setVoice,
    isVoiceEnabled: isVoiceEnabled,
    speak: speak,
    cancelSpeech: cancelSpeech,
    unlock: unlock,
  };
})();
