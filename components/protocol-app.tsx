'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { STEPS, formatTime, type PhaseKind } from '@/lib/protocol';
import { useProtocol } from '@/lib/use-protocol';

const ORB_SCALE: Record<PhaseKind | 'idle', number> = {
  idle: 0.9,
  in: 1.3,
  out: 0.82,
  'hold-empty': 0.72,
  'hold-full': 1.32,
  steady: 1,
};

const stepClass = (active: boolean): string =>
  [
    'grid min-h-12 w-full grid-cols-[24px_minmax(0,1fr)] items-center gap-2 rounded-[10px] border px-2.5 py-2 text-left text-[13px] transition-colors duration-150 md:min-w-[176px] md:grid-cols-[26px_minmax(0,1fr)_18px] md:gap-2.5 md:px-3 md:py-2.5 md:text-sm',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
    active
      ? 'border-line bg-panel text-ink'
      : 'border-transparent text-muted hover:bg-panel hover:text-ink',
  ].join(' ');

export default function ProtocolApp() {
  const {
    step,
    stepIndex,
    presetIndex,
    total,
    elapsed,
    phase,
    finished,
    running,
    soundOn,
    done,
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
  } = useProtocol();

  const startRef = useRef<HTMLButtonElement>(null);
  const completeRef = useRef<HTMLButtonElement>(null);

  /* After a manual completion, put the keyboard on the next action. */
  useEffect(() => {
    if (!lastCompleted) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.dataset.action === 'complete') {
      startRef.current?.focus({ preventScroll: true });
    }
  }, [lastCompleted]);

  const undo = () => {
    undoLast();
    requestAnimationFrame(() => completeRef.current?.focus({ preventScroll: true }));
  };

  const isDone = done.includes(step.id);
  const kind: PhaseKind | 'idle' = finished || elapsed === 0 ? 'idle' : (phase?.kind ?? 'idle');
  const percent = total > 0 ? Math.min(100, (elapsed / total) * 100) : 0;
  const phaseLabel = finished
    ? 'Complete'
    : running && phase
      ? phase.label
      : elapsed > 0
        ? 'Paused'
        : 'Ready';
  const allDone = done.length === STEPS.length;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-[1080px] flex-col gap-3 px-4 pt-6 pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:px-10 sm:pt-10 sm:pb-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Super-Protocol</h1>
          <p className="mt-1 text-sm text-muted">Alert → Focus → 90 minutes → NSDR</p>
        </div>
        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <span
            className={[
              'inline-flex min-h-8 items-center rounded-full border px-3 text-xs tabular-nums',
              allDone ? 'accent-border accent-text' : 'border-line bg-panel text-muted',
            ].join(' ')}
          >
            {done.length} / {STEPS.length} today
          </span>
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundOn}
            className="inline-flex min-h-10 items-center rounded-full border border-line bg-panel px-3 text-xs text-muted transition-colors duration-150 hover:border-[#343a42] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:text-accent"
          >
            Sound {soundOn ? 'on' : 'off'}
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1080px] flex-1 content-start grid-cols-1 items-start gap-4 px-4 pb-6 sm:gap-5 sm:px-10 sm:pb-8 md:grid-cols-[248px_minmax(0,1fr)]">
        <nav
          aria-label="Protocol steps"
          className="grid grid-cols-2 gap-1.5 md:flex md:flex-col md:overflow-visible md:pb-0"
        >
          {STEPS.map((entry, index) => {
            const active = index === stepIndex;
            const complete = done.includes(entry.id);
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => selectStep(index)}
                aria-current={active ? 'step' : undefined}
                className={stepClass(active)}
              >
                <span
                  className={[
                    'flex h-6 w-6 items-center justify-center rounded-full border text-[11px] tabular-nums',
                    active ? 'accent-border accent-text' : 'border-line',
                  ].join(' ')}
                >
                  {entry.num}
                </span>
                <span className={complete ? 'whitespace-nowrap text-[#7d838b] line-through decoration-[#3a4048]' : 'whitespace-nowrap'}>
                  {entry.title}
                </span>
                {complete ? <span className="sr-only"> done</span> : null}
                <span className="accent-text hidden text-right text-[13px] md:block" aria-hidden="true">
                  {complete ? '✓' : ''}
                </span>
              </button>
            );
          })}
        </nav>

        <section
          aria-labelledby="step-title"
          style={{ '--accent': step.accent } as CSSProperties}
          className="flex min-h-0 flex-col gap-3 rounded-2xl border border-line bg-panel p-4 sm:gap-[18px] sm:p-8 md:min-h-[540px]"
        >
          <p className="accent-text text-[11px] font-semibold tracking-[0.12em] uppercase">{step.tag}</p>
          <h2 id="step-title" className="-mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            {step.title}
          </h2>
          <p className="-mt-1.5 max-w-[56ch] text-[13px] text-muted sm:text-sm">{step.blurb}</p>

          <div className="flex items-center justify-center gap-4 py-1 sm:flex-col sm:gap-2.5 sm:py-2.5">
            <div
              className="accent-orb h-20 w-20 shrink-0 rounded-full border transition-transform ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none sm:h-28 sm:w-28"
              style={{
                transform: `scale(${ORB_SCALE[kind]})`,
                transitionDuration: kind === 'in' || kind === 'out' ? '2s' : '600ms',
                opacity: kind === 'idle' ? 0.55 : kind === 'steady' ? 0.9 : 1,
              }}
              aria-hidden="true"
            />
            <div className="flex flex-col items-start gap-0.5 sm:items-center sm:gap-2.5">
              <p className="min-h-[20px] text-[13px] text-muted sm:min-h-[22px]" aria-live="polite">
                {phaseLabel}
              </p>
              <p className="font-mono text-[clamp(44px,12vw,56px)] leading-none font-semibold tracking-tighter tabular-nums sm:text-[clamp(52px,9vw,74px)]">
                {formatTime(total - elapsed)}
              </p>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="Step progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(percent)}
            className="h-1 overflow-hidden rounded-full bg-[#1c2025]"
          >
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200 ease-linear motion-reduce:transition-none"
              style={{ width: percent + '%' }}
            />
          </div>

          <div role="group" aria-label="Duration" className="flex flex-wrap gap-2">
            {step.presets.map((preset, index) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => selectPreset(index)}
                aria-pressed={index === presetIndex}
                disabled={running}
                className={[
                  'min-h-11 rounded-full border px-3.5 text-[13px] transition-colors duration-150',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                  'disabled:cursor-not-allowed disabled:opacity-40',
                  index === presetIndex
                    ? 'accent-soft text-ink'
                    : 'border-line text-muted hover:border-[#343a42] hover:text-ink',
                ].join(' ')}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 sm:gap-2.5">
            <button
              ref={startRef}
              type="button"
              onClick={startPause}
              data-action="start"
              style={{ backgroundColor: 'var(--accent)', borderColor: 'var(--accent)' }}
              className="min-h-11 flex-1 rounded-[10px] border px-3 text-sm font-semibold whitespace-nowrap text-[#08110d] transition-[filter] duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:min-w-[132px] sm:flex-none sm:px-4.5"
            >
              {running ? 'Pause' : 'Start'}
            </button>
            {(running || elapsed > 0) && (
              <button
                type="button"
                onClick={reset}
                className="min-h-11 rounded-[10px] border border-line bg-panel2 px-3 text-sm font-semibold whitespace-nowrap transition-colors duration-150 hover:border-[#343a42] hover:bg-[#1b1f24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:px-4.5"
              >
                Reset
              </button>
            )}
            <button
              ref={completeRef}
              type="button"
              onClick={isDone ? unmarkDone : markDone}
              data-action="complete"
              aria-label={
                isDone
                  ? `Undo ${step.title} done`
                  : isLastOpen
                    ? `Finish ${step.title}`
                    : `Mark ${step.title} done and continue`
              }
              className="min-h-11 rounded-[10px] border border-transparent px-2 text-sm font-medium whitespace-nowrap text-muted transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:px-3"
            >
              {isDone ? 'Undo' : isLastOpen ? 'Finish' : 'Mark done'}
            </button>
          </div>

          {lastCompleted ? (
            <div
              role="status"
              className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] border border-line bg-panel2 px-3 py-1.5 text-[13px] text-muted"
            >
              <span className="accent-text" aria-hidden="true">
                ✓
              </span>
              <p className="min-w-0 flex-1">
                <span className="text-ink">{lastCompleted.title}</span> done
                {allDone ? ' — all four steps complete today' : ''}
              </p>
              <button
                type="button"
                onClick={undo}
                aria-label={`Undo ${lastCompleted.title} done`}
                className="min-h-10 rounded-[8px] px-2 text-[13px] font-medium text-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                Undo
              </button>
            </div>
          ) : allDone ? (
            <p
              role="status"
              className="rounded-[10px] border border-line bg-panel2 px-3 py-2 text-[13px] text-muted"
            >
              All four steps done today.
            </p>
          ) : null}

          <details className="mt-auto border-t border-line pt-4 text-sm text-muted">
            <summary className="cursor-pointer font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
              How to do it
            </summary>
            <ol className="mt-3 grid list-decimal gap-1.5 pl-5">
              {step.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ol>
          </details>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-[1080px] flex-wrap gap-x-4 gap-y-1.5 px-4 pb-6 text-xs text-[#6f757d] sm:px-10 sm:pb-8">
        <span>
          Behavioral tools only — not medical advice. Based on{' '}
          <a
            href="https://www.hubermanlab.com/newsletter/teach-and-learn-better-with-a-neuroplasticity-super-protocol"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline-offset-2 hover:underline"
          >
            Huberman Lab
          </a>
          .
        </span>
        <span className="hidden tabular-nums sm:ml-auto sm:inline">Space start/pause · R reset · 1–4 step</span>
      </footer>
    </div>
  );
}
