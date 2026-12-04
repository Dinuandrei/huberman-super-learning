/* ------------------------------------------------------------------ *
 * widgets.js — the four interactive protocol tools
 *   alert → guided breathwork (breaths + two holds)
 *   focus → visual fixation timer with a narrowing tunnel
 *   bout  → 90-minute ceiling timer, daily budget and spacing guard
 *   nsdr  → body-scan NSDR with breathing orb + optional voice
 *
 * Steps 3–6 (repetitions, errors, micro-rests, random rewards) and step 9
 * (sleep) are deliberately off-app: they are real-world learning behaviors.
 * ------------------------------------------------------------------ */
(function () {
  'use strict';

  const NSP = (window.NSP = window.NSP || {});
  const {
    h,
    fmt,
    fmtHours,
    store,
    dateKey,
    Countdown,
    Stopwatch,
    createRing,
    clamp,
  } = NSP;
  const audio = NSP.audio;
  const visuals = NSP.visuals;

  /* --------------------------- shared UI -------------------------- */

  function button(label, cls, onClick) {
    return h('button', { type: 'button', class: 'btn ' + (cls || ''), onClick: onClick }, label);
  }

  function segmented(items, current, onSelect) {
    const buttons = [];
    const el = h('div', { class: 'seg', role: 'group' });

    function set(value) {
      buttons.forEach(function (entry) {
        const on = entry.value === value;
        entry.btn.classList.toggle('is-active', on);
        entry.btn.setAttribute('aria-pressed', String(on));
      });
    }

    items.forEach(function (item) {
      const value = typeof item === 'object' ? item.value : item;
      const label = typeof item === 'object' ? item.label : String(item);
      const btn = h(
        'button',
        {
          type: 'button',
          class: 'seg-btn' + (value === current ? ' is-active' : ''),
          'aria-pressed': value === current,
          onClick: function () {
            if (el.classList.contains('is-disabled')) return;
            set(value);
            onSelect(value);
          },
        },
        label
      );
      buttons.push({ value: value, btn: btn });
      el.append(btn);
    });

    return {
      el: el,
      set: set,
      disable: function (disabled) {
        el.classList.toggle('is-disabled', Boolean(disabled));
        buttons.forEach(function (entry) {
          entry.btn.disabled = Boolean(disabled);
        });
      },
    };
  }

  function setStat(id, value) {
    const node = document.getElementById(id);
    if (node) node.textContent = String(value);
  }

  function shell(cls, children) {
    return h('div', { class: 'widget ' + cls }, children);
  }

  function hint(text) {
    return h('p', { class: 'w-hint' }, text);
  }


  /* ----------------------------- 1. ALERT ------------------------ */

  function createBreath(root, ctx) {
    let target = 25;
    let phase = 'idle';
    let breathIndex = 0;
    let completed = false;
    let timers = [];
    let holdInterval = null;
    let holdStart = 0;
    let holdLimit = 60;
    let pulseTimer = null;

    const orb = h(
      'div',
      { class: 'orb' },
      h('i', { class: 'orb-halo' }),
      h('i', { class: 'orb-ring' }),
      h('i', { class: 'orb-core' })
    );
    const cue = h('p', { class: 'orb-cue', id: 'breath-cue' }, 'Ready when you are');
    const sub = h(
      'p',
      { class: 'orb-sub', id: 'breath-sub' },
      '25–30 deep breaths · nose in, mouth out · then two holds'
    );
    const stage = h('div', { class: 'orb-stage' }, orb, h('div', { class: 'orb-readout' }, cue, sub));

    const breathCount = h('b', { id: 'breath-count' }, '0 / ' + target);
    const stageStat = h('b', { id: 'breath-stage' }, 'Ready');
    const elapsedStat = h('b', { id: 'breath-elapsed' }, '0:00');
    const stats = h(
      'div',
      { class: 'stat-row' },
      h('div', { class: 'stat' }, breathCount, h('label', null, 'breaths')),
      h('div', { class: 'stat' }, stageStat, h('label', null, 'stage')),
      h('div', { class: 'stat' }, elapsedStat, h('label', null, 'elapsed'))
    );

    const seg = segmented([25, 30], target, function (value) {
      if (phase !== 'idle' && phase !== 'complete') return;
      target = value;
      breathCount.textContent = '0 / ' + target;
    });

    const primary = button('Start breathwork', 'primary', function () {
      if (phase === 'idle' || phase === 'complete') {
        reset();
        start();
      } else if (phase === 'breaths') {
        skipToHolds();
      } else if (phase === 'exhale-hold') {
        toInhaleHold();
      } else if (phase === 'inhale-hold') {
        finish();
      }
    });

    const secondary = button('Stop', 'ghost', function () {
      reset();
      updateControls();
    });
    secondary.style.display = 'none';

    const controls = h('div', { class: 'w-controls' }, seg.el, primary, secondary);

    root.append(
      shell('w-breath', [
        stage,
        stats,
        controls,
        hint('Inhale through the nose, exhale through the mouth. On the holds, never force it — breathe the moment you feel the urge.'),
      ])
    );

    const stopwatch = new Stopwatch({
      onTick: function (elapsed) {
        elapsedStat.textContent = fmt(elapsed);
      },
    });

    function clearTimers() {
      timers.forEach(function (id) {
        window.clearTimeout(id);
      });
      timers = [];
      if (holdInterval !== null) {
        window.clearInterval(holdInterval);
        holdInterval = null;
      }
      if (pulseTimer !== null) {
        window.clearInterval(pulseTimer);
        pulseTimer = null;
      }
    }

    function later(ms, fn) {
      timers.push(window.setTimeout(fn, ms));
    }

    function setOrb(scale, duration) {
      orb.style.transitionDuration = duration + 'ms';
      orb.style.transform = 'scale(' + scale + ')';
      orb.classList.toggle('is-holding', phase === 'exhale-hold' || phase === 'inhale-hold');
    }

    function updateControls() {
      if (phase === 'idle') {
        primary.textContent = 'Start breathwork';
        secondary.style.display = 'none';
        seg.disable(false);
      } else if (phase === 'breaths') {
        primary.textContent = 'Skip to holds';
        secondary.textContent = 'Stop';
        secondary.style.display = '';
        seg.disable(true);
      } else if (phase === 'exhale-hold') {
        primary.textContent = 'Breathe in';
        secondary.style.display = 'none';
        seg.disable(true);
      } else if (phase === 'inhale-hold') {
        primary.textContent = 'Breathe normally';
        secondary.style.display = 'none';
        seg.disable(true);
      } else if (phase === 'complete') {
        primary.textContent = 'Run again';
        secondary.style.display = 'none';
        seg.disable(false);
      }
    }

    function start() {
      clearTimers();
      completed = false;
      breathIndex = 0;
      phase = 'breaths';
      stopwatch.start();
      stageStat.textContent = 'Deep breaths';
      cue.textContent = 'Inhale through your nose';
      sub.textContent = 'Breath 1 of ' + target + ' · deep but comfortable';
      breathCount.textContent = '0 / ' + target;
      updateControls();
      audio.play('start');
      setOrb(0.86, 200);
      later(280, breatheIn);
    }

    function breatheIn() {
      if (phase !== 'breaths') return;
      cue.textContent = 'Inhale · nose';
      sub.textContent = 'Breath ' + (breathIndex + 1) + ' of ' + target;
      setOrb(1, 2300);
      audio.play('inhale');
      later(2400, breatheOut);
    }

    function breatheOut() {
      if (phase !== 'breaths') return;
      cue.textContent = 'Exhale · mouth';
      setOrb(0.64, 2300);
      audio.play('exhale');
      later(2400, function () {
        breathIndex += 1;
        breathCount.textContent = breathIndex + ' / ' + target;
        if (breathIndex >= target) skipToHolds();
        else breatheIn();
      });
    }

    function beginHold(kind) {
      clearTimers();
      phase = kind;
      holdStart = Date.now();
      holdLimit = kind === 'exhale-hold' ? 60 : 30;
      orb.classList.add('is-holding');
      setOrb(kind === 'exhale-hold' ? 0.56 : 1, 500);
      updateControls();
      audio.play('gong');

      holdInterval = window.setInterval(function () {
        const elapsed = (Date.now() - holdStart) / 1000;
        const shown = Math.floor(elapsed);
        if (kind === 'exhale-hold') {
          cue.textContent = 'Hold · ' + shown + 's';
          const targetLow = 15;
          const zone =
            shown < targetLow ? 'aim for 15–60 seconds' : shown >= 60 ? 'release now' : 'in the zone — release when you need to';
          sub.textContent = 'Lungs empty · ' + zone;
        } else {
          cue.textContent = 'Hold · ' + shown + 's';
          sub.textContent = 'Lungs full · 15–30 seconds, never forced';
        }
        setStat('breath-stage', kind === 'exhale-hold' ? 'Exhale hold' : 'Inhale hold');

        if (elapsed >= holdLimit) {
          if (kind === 'exhale-hold') toInhaleHold();
          else finish();
        }
      }, 200);
    }

    function skipToHolds() {
      clearTimers();
      stopwatch.pause();
      phase = 'exhale-hold';
      updateControls();
      stageStat.textContent = 'Exhale hold';
      cue.textContent = 'Exhale everything';
      sub.textContent = 'Lungs empty · hold 15–60 s';
      later(650, function () {
        beginHold('exhale-hold');
      });
    }

    function toInhaleHold() {
      clearTimers();
      phase = 'inhale-hold';
      updateControls();
      stageStat.textContent = 'Inhale hold';
      cue.textContent = 'One slow inhale';
      sub.textContent = 'Lungs full · hold 15–30 s';
      later(650, function () {
        beginHold('inhale-hold');
      });
    }

    function finish() {
      clearTimers();
      phase = 'complete';
      stopwatch.stop();
      setOrb(0.82, 900);
      orb.classList.remove('is-holding');
      cue.textContent = 'Alert. Now focus.';
      sub.textContent = 'Epinephrine is circulating — take it straight into step 2.';
      stageStat.textContent = 'Complete';
      updateControls();
      if (!completed) {
        completed = true;
        audio.play('success');
        ctx.complete();
      }
    }

    function reset() {
      clearTimers();
      stopwatch.stop();
      stopwatch.reset();
      phase = 'idle';
      breathIndex = 0;
      breathCount.textContent = '0 / ' + target;
      stageStat.textContent = 'Ready';
      elapsedStat.textContent = '0:00';
      cue.textContent = 'Ready when you are';
      sub.textContent = '25–30 deep breaths · nose in, mouth out · then two holds';
      orb.classList.remove('is-holding');
      setOrb(0.82, 400);
      updateControls();
    }

    updateControls();
    setOrb(0.82, 0);

    return {
      destroy: function () {
        clearTimers();
        stopwatch.destroy();
      },
    };
  }

  /* ----------------------------- 2. FOCUS ------------------------ */

  function createFocus(root, ctx) {
    let seconds = 45;
    let countdown = null;
    let running = false;
    let completed = false;

    const ring = createRing({ size: 300, stroke: 1.25, class: 'focus-ring' });
    const ringLabel = h('span', { class: 'ring-time', id: 'focus-time' }, '45');
    const ringUnit = h('span', { class: 'ring-unit' }, 'seconds');
    ring.center.append(ringLabel, ringUnit);

    const target = h('div', { class: 'focus-target' }, h('i'));
    const tunnel = h('div', { class: 'focus-vignette' });
    const caption = h('p', { class: 'focus-caption', id: 'focus-caption' }, 'Lock your gaze on the point.');
    const stage = h('div', { class: 'focus-stage' }, tunnel, target, ring.el, caption);

    const seg = segmented([30, 45, 60], seconds, function (value) {
      if (running) return;
      seconds = value;
      ringLabel.textContent = String(value);
      ring.set(0);
    });

    const primary = button('Start visual focus', 'primary', function () {
      if (running) return;
      start();
    });

    let elapsedShown = h('span', { class: 'mono' }, '0:00');
    const controls = h(
      'div',
      { class: 'w-controls' },
      seg.el,
      primary,
      h('span', { class: 'w-inline-stat' }, 'elapsed ', elapsedShown)
    );

    root.append(
      shell('w-focus', [
        stage,
        controls,
        hint('Blink freely. The effort you feel is top-down attention — acetylcholine. When the timer ends, move straight into the task with your phone in another room.'),
      ])
    );

    function start() {
      running = true;
      completed = false;
      seg.disable(true);
      primary.textContent = 'Focusing…';
      primary.disabled = true;
      stage.classList.add('is-running');
      audio.play('focus');
      countdown = new Countdown({
        duration: seconds,
        interval: 100,
        onTick: function (remaining, elapsed) {
          ringLabel.textContent = String(Math.ceil(remaining));
          ring.set(clamp(elapsed / seconds, 0, 1));
          elapsedShown.textContent = fmt(elapsed);
          const clarity = 46 - (elapsed / seconds) * 24;
          tunnel.style.setProperty('--clarity', clarity.toFixed(1) + '%');
          caption.textContent =
            elapsed < 8
              ? 'Soft eyes. Let the point fill your view.'
              : elapsed < seconds * 0.75
              ? 'Keep the gaze steady. Blink as needed.'
              : 'Almost there. Do not look away.';
        },
        onDone: function () {
          running = false;
          stage.classList.remove('is-running');
          stage.classList.add('is-done');
          ringLabel.textContent = '✓';
          ringUnit.textContent = 'locked in';
          caption.textContent = 'Now move into the task — focus follows the eyes.';
          primary.textContent = 'Run again';
          primary.disabled = false;
          seg.disable(false);
          audio.play('chime');
          if (!completed) {
            completed = true;
            ctx.complete();
          }
        },
      });
      countdown.start();
    }

    function resetRing() {
      ringLabel.textContent = String(seconds);
      ringUnit.textContent = 'seconds';
      ring.set(0);
      elapsedShown.textContent = '0:00';
      tunnel.style.setProperty('--clarity', '46%');
      stage.classList.remove('is-done');
      caption.textContent = 'Lock your gaze on the point.';
    }

    resetRing();
    tunnel.style.setProperty('--clarity', '46%');

    return {
      destroy: function () {
        if (countdown) countdown.destroy();
      },
    };
  }



  /* ------------------------------ 3. BOUT ------------------------ */

  function createBout(root, ctx) {
    const defaults = ctx.protocol.defaults || {};
    const DAILY_MAX = defaults.dailyMaxMinutes || 270;
    const SPACING_HOURS = defaults.spacingHours || 2.5;

    let selected = defaults.boutMinutes || 90;
    let running = false;
    let paused = false;
    let countdown = null;
    let completed = false;

    const ring = createRing({ size: 300, stroke: 1.7, class: 'bout-ring' });
    const timeEl = h('div', { class: 'bout-time', id: 'bout-time' }, fmt(selected * 60));
    const stateEl = h('div', { class: 'bout-state', id: 'bout-state' }, 'ready');
    const ringLabel = h('div', { class: 'bout-ring-label' }, 'set the bout');
    ring.center.append(timeEl, stateEl, ringLabel);

    const presets = segmented(
      [
        { value: 25, label: '25m' },
        { value: 50, label: '50m' },
        { value: 90, label: '90m' },
      ],
      selected,
      function (value) {
        if (running) return;
        selected = value;
        timeEl.textContent = fmt(selected * 60);
        ring.set(0);
      }
    );

    const startBtn = button('Start bout', 'primary', function () {
      if (!running) startBout();
      else if (paused) resumeBout();
      else pauseBout();
    });
    const endBtn = button('End bout', 'ghost', function () {
      if (running) finishBout(false);
    });
    endBtn.style.display = 'none';

    const controls = h(
      'div',
      { class: 'bout-controls' },
      presets.el,
      h('div', { class: 'bout-control-row' }, startBtn, endBtn)
    );

    const spacing = h('p', { class: 'spacing-hint', id: 'bout-spacing' }, '');

    const budgetLabel = h('span', { id: 'budget-label' }, '0 / ' + DAILY_MAX + ' min');
    const budgetFill = h('i', { id: 'budget-fill' });
    const budgetNote = h('p', { class: 'budget-note', id: 'budget-note' }, '');
    const budget = h(
      'div',
      { class: 'budget' },
      h('div', { class: 'budget-head' }, h('span', null, 'Daily intense-learning budget'), budgetLabel),
      h('div', { class: 'budget-bar' }, budgetFill),
      budgetNote
    );

    root.append(
      shell('w-bout', [
        h('div', { class: 'bout-top' }, ring.el, h('div', { class: 'bout-side' }, controls, spacing)),
        budget,
        hint(
          'The timer holds the ceiling; the work happens live. Generate repetitions a touch faster than reflexive, welcome ~15% errors, take random 10-second pauses and keep rewards unpredictable — no instrumentation needed.'
        ),
      ])
    );

    /* ------------------------- budget ------------------------- */

    function readDaily() {
      const daily = store.get('daily', null);
      if (!daily || daily.date !== dateKey()) return { date: dateKey(), minutes: 0 };
      return daily;
    }

    function renderBudget() {
      const daily = readDaily();
      const minutes = Math.round(daily.minutes);
      budgetLabel.textContent = minutes + ' / ' + DAILY_MAX + ' min';
      budgetFill.style.width = clamp((minutes / DAILY_MAX) * 100, 0, 100).toFixed(1) + '%';
      budgetFill.classList.toggle('is-warn', minutes >= DAILY_MAX * 0.8);
      budgetFill.classList.toggle('is-over', minutes >= DAILY_MAX);
      budgetNote.textContent =
        minutes >= DAILY_MAX
          ? 'Ceiling reached. No more intense bouts today — protect sleep.'
          : minutes >= DAILY_MAX * 0.66
          ? 'Approaching the ~270-minute daily ceiling. Keep the rest of the day light.'
          : 'Most people max out around 270 minutes of intense bouts per day.';
    }

    function addBudget(minutes) {
      const daily = readDaily();
      daily.minutes = (daily.minutes || 0) + minutes;
      store.set('daily', daily);
      renderBudget();
    }

    function renderSpacing() {
      const last = Number(store.get('lastBoutEnd', 0)) || 0;
      if (!last) {
        spacing.textContent = 'No bout logged yet. 2–3 h spacing will apply after this one.';
        spacing.classList.remove('is-warn');
        return;
      }
      const hours = (Date.now() - last) / 3600000;
      if (hours < SPACING_HOURS) {
        const mins = Math.round((SPACING_HOURS - hours) * 60);
        spacing.textContent = 'Last bout ended ' + Math.round(hours * 60) + ' min ago — wait ~' + mins + ' min to respect 2–3 h spacing.';
        spacing.classList.add('is-warn');
      } else {
        spacing.textContent = 'Spacing clear — last bout ended ' + fmtHours(hours).replace(' ', '') + ' ago.';
        spacing.classList.remove('is-warn');
      }
    }

    /* -------------------------- timer ------------------------- */

    function startBout() {
      if (running) return;
      if (completed) resetBout();
      running = true;
      paused = false;
      completed = false;
      timeEl.textContent = fmt(selected * 60);
      stateEl.textContent = 'in bout';
      ringLabel.textContent = 'until the ceiling';
      startBtn.textContent = 'Pause';
      endBtn.style.display = '';
      presets.disable(true);
      audio.play('start');

      countdown = new Countdown({
        duration: selected * 60,
        interval: 200,
        onTick: function (remaining, elapsed) {
          timeEl.textContent = fmt(remaining);
          ring.set(clamp(elapsed / (selected * 60), 0, 1));
        },
        onDone: function () {
          finishBout(true);
        },
      });
      countdown.start();
      renderSpacing();
    }

    function pauseBout() {
      if (!countdown) return;
      countdown.pause();
      paused = true;
      stateEl.textContent = 'paused';
      startBtn.textContent = 'Resume';
      audio.play('stop');
    }

    function resumeBout() {
      if (!countdown) return;
      paused = false;
      stateEl.textContent = 'in bout';
      startBtn.textContent = 'Pause';
      countdown.resume();
      audio.play('start');
    }

    function finishBout(auto) {
      if (!running || completed) return;
      const remaining = countdown ? countdown.remaining : 0;
      const elapsed = auto ? selected * 60 : Math.max(0, selected * 60 - remaining);
      if (countdown) countdown.destroy();
      countdown = null;
      running = false;
      paused = false;
      completed = true;
      startBtn.textContent = 'New bout';
      endBtn.style.display = 'none';
      presets.disable(false);
      stateEl.textContent = auto ? 'ceiling reached' : 'logged';
      ringLabel.textContent = 'bout complete';
      ring.set(1);
      timeEl.textContent = fmt(elapsed);

      const minutes = Math.round((elapsed / 60) * 10) / 10;
      addBudget(minutes);
      if (minutes >= 0.5) store.set('lastBoutEnd', Date.now());
      renderSpacing();

      if (minutes >= 0.5) {
        ctx.logSession({ type: 'bout', minutes: minutes });
      }

      if (minutes >= 1) {
        ctx.complete();
        audio.play('success');
        visuals.burstAtCenter();
        ctx.toast(
          'Bout logged — ' + Math.round(minutes) + ' min. Now do NSDR within the hour.',
          { tone: 'success' }
        );
      } else {
        ctx.toast('Bout ended early. Nothing logged.', { tone: 'info' });
      }
    }

    function resetBout() {
      if (countdown) countdown.destroy();
      countdown = null;
      running = false;
      paused = false;
      completed = false;
      timeEl.textContent = fmt(selected * 60);
      stateEl.textContent = 'ready';
      ringLabel.textContent = 'set the bout';
      ring.set(0);
      startBtn.textContent = 'Start bout';
      presets.disable(false);
      endBtn.style.display = 'none';
    }

    renderBudget();
    renderSpacing();
    ring.set(0);

    return {
      destroy: function () {
        if (countdown) countdown.destroy();
      },
    };
  }



  function buildCues(minutes) {
    const parts = [
      'feet',
      'calves',
      'knees',
      'thighs',
      'pelvis',
      'lower back',
      'belly',
      'chest',
      'hands',
      'forearms',
      'shoulders',
      'jaw',
      'face',
      'scalp',
    ];
    const total = minutes * 60;
    const cues = [
      { t: 0, text: 'Lie down or sit back. Eyes closed.' },
      { t: 20, text: 'Take one long exhale. Let the body get heavy.' },
    ];
    const scanStart = 55;
    const scanEnd = Math.max(scanStart + 60, total - 80);
    const span = scanEnd - scanStart;
    parts.forEach(function (part, index) {
      cues.push({
        t: scanStart + (span * index) / parts.length,
        text: 'Bring attention to your ' + part + '. Let it soften.',
      });
    });
    cues.push({ t: scanEnd, text: 'Now the whole body, breathing on its own.' });
    cues.push({ t: Math.max(scanEnd + 20, total - 40), text: 'Rest in stillness. Nothing to do, nowhere to go.' });
    return cues;
  }

  /* ----------------------------- 4. NSDR ------------------------- */

  function createNsdr(root, ctx) {
    let minutes = ctx.protocol.defaults.nsdrMinutes || 20;
    let countdown = null;
    let running = false;
    let completed = false;
    let cues = [];
    let cueIndex = 0;

    const orb = h('div', { class: 'nsdr-orb' }, h('i', { class: 'nsdr-halo' }), h('i', { class: 'nsdr-core' }));
    const cueEl = h('p', { class: 'nsdr-cue', id: 'nsdr-cue' }, 'Settle in. Eyes closed.');
    const subEl = h('p', { class: 'nsdr-sub', id: 'nsdr-sub' }, 'Within an hour of your learning bout.');
    const stage = h('div', { class: 'nsdr-stage' }, orb, h('div', { class: 'nsdr-text' }, cueEl, subEl));

    const clock = h('b', { id: 'nsdr-clock' }, fmt(minutes * 60));
    const stateEl = h('b', { id: 'nsdr-state' }, 'Ready');
    const stats = h(
      'div',
      { class: 'stat-row' },
      h('div', { class: 'stat' }, clock, h('label', null, 'remaining')),
      h('div', { class: 'stat' }, stateEl, h('label', null, 'state'))
    );

    const progressFill = h('i', { id: 'nsdr-progress' });
    const progress = h('div', { class: 'linear-progress' }, progressFill);

    const seg = segmented(
      [
        { value: 10, label: '10 min' },
        { value: 20, label: '20 min' },
        { value: 30, label: '30 min' },
      ],
      minutes,
      function (value) {
        if (running) return;
        minutes = value;
        clock.textContent = fmt(minutes * 60);
        progressFill.style.transform = 'scaleX(0)';
      }
    );

    const voiceInput = h('input', {
      type: 'checkbox',
      onChange: function () {
        audio.setVoice(voiceInput.checked);
      },
    });
    voiceInput.checked = audio.isVoiceEnabled();
    const voiceToggle = h(
      'label',
      { class: 'switch' },
      voiceInput,
      h('i'),
      h('span', null, 'Voice cues')
    );

    const startBtn = button('Begin NSDR', 'primary', function () {
      if (running) return;
      startNsdr();
    });
    const endBtn = button('End', 'ghost', function () {
      if (running) endNsdr();
    });
    endBtn.style.display = 'none';

    const controls = h('div', { class: 'w-controls wrap' }, seg.el, startBtn, endBtn, voiceToggle);

    root.append(
      shell('w-nsdr', [
        stage,
        progress,
        stats,
        controls,
        hint('A brief nap, Yoga Nidra or self-hypnosis all count. Enter it within one hour of the bout — treat it as part of the session, not optional recovery.'),
      ])
    );

    function applyCue(text) {
      cueEl.classList.remove('cue-in');
      void cueEl.offsetWidth;
      cueEl.textContent = text;
      cueEl.classList.add('cue-in');
      audio.speak(text);
    }

    function startNsdr() {
      running = true;
      completed = false;
      seg.disable(true);
      startBtn.textContent = 'Resting…';
      startBtn.disabled = true;
      endBtn.style.display = '';
      stateEl.textContent = 'NSDR';
      stage.classList.add('is-breathing');
      cues = buildCues(minutes);
      cueIndex = 0;
      applyCue(cues[0].text);
      subEl.textContent = 'Non-sleep deep rest · ' + minutes + ' minutes';
      audio.play('gong');

      countdown = new Countdown({
        duration: minutes * 60,
        interval: 250,
        onTick: function (remaining, elapsed) {
          clock.textContent = fmt(remaining);
          progressFill.style.transform = 'scaleX(' + clamp(elapsed / (minutes * 60), 0, 1).toFixed(4) + ')';
          while (cueIndex + 1 < cues.length && elapsed >= cues[cueIndex + 1].t) {
            cueIndex += 1;
            applyCue(cues[cueIndex].text);
          }
        },
        onDone: function () {
          finishNsdr(minutes * 60);
        },
      });
      countdown.start();
    }

    function finishNsdr(elapsed) {
      if (!running && completed) return;
      if (countdown) countdown.destroy();
      countdown = null;
      running = false;
      completed = true;
      stage.classList.remove('is-breathing');
      stateEl.textContent = 'Complete';
      startBtn.textContent = 'Run again';
      startBtn.disabled = false;
      endBtn.style.display = 'none';
      seg.disable(false);
      progressFill.style.transform = 'scaleX(1)';
      clock.textContent = '0:00';
      applyCue('Return gently. Wiggle fingers and toes, then open your eyes.');
      subEl.textContent = 'Consolidation window opened. Now protect tonight’s sleep.';
      audio.play('success');
      ctx.complete();
      const mins = Math.round((elapsed / 60) * 10) / 10;
      if (mins >= 1) {
        ctx.logSession({ type: 'nsdr', minutes: mins });
        ctx.toast('NSDR complete — ' + Math.round(mins) + ' min of consolidation banked.', { tone: 'success' });
      }
    }

    function endNsdr() {
      const elapsed = countdown ? countdown.duration - countdown.remaining : 0;
      if (elapsed >= 60) {
        finishNsdr(elapsed);
      } else {
        if (countdown) countdown.destroy();
        countdown = null;
        running = false;
        stage.classList.remove('is-breathing');
        stateEl.textContent = 'Ended early';
        startBtn.textContent = 'Begin NSDR';
        startBtn.disabled = false;
        endBtn.style.display = 'none';
        seg.disable(false);
        subEl.textContent = 'Try at least a few minutes within an hour of the bout.';
        audio.cancelSpeech();
      }
    }

    return {
      destroy: function () {
        if (countdown) countdown.destroy();
        audio.cancelSpeech();
      },
    };
  }

  /* --------------------------- registry -------------------------- */

  NSP.widgets = {
    breath: { create: createBreath },
    focus: { create: createFocus },
    bout: { create: createBout },
    nsdr: { create: createNsdr },
  };
})();
