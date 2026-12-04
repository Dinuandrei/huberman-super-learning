/* ------------------------------------------------------------------ *
 * core.js — tiny DOM + timing + persistence toolkit for the protocol
 * Exposed as window.NSP (classic script, no build step required).
 * ------------------------------------------------------------------ */
(function () {
  'use strict';

  const NSP = (window.NSP = window.NSP || {});

  /* ----------------------------- DOM ----------------------------- */

  function h(tag, attrs, ...children) {
    const node = document.createElement(tag);

    if (attrs && (typeof attrs !== 'object' || attrs instanceof Node)) {
      children.unshift(attrs);
      attrs = null;
    }

    if (attrs && typeof attrs === 'object') {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === undefined || value === null || value === false) continue;

        if (key === 'class' || key === 'className') {
          node.className = value;
        } else if (key === 'text') {
          node.textContent = String(value);
        } else if (key === 'html') {
          node.innerHTML = value;
        } else if (key === 'style' && typeof value === 'object') {
          for (const [prop, val] of Object.entries(value)) {
            if (prop.startsWith('--')) node.style.setProperty(prop, String(val));
            else node.style[prop] = val;
          }
        } else if (key === 'dataset' && typeof value === 'object') {
          for (const [prop, val] of Object.entries(value)) node.dataset[prop] = String(val);
        } else if (key.startsWith('on') && typeof value === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (key === 'ref' && typeof value === 'function') {
          value(node);
        } else {
          node.setAttribute(key, value === true ? '' : String(value));
        }
      }
    }

    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }

    return node;
  }

  function qs(selector, root) {
    return (root || document).querySelector(selector);
  }

  function qsa(selector, root) {
    return Array.from((root || document).querySelectorAll(selector));
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  /* --------------------------- numbers --------------------------- */

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (items) => items[Math.floor(Math.random() * items.length)];

  function fmt(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
  }

  function fmtLong(seconds) {
    const total = Math.max(0, Math.round(seconds));
    if (total < 60) return `${total}s`;
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return secs ? `${mins}m ${secs}s` : `${mins}m`;
  }

  function fmtHours(hours) {
    const whole = Math.floor(hours);
    const mins = Math.round((hours - whole) * 60);
    return `${whole}h ${String(mins).padStart(2, '0')}m`;
  }

  /* --------------------------- storage --------------------------- */

  const PREFIX = 'nsp.v2.';

  const store = {
    get(key, fallback) {
      try {
        const raw = window.localStorage.getItem(PREFIX + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (_err) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch (_err) {
        /* private mode — non-fatal */
      }
      return value;
    },
    remove(key) {
      try {
        window.localStorage.removeItem(PREFIX + key);
      } catch (_err) {
        /* non-fatal */
      }
    },
  };

  function dateKey(date) {
    const d = date instanceof Date ? date : new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /* -------------------------- timing ----------------------------- */

  class Countdown {
    constructor(options) {
      this.duration = Math.max(0, Number(options.duration) || 0);
      this.remaining = this.duration;
      this.interval = options.interval || 100;
      this.onTick = options.onTick || function () {};
      this.onDone = options.onDone || function () {};
      this.running = false;
      this.finished = false;
      this._timer = null;
      this._endAt = 0;
    }

    start() {
      if (this.running || this.finished) return;
      this.running = true;
      this._endAt = Date.now() + this.remaining * 1000;
      this._tick();
      this._timer = window.setInterval(() => this._tick(), this.interval);
    }

    _tick() {
      this.remaining = Math.max(0, (this._endAt - Date.now()) / 1000);
      this.onTick(this.remaining, this.duration - this.remaining);
      if (this.remaining <= 0) {
        this._stopTimer();
        this.running = false;
        this.finished = true;
        this.onDone();
      }
    }

    pause() {
      if (!this.running) return;
      this.remaining = Math.max(0, (this._endAt - Date.now()) / 1000);
      this._stopTimer();
      this.running = false;
      this.onTick(this.remaining, this.duration - this.remaining);
    }

    resume() {
      if (this.running || this.finished || this.remaining <= 0) return;
      this.start();
    }

    stop() {
      this._stopTimer();
      this.running = false;
    }

    reset(duration) {
      this.stop();
      this.finished = false;
      this.duration = Math.max(0, Number(duration ?? this.duration) || 0);
      this.remaining = this.duration;
      this.onTick(this.remaining, 0);
    }

    _stopTimer() {
      if (this._timer !== null) {
        window.clearInterval(this._timer);
        this._timer = null;
      }
    }

    destroy() {
      this._stopTimer();
      this.running = false;
    }
  }

  class Stopwatch {
    constructor(options) {
      this.interval = (options && options.interval) || 200;
      this.onTick = (options && options.onTick) || function () {};
      this.elapsed = 0;
      this.running = false;
      this._timer = null;
      this._startAt = 0;
    }

    start() {
      if (this.running) return;
      this.running = true;
      this._startAt = Date.now() - this.elapsed * 1000;
      this._timer = window.setInterval(() => this._tick(), this.interval);
      this._tick();
    }

    _tick() {
      this.elapsed = (Date.now() - this._startAt) / 1000;
      this.onTick(this.elapsed);
    }

    pause() {
      if (!this.running) return;
      this.elapsed = (Date.now() - this._startAt) / 1000;
      this.stop();
    }

    resume() {
      this.start();
    }

    stop() {
      if (this._timer !== null) {
        window.clearInterval(this._timer);
        this._timer = null;
      }
      this.running = false;
    }

    reset() {
      this.stop();
      this.elapsed = 0;
      this.onTick(0);
    }

    destroy() {
      this.stop();
    }
  }

  function sleep(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  /* ---------------------------- ring ----------------------------- */

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const RING_RADIUS = 45;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  function createRing(options) {
    const opts = options || {};
    const wrap = h('div', { class: 'ring ' + (opts.class || '') });
    wrap.style.setProperty('--ring-size', 'min(' + (opts.size || 260) + 'px, 72vw)');
    wrap.style.setProperty('--ring-stroke', String(opts.stroke || 1.6));

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('ring-svg');

    const track = document.createElementNS(SVG_NS, 'circle');
    track.setAttribute('cx', '50');
    track.setAttribute('cy', '50');
    track.setAttribute('r', String(RING_RADIUS));
    track.classList.add('ring-track');

    const progress = document.createElementNS(SVG_NS, 'circle');
    progress.setAttribute('cx', '50');
    progress.setAttribute('cy', '50');
    progress.setAttribute('r', String(RING_RADIUS));
    progress.classList.add('ring-progress');
    progress.setAttribute('stroke-dasharray', String(RING_CIRCUMFERENCE));
    progress.setAttribute('stroke-dashoffset', String(RING_CIRCUMFERENCE));
    progress.setAttribute('transform', 'rotate(-90 50 50)');

    const glow = document.createElementNS(SVG_NS, 'circle');
    glow.setAttribute('cx', '50');
    glow.setAttribute('cy', '50');
    glow.setAttribute('r', String(RING_RADIUS));
    glow.classList.add('ring-glow');
    glow.setAttribute('stroke-dasharray', String(RING_CIRCUMFERENCE));
    glow.setAttribute('stroke-dashoffset', String(RING_CIRCUMFERENCE));
    glow.setAttribute('transform', 'rotate(-90 50 50)');

    svg.append(track, glow, progress);
    const center = h('div', { class: 'ring-center' });
    wrap.append(svg, center);

    function set(value) {
      const p = clamp(Number(value) || 0, 0, 1);
      const offset = RING_CIRCUMFERENCE * (1 - p);
      progress.setAttribute('stroke-dashoffset', String(offset));
      glow.setAttribute('stroke-dashoffset', String(offset));
      wrap.style.setProperty('--progress', p.toFixed(4));
    }

    return { el: wrap, set, center, svg };
  }

  /* --------------------------- misc ------------------------------ */

  const reducedMotionQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  function prefersReducedMotion() {
    return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function uid(prefix) {
    return (prefix || 'nsp') + '-' + Math.random().toString(36).slice(2, 9);
  }

  function focusStage() {
    const stage = document.getElementById('stage');
    if (stage) {
      stage.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }

  NSP.h = h;
  NSP.qs = qs;
  NSP.qsa = qsa;
  NSP.clear = clear;
  NSP.clamp = clamp;
  NSP.rand = rand;
  NSP.pick = pick;
  NSP.fmt = fmt;
  NSP.fmtLong = fmtLong;
  NSP.fmtHours = fmtHours;
  NSP.store = store;
  NSP.dateKey = dateKey;
  NSP.Countdown = Countdown;
  NSP.Stopwatch = Stopwatch;
  NSP.sleep = sleep;
  NSP.createRing = createRing;
  NSP.prefersReducedMotion = prefersReducedMotion;
  NSP.uid = uid;
  NSP.focusStage = focusStage;
})();
