// ---------------------------------------------------------------------------
// Protocol types + payload shared by the dev server and the static export.
// ---------------------------------------------------------------------------

export interface ProtocolStep {
  id: StepId;
  num: number;
  title: string;
  kicker: string;
  duration: string;
  summary: string;
  bullets: string[];
  science: string;
  nonNegotiable: boolean;
  widget: WidgetId;
  accent: string;
}

export type StepId = 'alert' | 'focus' | 'bout' | 'nsdr';

export type WidgetId = 'breath' | 'focus' | 'bout' | 'nsdr';

export interface ProtocolPayload {
  slug: string;
  title: string;
  subtitle: string;
  source: string;
  published: string;
  readTime: string;
  nonNegotiables: StepId[];
  defaults: Record<string, number>;
  steps: ProtocolStep[];
}

export const STEPS: ProtocolStep[] = [
  {
    id: 'alert',
    num: 1,
    title: 'Get Alert',
    kicker: 'Trigger',
    duration: '2–4 min',
    summary:
      'Neuroplasticity starts with alertness. Raise epinephrine with a short cyclic-breathing round before you ever touch the material.',
    bullets: [
      'Take 25–30 deep breaths: inhale through the nose, exhale through the mouth.',
      'Exhale all your air, then hold with lungs empty for 15–60 seconds.',
      'Inhale once and hold. Do not force it — breathe normally the moment you feel the urge.',
      'Optional but useful: do this before a learning bout, with or without caffeine.',
    ],
    science:
      'Alertness is the gate. Epinephrine (adrenaline) in the brain and body signals that the next few minutes matter, which is the precondition for plasticity.',
    nonNegotiable: true,
    widget: 'breath',
    accent: '#a78bfa',
  },
  {
    id: 'focus',
    num: 2,
    title: 'Get Focused',
    kicker: 'Prime',
    duration: '1 min',
    summary:
      'Mental focus follows visual focus. Lock your eyes on a single point, then carry that top-down attention into the task.',
    bullets: [
      'Stare at a point on the wall, screen or object for 30–60 seconds. Blink as needed.',
      'The effort you feel is top-down attentional engagement — acetylcholine at work.',
      'Then move directly into the task. Expect focus to flicker, especially early.',
      'Phone off and out of the room; browsers closed or limited to essential tabs.',
    ],
    science:
      'Gaze stabilization recruits top-down attentional circuits and acetylcholine release, priming the same circuitry you need for deliberate practice.',
    nonNegotiable: true,
    widget: 'focus',
    accent: '#7cf5c8',
  },
  {
    id: 'bout',
    num: 3,
    title: 'Limit Sessions to 90 Minutes',
    kicker: 'Guardrail',
    duration: '≤ 90 min',
    summary:
      'Ninety minutes is about the ceiling for intense focus. Then break, and put 2–3 hours between intense bouts.',
    bullets: [
      'Shorter bouts are fine; after ~90 minutes, take a break.',
      'Space intense learning bouts 2–3 or more hours apart.',
      'Most people cannot sustain more than ~270 minutes of intense bouts per day.',
      'Repetitions, ~15% errors, random 10-second pauses and unpredictable rewards happen live — this timer just holds the ceiling.',
    ],
    science:
      'Sustained intense focus degrades with time. A hard ceiling protects the quality of each repetition and the consolidation that follows.',
    nonNegotiable: false,
    widget: 'bout',
    accent: '#b8f26b',
  },
  {
    id: 'nsdr',
    num: 4,
    title: 'Do NSDR After a Bout',
    kicker: 'Consolidation',
    duration: '10–30 min',
    summary:
      'Within an hour of finishing, drop into non-sleep deep rest: a nap, Yoga Nidra, or self-hypnosis. It accelerates learning.',
    bullets: [
      'Do it within 1 hour of completing the learning bout.',
      'Options: a brief 20-minute nap, an NSDR/Yoga Nidra script, or self-hypnosis.',
      'Human studies show shallow naps and NSDR enhance the rate and depth of learning.',
      'Treat it as part of the session, not as optional recovery.',
    ],
    science:
      'NSDR and shallow sleep are when neural circuits begin to rewire. The learning bout is the trigger; rest is where the change gets written.',
    nonNegotiable: false,
    widget: 'nsdr',
    accent: '#7aa8ff',
  },
];

export const PROTOCOL: ProtocolPayload = {
  slug: 'neuroplasticity-super-protocol',
  title: 'Teach & Learn Better',
  subtitle:
    'A four-tool neuroplasticity protocol: get alert, get focused, hold a hard 90-minute ceiling, then drop into NSDR. The repetitions, errors, micro-rests and rewards happen live, in the real learning session.',
  source:
    'https://www.hubermanlab.com/newsletter/teach-and-learn-better-with-a-neuroplasticity-super-protocol',
  published: 'October 29, 2021',
  readTime: '7 min read',
  nonNegotiables: ['alert', 'focus'],
  defaults: {
    breaths: 25,
    focusSeconds: 45,
    boutMinutes: 90,
    dailyMaxMinutes: 270,
    spacingHours: 2.5,
    nsdrMinutes: 20,
  },
  steps: STEPS,
};
