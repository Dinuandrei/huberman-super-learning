/* Domain: the protocol, its phases, and pure state helpers. No React, no DOM. */

export type StepId = 'alert' | 'focus' | 'bout' | 'nsdr';

export type PhaseKind = 'in' | 'out' | 'hold-empty' | 'hold-full' | 'steady';

export interface Phase {
  label: string;
  seconds: number;
  kind: PhaseKind;
}

export interface Preset {
  label: string;
  value: number;
}

export interface Step {
  id: StepId;
  num: number;
  title: string;
  tag: string;
  accent: string;
  blurb: string;
  presets: Preset[];
  phases: (value: number) => Phase[];
  notes: string[];
}

export interface ProtocolState {
  date: string;
  done: StepId[];
}

const breath = (breaths: number): Phase[] => {
  const phases: Phase[] = [];
  for (let index = 0; index < breaths; index += 1) {
    phases.push({ label: 'Inhale', seconds: 2, kind: 'in' });
    phases.push({ label: 'Exhale', seconds: 2, kind: 'out' });
  }
  phases.push({ label: 'Hold — lungs empty', seconds: 15, kind: 'hold-empty' });
  phases.push({ label: 'Hold — lungs full', seconds: 15, kind: 'hold-full' });
  return phases;
};

const steady = (label: string, seconds: number): Phase[] => [{ label, seconds, kind: 'steady' }];

export const STEPS: Step[] = [
  {
    id: 'alert',
    num: 1,
    title: 'Get Alert',
    tag: 'Trigger',
    accent: '#a78bfa',
    blurb: 'One round of cyclic breathing to raise alertness before you touch the material.',
    presets: [
      { label: '25 breaths', value: 25 },
      { label: '30 breaths', value: 30 },
    ],
    phases: breath,
    notes: [
      'Inhale through the nose, exhale through the mouth.',
      'After the last exhale, hold with lungs empty for 15–60 seconds.',
      'Take one full inhale and hold; breathe normally as soon as you feel the urge.',
    ],
  },
  {
    id: 'focus',
    num: 2,
    title: 'Get Focused',
    tag: 'Prime',
    accent: '#7cf5c8',
    blurb: 'Mental focus follows visual focus. Lock your eyes on one point, then start the task.',
    presets: [
      { label: '30 sec', value: 30 },
      { label: '45 sec', value: 45 },
      { label: '60 sec', value: 60 },
    ],
    phases: (seconds) => steady('Fix your gaze', seconds),
    notes: [
      'Stare at a point on the wall, screen or object. Blink as needed.',
      'The effort you feel is top-down attentional engagement.',
      'Then move directly into the task. Expect focus to flicker.',
    ],
  },
  {
    id: 'bout',
    num: 3,
    title: 'Learning Bout',
    tag: 'Ceiling',
    accent: '#b8f26b',
    blurb: 'Ninety minutes is the ceiling for intense focus. Shorter bouts are fine; then take a break.',
    presets: [
      { label: '25 min', value: 25 },
      { label: '50 min', value: 50 },
      { label: '90 min', value: 90 },
    ],
    phases: (minutes) => steady('Deep work', minutes * 60),
    notes: [
      'Space intense bouts 2–3 or more hours apart.',
      'Aim for roughly 15% errors, then retry immediately.',
      'Take a random 10-second pause every ~2 minutes.',
    ],
  },
  {
    id: 'nsdr',
    num: 4,
    title: 'NSDR',
    tag: 'Consolidate',
    accent: '#7aa8ff',
    blurb: 'Within an hour of finishing, drop into non-sleep deep rest to accelerate learning.',
    presets: [
      { label: '10 min', value: 10 },
      { label: '20 min', value: 20 },
      { label: '30 min', value: 30 },
    ],
    phases: (minutes) => steady('Rest and breathe', minutes * 60),
    notes: [
      'Do it within 1 hour of completing the learning bout.',
      'Options: a brief nap, an NSDR/Yoga Nidra script, or self-hypnosis.',
      'Treat it as part of the session, not optional recovery.',
    ],
  },
];

const STEP_IDS = new Set<string>(STEPS.map((step) => step.id));

const isStepId = (value: unknown): value is StepId =>
  typeof value === 'string' && STEP_IDS.has(value);

export const buildPhases = (step: Step, presetIndex: number): Phase[] => {
  const index = Math.max(0, Math.min(presetIndex, step.presets.length - 1));
  return step.phases(step.presets[index].value);
};

export const totalSeconds = (phases: Phase[]): number =>
  phases.reduce((sum, phase) => sum + phase.seconds, 0);

export const formatTime = (seconds: number): string => {
  const total = Math.max(0, Math.ceil(seconds));
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
};

export interface ActivePhase {
  index: number;
  label: string;
  kind: PhaseKind;
}

export const phaseAt = (phases: Phase[], elapsed: number): ActivePhase | null => {
  let offset = elapsed;
  for (let index = 0; index < phases.length; index += 1) {
    if (offset < phases[index].seconds) {
      return { index, label: phases[index].label, kind: phases[index].kind };
    }
    offset -= phases[index].seconds;
  }
  return null;
};

export const dayKey = (date = new Date()): string => {
  const value = date instanceof Date ? date : new Date(date);
  return (
    value.getFullYear() +
    '-' +
    String(value.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(value.getDate()).padStart(2, '0')
  );
};

export const emptyState = (today = dayKey()): ProtocolState => ({ date: today, done: [] });

export const readState = (raw: string | null, today = dayKey()): ProtocolState => {
  try {
    const value = JSON.parse(raw ?? '');
    if (!value || value.date !== today || !Array.isArray(value.done)) return emptyState(today);
    const ids: unknown[] = value.done;
    const done: StepId[] = Array.from(new Set(ids.filter(isStepId)));
    return { date: today, done };
  } catch {
    return emptyState(today);
  }
};

export const completeStep = (state: ProtocolState, id: StepId, today = dayKey()): ProtocolState => {
  const base = state.date === today ? state : emptyState(today);
  return base.done.includes(id) ? base : { date: today, done: [...base.done, id] };
};

export const unmarkStep = (state: ProtocolState, id: StepId, today = dayKey()): ProtocolState => {
  const base = state.date === today ? state : emptyState(today);
  return base.done.includes(id)
    ? { date: today, done: base.done.filter((entry) => entry !== id) }
    : base;
};

/** Next unfinished step after `from`, wrapping once; null when the day is complete. */
export const nextOpenIndex = (done: readonly StepId[], from: number): number | null => {
  const start = ((from % STEPS.length) + STEPS.length) % STEPS.length;
  for (let offset = 1; offset <= STEPS.length; offset += 1) {
    const index = (start + offset) % STEPS.length;
    if (!done.includes(STEPS[index].id)) return index;
  }
  return null;
};
