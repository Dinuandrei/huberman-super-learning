'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  STEPS,
  buildPhases,
  completeStep,
  dayKey,
  emptyState,
  nextOpenIndex,
  phaseAt,
  readState,
  totalSeconds,
  unmarkStep,
  type ProtocolState,
  type StepId,
} from './protocol';

const STATE_KEY = 'super-protocol.v1';
const SOUND_KEY = 'super-protocol.sound';

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* private mode — stay usable */
    }
  },
};

export function useProtocol() {
  const [hydrated, setHydrated] = useState(false);
  const [state, setState] = useState<ProtocolState>({ date: '', done: [] });
  const [stepIndex, setStepIndex] = useState(0);
  const [presetIndex, setPresetIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [lastCompleted, setLastCompleted] = useState<{ id: StepId; title: string } | null>(null);

  const step = STEPS[stepIndex];
  const phases = useMemo(() => buildPhases(step, presetIndex), [step, presetIndex]);
  const total = totalSeconds(phases);
  const phase = phaseAt(phases, elapsed);
  const finished = elapsed >= total;

  const soundRef = useRef(false);
  soundRef.current = soundOn;
  const audioRef = useRef<AudioContext | null>(null);
  const completionRef = useRef('');
  const lastPhaseRef = useRef(-1);
  const lastMarkRef = useRef(0);
  const pendingAdvanceRef = useRef<number | null>(null);

  const clearPendingAdvance = useCallback(() => {
    if (pendingAdvanceRef.current !== null) {
      window.clearTimeout(pendingAdvanceRef.current);
      pendingAdvanceRef.current = null;
    }
  }, []);

  useEffect(() => () => clearPendingAdvance(), [clearPendingAdvance]);

  /* Load once on mount (SSR renders the neutral default, so no mismatch). */
  useEffect(() => {
    const today = dayKey();
    const loaded = readState(store.get(STATE_KEY), today);
    setState(loaded);
    setSoundOn(store.get(SOUND_KEY) === '1');
    const firstOpen = STEPS.findIndex((entry) => !loaded.done.includes(entry.id));
    setStepIndex(firstOpen === -1 ? 0 : firstOpen);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) store.set(STATE_KEY, JSON.stringify(state));
  }, [state, hydrated]);

  useEffect(() => {
    if (hydrated) store.set(SOUND_KEY, soundOn ? '1' : '0');
  }, [soundOn, hydrated]);

  /* Another tab is the same user: mirror its writes instead of going stale. */
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STATE_KEY) setState(readState(event.newValue, dayKey()));
      else if (event.key === SOUND_KEY) setSoundOn(event.newValue === '1');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  /* Clock: one interval, wall-clock based so background tabs stay accurate. */
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const delta = (now - last) / 1000;
      last = now;
      setElapsed((previous) => Math.min(total, previous + delta));
    }, 200);
    return () => window.clearInterval(id);
  }, [running, total]);

  const tone = useCallback((frequency = 660, duration = 0.08, volume = 0.05) => {
    if (!soundRef.current) return;
    try {
      const Ctor =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      audioRef.current = audioRef.current ?? new Ctor();
      const context = audioRef.current;
      if (context.state === 'suspended') void context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.value = volume;
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
      oscillator.stop(context.currentTime + duration + 0.02);
    } catch {
      /* audio is optional */
    }
  }, []);

  const finishChime = useCallback(() => {
    tone(660, 0.1);
    window.setTimeout(() => tone(880, 0.16), 140);
  }, [tone]);

  /** Move to the next unfinished step; stay put when the day is complete. */
  const advanceFrom = useCallback(
    (id: StepId) => {
      const doneIds = state.done.includes(id) ? state.done : [...state.done, id];
      const next = nextOpenIndex(doneIds, stepIndex);
      if (next === null) return;
      setRunning(false);
      setStepIndex(next);
      setPresetIndex(0);
      setElapsed(0);
      completionRef.current = '';
      lastPhaseRef.current = -1;
    },
    [state.done, stepIndex]
  );

  /* Completion: mark once, chime once, then let the peak land before advancing. */
  useEffect(() => {
    if (!running || elapsed < total) return;
    const key = step.id + ':' + presetIndex + ':' + total;
    setRunning(false);
    if (completionRef.current === key) return;
    completionRef.current = key;
    setState((previous) => completeStep(previous, step.id));
    setLastCompleted({ id: step.id, title: step.title });
    finishChime();
    clearPendingAdvance();
    pendingAdvanceRef.current = window.setTimeout(() => {
      pendingAdvanceRef.current = null;
      advanceFrom(step.id);
    }, 1200);
  }, [
    running,
    elapsed,
    total,
    step.id,
    step.title,
    presetIndex,
    finishChime,
    clearPendingAdvance,
    advanceFrom,
  ]);

  /* Phase cue on transitions inside a multi-phase step (the breathwork). */
  const phaseIndex = phase?.index ?? -1;
  useEffect(() => {
    const previous = lastPhaseRef.current;
    if (running && phases.length > 1 && previous !== -1 && phaseIndex !== previous) {
      tone(620, 0.05, 0.03);
    }
    lastPhaseRef.current = phaseIndex;
  }, [phaseIndex, running, phases.length, tone]);

  const selectStep = useCallback(
    (index: number) => {
      if (index === stepIndex) return;
      clearPendingAdvance();
      lastMarkRef.current = 0;
      setLastCompleted(null);
      setRunning(false);
      setStepIndex(index);
      setPresetIndex(0);
      setElapsed(0);
      completionRef.current = '';
      lastPhaseRef.current = -1;
    },
    [stepIndex, clearPendingAdvance]
  );

  const selectPreset = useCallback(
    (index: number) => {
      if (running || index === presetIndex) return;
      clearPendingAdvance();
      lastMarkRef.current = 0;
      setPresetIndex(index);
      setElapsed(0);
      completionRef.current = '';
      lastPhaseRef.current = -1;
    },
    [running, presetIndex, clearPendingAdvance]
  );

  const startPause = useCallback(() => {
    if (running) {
      setRunning(false);
      return;
    }
    clearPendingAdvance();
    lastMarkRef.current = 0;
    setLastCompleted(null);
    const today = dayKey();
    setState((previous) => (previous.date === today ? previous : emptyState(today)));
    setElapsed((previous) => (previous >= total ? 0 : previous));
    completionRef.current = '';
    lastPhaseRef.current = -1;
    setRunning(true);
  }, [running, total, clearPendingAdvance]);

  const reset = useCallback(() => {
    clearPendingAdvance();
    lastMarkRef.current = 0;
    setRunning(false);
    setElapsed(0);
    completionRef.current = '';
    lastPhaseRef.current = -1;
  }, [clearPendingAdvance]);

  const markDone = useCallback(() => {
    /* Two fast taps must not complete two steps. */
    const now = performance.now();
    if (now - lastMarkRef.current < 400) return;
    lastMarkRef.current = now;
    clearPendingAdvance();
    setRunning(false);
    setElapsed(total);
    completionRef.current = step.id + ':' + presetIndex + ':' + total;
    setState((previous) => completeStep(previous, step.id));
    setLastCompleted({ id: step.id, title: step.title });
    finishChime();
    advanceFrom(step.id);
  }, [step.id, step.title, presetIndex, total, finishChime, clearPendingAdvance, advanceFrom]);

  const unmarkDone = useCallback(() => {
    clearPendingAdvance();
    lastMarkRef.current = 0;
    setState((previous) => unmarkStep(previous, step.id));
    setLastCompleted((previous) => (previous && previous.id === step.id ? null : previous));
  }, [step.id, clearPendingAdvance]);

  /** One tap takes back the completion and returns to that step. */
  const undoLast = useCallback(() => {
    if (!lastCompleted) return;
    clearPendingAdvance();
    lastMarkRef.current = 0;
    const index = STEPS.findIndex((entry) => entry.id === lastCompleted.id);
    setState((previous) => unmarkStep(previous, lastCompleted.id));
    if (index !== -1) {
      setStepIndex(index);
      setPresetIndex(0);
      setElapsed(0);
      setRunning(false);
      completionRef.current = '';
      lastPhaseRef.current = -1;
    }
    setLastCompleted(null);
  }, [lastCompleted, clearPendingAdvance]);

  const toggleSound = useCallback(() => setSoundOn((previous) => !previous), []);

  /* Keyboard: the app is usable before anyone reads a manual. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || target?.isContentEditable) return;
      const digit = event.code.match(/^(?:Digit|Numpad)([1-4])$/);
      if (event.code === 'Space') {
        /* Space belongs to the focused control: button click, link, details summary. */
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return;
        event.preventDefault();
        startPause();
      } else if (event.code === 'KeyR' || event.key.toLowerCase() === 'r') {
        /* Physical key, so the shortcut survives AZERTY, Cyrillic, and other layouts. */
        reset();
      } else if (digit) {
        selectStep(Number(digit[1]) - 1);
      } else if (/^[1-4]$/.test(event.key)) {
        selectStep(Number(event.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startPause, reset, selectStep]);

  /* Midnight rollover while the tab stays open. */
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden) return;
      setState((previous) => (previous.date === dayKey() ? previous : emptyState()));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const isLastOpen =
    !state.done.includes(step.id) &&
    nextOpenIndex([...state.done, step.id], stepIndex) === null;

  return {
    step,
    stepIndex,
    presetIndex,
    total,
    elapsed,
    phase,
    finished,
    running,
    soundOn,
    done: state.done,
    lastCompleted,
    isLastOpen,
    selectStep,
    selectPreset,
    startPause,
    reset,
    markDone,
    unmarkDone,
    undoLast,
    toggleSound,
  };
}
