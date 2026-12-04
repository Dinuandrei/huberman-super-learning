/* ------------------------------------------------------------------ *
 * app.js — routing, rail, overview, guided run, completion + logging
 * ------------------------------------------------------------------ */
(function () {
  'use strict';

  const NSP = window.NSP;
  const { h, clear, store, dateKey, focusStage } = NSP;
  const audio = NSP.audio;

  const GUIDED_SEQUENCE = ['alert', 'focus', 'bout', 'nsdr'];

  const state = {
    protocol: null,
    completed: new Set(),
    today: dateKey(),
    route: { kind: 'overview' },
    activeWidget: null,
    guided: Boolean(store.get('guided', false)),
    initialized: false,
    serverSummary: null,
  };

  const els = {
    stage: document.getElementById('stage'),
    railSteps: document.getElementById('rail-steps'),
    progressLabel: document.getElementById('rail-progress-label'),
    progressPct: document.getElementById('rail-progress-pct'),
    progressFill: document.getElementById('rail-progress-fill'),
    progressBar: document.getElementById('rail-progress-bar'),
    todayChip: document.getElementById('today-chip'),
    todayChipText: document.getElementById('today-chip-text'),
    soundBtn: document.getElementById('sound-btn'),
    resetBtn: document.getElementById('reset-btn'),
    serverSessions: document.getElementById('server-sessions'),
    toastLayer: document.getElementById('toast-layer'),
    loading: document.getElementById('loading-state'),
  };

  /* -------------------------- persistence ------------------------ */

  function loadProgress() {
    const saved = store.get('progress', null);
    if (saved && saved.date === state.today && Array.isArray(saved.steps)) {
      state.completed = new Set(saved.steps);
    } else {
      state.completed = new Set();
    }
  }

  function saveProgress() {
    store.set('progress', { date: state.today, steps: Array.from(state.completed) });
  }

  function markComplete(id) {
    if (state.completed.has(id)) return false;
    state.completed.add(id);
    saveProgress();
    updateRail();
    return true;
  }

  /* ----------------------------- toasts -------------------------- */

  function toast(message, options) {
    const opts = options || {};
    if (!els.toastLayer) return function () {};
    const existing = els.toastLayer.querySelectorAll('.toast');
    if (existing.length >= 3) existing[0].remove();

    const el = h('div', { class: 'toast' + (opts.tone ? ' tone-' + opts.tone : '') });
    el.append(h('span', { class: 'toast-msg' }, message));

    let timer = null;

    function dismiss() {
      if (timer !== null) window.clearTimeout(timer);
      el.classList.remove('is-visible');
      window.setTimeout(function () {
        el.remove();
      }, 320);
    }

    if (opts.action && typeof opts.action.onClick === 'function') {
      el.append(
        h(
          'button',
          {
            type: 'button',
            class: 'toast-action',
            onClick: function () {
              dismiss();
              opts.action.onClick();
            },
          },
          opts.action.label
        )
      );
    }

    els.toastLayer.append(el);
    window.requestAnimationFrame(function () {
      el.classList.add('is-visible');
    });

    timer = window.setTimeout(dismiss, opts.duration || 7000);
    el.addEventListener('mouseenter', function () {
      if (timer !== null) window.clearTimeout(timer);
    });
    return dismiss;
  }

  /* --------------------------- rail ------------------------------ */

  function renderRail() {
    if (!state.protocol || !els.railSteps) return;
    clear(els.railSteps);

    state.protocol.steps.forEach(function (step) {
      const link = h(
        'a',
        {
          href: '#step/' + step.id,
          class: 'rail-step',
          dataset: { id: step.id },
          style: { '--accent': step.accent },
        },
        h('span', { class: 'rail-num' }, String(step.num).padStart(2, '0')),
        h(
          'span',
          { class: 'rail-step-body' },
          h('span', { class: 'rail-step-title' }, step.title),
          h('span', { class: 'rail-step-meta' }, step.kicker + ' · ' + step.duration)
        ),
        h('span', { class: 'rail-check', 'aria-hidden': 'true' }, '✓')
      );
      if (step.nonNegotiable) link.classList.add('is-required');
      els.railSteps.append(link);
    });

    updateRail();
  }

  function updateRail() {
    if (!state.protocol) return;
    const count = state.completed.size;
    const total = state.protocol.steps.length;
    const pct = Math.round((count / total) * 100);

    if (els.progressLabel) els.progressLabel.textContent = count + ' of ' + total + ' complete';
    if (els.progressPct) els.progressPct.textContent = pct + '%';
    if (els.progressFill) els.progressFill.style.width = pct + '%';
    if (els.progressBar) {
      els.progressBar.setAttribute('aria-valuenow', String(count));
      els.progressBar.setAttribute('aria-valuemax', String(total));
    }
    if (els.todayChipText) els.todayChipText.textContent = count + ' / ' + total + ' today';
    if (els.todayChip) els.todayChip.classList.toggle('is-full', count === total);

    if (els.railSteps) {
      Array.from(els.railSteps.querySelectorAll('.rail-step')).forEach(function (link) {
        const id = link.dataset.id;
        link.classList.toggle('is-complete', state.completed.has(id));
        link.classList.toggle(
          'is-active',
          state.route.kind === 'step' && state.route.id === id
        );
      });
    }

    document.querySelectorAll('[data-guided-label]').forEach(function (guidedBtn) {
      guidedBtn.innerHTML = state.guided
        ? 'Exit guided run <span aria-hidden="true">×</span>'
        : 'Start guided run <span aria-hidden="true">→</span>';
      guidedBtn.classList.toggle('is-guided', state.guided);
    });
  }

  /* ------------------------- session log ------------------------- */

  /* The static build has no backend, so sessions are kept on the device.
   * When the Express server is running, the same POST also updates the
   * shared counter and the server summary wins over the local one. */

  function localSessionSummary() {
    const entries = store.get('sessions', []);
    const list = Array.isArray(entries) ? entries : [];
    const todayKey = dateKey();
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const today = list.filter(function (entry) {
      return entry && dateKey(new Date(entry.completedAt)) === todayKey;
    });
    return {
      today: today.length,
      todayMinutes: Math.round(
        today.reduce(function (sum, entry) {
          return sum + (Number(entry.minutes) || 0);
        }, 0)
      ),
      week: list.filter(function (entry) {
        return entry && new Date(entry.completedAt).getTime() >= weekAgo;
      }).length,
      total: list.length,
      local: true,
      recent: list.slice(-12).reverse(),
    };
  }

  function recordLocalSession(payload) {
    const entries = store.get('sessions', []);
    const list = Array.isArray(entries) ? entries.slice(-999) : [];
    list.push({
      type: payload.type,
      minutes: Number(payload.minutes) || 0,
      meta: payload.meta,
      completedAt: new Date().toISOString(),
    });
    store.set('sessions', list);
    return localSessionSummary();
  }

  function updateServerChip(summary) {
    if (!summary) return;
    state.serverSummary = summary;
    if (els.serverSessions) {
      els.serverSessions.textContent =
        summary.today +
        (summary.today === 1 ? ' session logged today' : ' sessions logged today') +
        (summary.local ? ' on this device' : '');
      els.serverSessions.title =
        summary.week + ' in the last 7 days · ' + summary.total + ' all time';
    }
  }

  function logSession(payload) {
    updateServerChip(recordLocalSession(payload));
    return fetch('/api/sessions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        if (data && data.summary) updateServerChip(data.summary);
        return data;
      })
      .catch(function () {
        return null;
      });
  }

  /* --------------------------- routing --------------------------- */

  function parseRoute() {
    const match = (window.location.hash || '').match(/^#step\/([a-z-]+)$/);
    if (match && state.protocol) {
      const step = state.protocol.steps.find(function (entry) {
        return entry.id === match[1];
      });
      if (step) return { kind: 'step', id: step.id };
    }
    return { kind: 'overview' };
  }

  function navigate(hash) {
    if (window.location.hash === hash) renderRoute();
    else window.location.hash = hash;
  }

  function stepById(id) {
    return state.protocol.steps.find(function (step) {
      return step.id === id;
    });
  }

  function nextNumeric(id) {
    const index = state.protocol.steps.findIndex(function (step) {
      return step.id === id;
    });
    return index >= 0 && index < state.protocol.steps.length - 1
      ? state.protocol.steps[index + 1]
      : null;
  }

  function previousNumeric(id) {
    const index = state.protocol.steps.findIndex(function (step) {
      return step.id === id;
    });
    return index > 0 ? state.protocol.steps[index - 1] : null;
  }

  function nextGuided(id) {
    const index = GUIDED_SEQUENCE.indexOf(id);
    if (index < 0) return null;
    const nextId = GUIDED_SEQUENCE[index + 1];
    return nextId ? stepById(nextId) : null;
  }

  function nextFor(id) {
    return state.guided ? nextGuided(id) || nextNumeric(id) : nextNumeric(id);
  }

  function guidedPhase(id) {
    const index = GUIDED_SEQUENCE.indexOf(id);
    return index < 0 ? null : { index: index + 1, total: GUIDED_SEQUENCE.length };
  }

  function renderRoute() {
    if (!state.protocol) return;
    if (state.activeWidget) {
      try {
        state.activeWidget.destroy();
      } catch (_err) {
        /* keep routing */
      }
      state.activeWidget = null;
    }

    state.route = parseRoute();
    if (state.route.kind === 'step') {
      const step = stepById(state.route.id);
      renderStep(step);
      document.title = step.title + ' · Neuroplasticity Super-Protocol';
    } else {
      renderOverview();
      document.title = 'Neuroplasticity Super-Protocol — Teach & Learn Better';
    }
    updateRail();
    focusStage();
  }

  /* -------------------------- overview --------------------------- */

  function renderOverview() {
    const protocol = state.protocol;
    const stats = [
      { value: '4', unit: '', label: 'tools' },
      { value: '90', unit: 'min', label: 'max bout' },
      { value: '270', unit: 'min', label: 'daily ceiling' },
      { value: '10–30', unit: 'min', label: 'NSDR' },
    ];

    const hero = h(
      'section',
      { class: 'overview-hero' },
      h(
        'div',
        { class: 'hero-copy' },
        h(
          'p',
          { class: 'hero-kicker reveal' },
          h('span', { class: 'live-dot', 'aria-hidden': 'true' }),
          'Huberman Lab · Neural Network · ' + protocol.published
        ),
        h(
          'h1',
          { class: 'hero-title reveal', style: { animationDelay: '80ms' } },
          'Teach & learn ',
          h('em', null, 'better.'),
          h('br'),
          h('span', { class: 'hero-title-sub' }, 'A neuroplasticity super-protocol.')
        ),
        h(
          'p',
          { class: 'hero-lede reveal', style: { animationDelay: '160ms' } },
          'Four tools for the edges of real learning: get alert, get focused, hold a hard 90-minute ceiling, then consolidate with NSDR. The repetitions, errors, ten-second pauses and unpredictable rewards happen live — where the learning is.'
        ),
        h(
          'div',
          { class: 'hero-actions reveal', style: { animationDelay: '240ms' } },
          h(
            'button',
            { type: 'button', class: 'btn primary lg', 'data-action': 'guided', 'data-guided-label': '' },
            state.guided ? 'Resume guided run' : 'Start guided run',
            h('span', { 'aria-hidden': 'true' }, ' →')
          ),
          h('a', { class: 'btn ghost lg', href: '#step/bout' }, 'Open the 90-minute timer')
        ),
        h(
          'div',
          { class: 'hero-stats reveal', style: { animationDelay: '320ms' } },
          stats.map(function (item) {
            return h(
              'div',
              { class: 'hero-stat' },
              h('b', null, item.value, item.unit ? h('small', null, item.unit) : null),
              h('span', null, item.label)
            );
          })
        )
      ),
      h(
        'div',
        { class: 'hero-visual reveal', style: { animationDelay: '200ms' } },
        h(
          'div',
          { class: 'hero-orb' },
          h('i', { class: 'hero-orb-ring' }),
          h('i', { class: 'hero-orb-core' }),
          h('i', { class: 'hero-orb-ring hero-orb-ring-2' }),
          h('i', { class: 'hero-orb-ring hero-orb-ring-3' })
        ),
        h(
          'div',
          { class: 'hero-visual-note' },
          h('span', { class: 'mono' }, 'ALERT → FOCUS → 90 MIN → NSDR'),
          h('span', null, 'the app holds the edges; the learning happens live')
        )
      )
    );

    const grid = h(
      'section',
      { class: 'overview-grid-section', id: 'steps' },
      h(
        'div',
        { class: 'section-head' },
        h('h2', null, 'The four tools'),
        h('p', null, 'Click a tool to open it. Steps 3–6 and 9 are deliberately off-app — they happen in the real learning session.')
      ),
      h(
        'div',
        { class: 'overview-grid' },
        protocol.steps.map(function (step, index) {
          const card = h(
            'a',
            {
              href: '#step/' + step.id,
              class: 'step-card',
              style: {
                '--accent': step.accent,
                animationDelay: Math.min(index * 45, 360) + 'ms',
              },
            },
            h(
              'div',
              { class: 'step-card-top' },
              h('span', { class: 'step-card-num' }, String(step.num).padStart(2, '0')),
              h('span', { class: 'step-card-duration mono' }, step.duration),
              step.nonNegotiable ? h('span', { class: 'step-card-required', title: 'Non-negotiable' }, 'REQ') : null
            ),
            h('h3', null, step.title),
            h('p', null, step.summary),
            h(
              'div',
              { class: 'step-card-foot' },
              h('span', { class: 'step-card-kicker' }, step.kicker),
              h('span', { class: 'step-card-arrow', 'aria-hidden': 'true' }, '→')
            )
          );
          if (state.completed.has(step.id)) card.classList.add('is-complete');
          return card;
        })
      )
    );

    const note = h(
      'section',
      { class: 'overview-note' },
      h(
        'div',
        { class: 'note-mark', 'aria-hidden': 'true' },
        '§'
      ),
      h(
        'div',
        null,
        h('p', { class: 'note-title' }, 'What stays off-app'),
        h(
          'p',
          null,
          'Steps 3–6 — repetitions, ~15% errors, random ten-second pauses and unpredictable rewards — are behaviors, not timers. Do them live, unassisted. Step 9, deep sleep, is equally real-world and non-negotiable. This app keeps only the scaffolding around the session: get alert, get focused, hold the 90-minute ceiling, then take the NSDR consolidation window.'
        )
      ),
      h(
        'a',
        {
          class: 'note-link',
          href: protocol.source,
          target: '_blank',
          rel: 'noopener noreferrer',
        },
        'Read the original newsletter ↗'
      )
    );

    clear(els.stage);
    els.stage.append(h('div', { class: 'overview' }, hero, grid, note));
  }

  /* --------------------------- step view ------------------------- */

  function renderStep(step) {
    const guided = guidedPhase(step.id);
    const next = nextFor(step.id);
    const prev = previousNumeric(step.id);
    const isComplete = state.completed.has(step.id);

    const widgetMount = h('div', { class: 'widget-mount', id: 'widget-mount' });
    const widgetWrap = h(
      'div',
      { class: 'widget-panel' },
      h(
        'div',
        { class: 'widget-panel-head' },
        h('span', { class: 'widget-panel-label' }, 'Interactive'),
        h('span', { class: 'widget-panel-dot', 'aria-hidden': 'true' })
      ),
      widgetMount
    );

    const bullets = h(
      'ul',
      { class: 'bullets' },
      step.bullets.map(function (text, index) {
        return h(
          'li',
          { class: 'reveal', style: { animationDelay: 80 + index * 55 + 'ms' } },
          text
        );
      })
    );

    const side = h(
      'aside',
      { class: 'step-side' },
      h(
        'div',
        { class: 'side-block' },
        h('p', { class: 'mini-heading' }, 'The protocol'),
        bullets
      ),
      h(
        'div',
        { class: 'side-block' },
        h('p', { class: 'mini-heading' }, 'Why it works'),
        h('p', { class: 'science' }, step.science)
      ),
      step.nonNegotiable
        ? h(
            'div',
            { class: 'side-block nonneg-block' },
            h('span', { class: 'nonneg-mark' }, '!'),
            h(
              'p',
              null,
              'Non-negotiable. This step anchors the rest of the protocol.'
            )
          )
        : null
    );

    const badges = h(
      'div',
      { class: 'step-badges' },
      h('span', { class: 'badge' }, step.kicker),
      h('span', { class: 'badge' }, step.duration),
      step.nonNegotiable ? h('span', { class: 'badge badge-required' }, 'Non-negotiable') : null,
      isComplete ? h('span', { class: 'badge badge-done' }, '✓ Complete today') : null
    );

    const guidedBar =
      state.guided && guided
        ? h(
            'div',
            { class: 'guided-bar' },
            h(
              'span',
              null,
              'Guided run · phase ' + guided.index + ' of ' + guided.total
            ),
            h(
              'button',
              { type: 'button', class: 'link-btn', 'data-action': 'guided' },
              'Exit guided'
            )
          )
        : null;

    const header = h(
      'header',
      { class: 'step-head reveal' },
      h('div', { class: 'step-head-top' }, badges, guidedBar),
      h(
        'div',
        { class: 'step-title-row' },
        h('span', { class: 'step-big-num', 'aria-hidden': 'true' }, String(step.num).padStart(2, '0')),
        h(
          'div',
          null,
          h('h1', { class: 'step-title' }, step.title),
          h('p', { class: 'step-summary' }, step.summary)
        )
      )
    );

    const prevBtn = h(
      'button',
      {
        type: 'button',
        class: 'btn ghost step-nav-btn',
        disabled: !prev,
        onClick: function () {
          if (prev) navigate('#step/' + prev.id);
        },
      },
      prev ? '← ' + prev.title : '← Start'
    );

    const nextLabel = next ? 'Next: ' + next.title + ' →' : 'Back to overview →';
    const nextBtn = h(
      'button',
      {
        type: 'button',
        class: 'btn primary step-nav-btn' + (isComplete && next ? ' is-pulsing' : ''),
        onClick: function () {
          if (next) navigate('#step/' + next.id);
          else navigate('#overview');
        },
      },
      nextLabel
    );

    const footer = h(
      'footer',
      { class: 'step-foot' },
      prevBtn,
      h('span', { class: 'step-foot-mid mono' }, 'Step ' + step.num + ' / ' + state.protocol.steps.length),
      nextBtn
    );

    const article = h(
      'article',
      { class: 'step-view', style: { '--accent': step.accent } },
      header,
      h('div', { class: 'step-layout' }, h('div', { class: 'step-main' }, widgetWrap), side),
      footer
    );

    clear(els.stage);
    els.stage.append(article);

    /* Mount the widget only after the shell is in the DOM. */
    const factory = NSP.widgets[step.widget];
    if (!factory) {
      widgetMount.append(h('p', { class: 'widget-error' }, 'No tool found for this step.'));
      return;
    }

    const ctx = {
      protocol: state.protocol,
      step: step,
      complete: function () {
        handleComplete(step);
      },
      toast: toast,
      logSession: logSession,
    };

    try {
      state.activeWidget = factory.create(widgetMount, ctx);
    } catch (err) {
      widgetMount.append(
        h('p', { class: 'widget-error' }, 'This tool failed to start: ' + String(err && err.message ? err.message : err))
      );
    }
  }

  function handleComplete(step) {
    const isNew = markComplete(step.id);
    if (!isNew) return;

    if (state.route.kind === 'step' && state.route.id === step.id) {
      const badges = document.querySelector('.step-badges');
      if (badges && !badges.querySelector('.badge-done')) {
        badges.append(h('span', { class: 'badge badge-done' }, '✓ Complete today'));
      }
      const nextButton = document.querySelector('.step-nav-btn.primary');
      if (nextButton) nextButton.classList.add('is-pulsing');
    }

    const next = nextFor(step.id);
    toast('“' + step.title + '” complete today.', {
      tone: 'success',
      duration: 8000,
      action: next
        ? {
            label: 'Continue → ' + next.title,
            onClick: function () {
              navigate('#step/' + next.id);
            },
          }
        : {
            label: 'Back to overview',
            onClick: function () {
              navigate('#overview');
            },
          },
    });
  }

  /* -------------------------- guided run ------------------------- */

  function toggleGuided() {
    if (state.guided) {
      state.guided = false;
      store.set('guided', false);
      updateRail();
      renderRoute();
      toast('Guided run off. Explore any step freely.', { tone: 'info', duration: 4000 });
      return;
    }

    state.guided = true;
    store.set('guided', true);
    const first =
      GUIDED_SEQUENCE.find(function (id) {
        return !state.completed.has(id);
      }) || GUIDED_SEQUENCE[0];
    const step = stepById(first);
    navigate('#step/' + first);
    updateRail();
    if (step) {
      toast('Guided run armed. Phase 1: ' + step.title + '.', {
        tone: 'info',
        duration: 5000,
      });
    }
  }

  /* ------------------------- static controls --------------------- */

  function syncSoundButton() {
    if (!els.soundBtn) return;
    const on = !audio.isMuted();
    els.soundBtn.classList.toggle('is-on', on);
    els.soundBtn.setAttribute('aria-pressed', String(on));
    els.soundBtn.setAttribute('aria-label', on ? 'Mute sound cues' : 'Enable sound cues');
    els.soundBtn.title = on ? 'Sound cues on — click to mute' : 'Sound cues muted — click to enable';
  }

  function bindControls() {
    if (els.soundBtn) {
      els.soundBtn.addEventListener('click', function () {
        audio.setMuted(!audio.isMuted());
        syncSoundButton();
        if (!audio.isMuted()) audio.play('chime');
      });
    }

    if (els.resetBtn) {
      els.resetBtn.addEventListener('click', function () {
        if (state.completed.size === 0) {
          toast('Nothing to reset — today is already clean.', { tone: 'info', duration: 3000 });
          return;
        }
        const ok = window.confirm('Reset today’s completed steps? Server session logs are kept.');
        if (!ok) return;
        state.completed.clear();
        saveProgress();
        updateRail();
        renderRoute();
        toast('Today’s checklist reset.', { tone: 'info', duration: 3500 });
      });
    }

    document.addEventListener('click', function (event) {
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      if (actionEl.dataset.action === 'guided') {
        event.preventDefault();
        toggleGuided();
      }
    });

    window.addEventListener('hashchange', renderRoute);

    document.addEventListener('keydown', function (event) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const tag = target && target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (target && target.isContentEditable)) {
        return;
      }
      if (/^[1-9]$/.test(event.key) && state.protocol) {
        const step = state.protocol.steps[Number(event.key) - 1];
        if (step) navigate('#step/' + step.id);
      }
      if (event.key === 'g' || event.key === 'G') toggleGuided();
    });

    window.setInterval(function () {
      const today = dateKey();
      if (today !== state.today) {
        state.today = today;
        state.completed = new Set();
        saveProgress();
        updateRail();
        renderRoute();
        toast('New day — protocol progress reset.', { tone: 'info', duration: 4500 });
      }
    }, 60000);
  }

  /* ---------------------------- boot ----------------------------- */

  function renderFatal(message) {
    clear(els.stage);
    els.stage.append(
      h(
        'div',
        { class: 'fatal' },
        h('h2', null, 'Could not load the protocol'),
        h('p', null, message),
        h(
          'button',
          {
            type: 'button',
            class: 'btn primary',
            onClick: function () {
              window.location.reload();
            },
          },
          'Retry'
        )
      )
    );
  }

  function init() {
    if (state.initialized || !state.protocol) return;
    state.initialized = true;
    loadProgress();
    renderRail();
    syncSoundButton();
    updateServerChip(state.serverSummary || localSessionSummary());
    renderRoute();
  }

  function boot() {
    bindControls();
    syncServerSummary();

    fetch('/protocol.json', { headers: { accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (protocol) {
        if (!protocol || !Array.isArray(protocol.steps) || protocol.steps.length === 0) {
          throw new Error('Protocol payload is empty.');
        }
        state.protocol = protocol;
        init();
      })
      .catch(function (err) {
        renderFatal(String(err && err.message ? err.message : err));
      });
  }

  /* Optional: pull the shared counter from the Express server when present. */
  function syncServerSummary() {
    fetch('/api/sessions', { headers: { accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (summary) {
        if (summary && typeof summary.today === 'number') updateServerChip(summary);
      })
      .catch(function () {
        /* static deployment — keep the on-device summary */
      });
  }

  boot();
})();
