# Super-Protocol

A minimal timer for the four software-worthy tools in Dr. Andrew Huberman's
[Neuroplasticity Super-Protocol](https://www.hubermanlab.com/newsletter/teach-and-learn-better-with-a-neuroplasticity-super-protocol):

1. **Get Alert** — cyclic breathing, empty-lung and full-lung holds.
2. **Get Focused** — visual fixation, 30/45/60 seconds.
3. **Learning Bout** — a hard 25/50/90-minute ceiling.
4. **NSDR** — 10/20/30 minutes of non-sleep deep rest.

Everything else in the newsletter (repetitions, ~15% errors, micro-rests,
random rewards, sleep) happens live, in the real session.

## Design

The interface follows a small set of UX laws instead of adding features:

- **Hick / Choice Overload** — one primary action, at most three presets.
- **Fitts / Doherty** — targets are at least 44 px and feedback is immediate.
- **Chunking / Common Region** — steps, timer, controls, and notes are grouped.
- **Goal-Gradient / Zeigarnik** — progress is always visible; unfinished steps stay salient.
- **One tap per step** — the timer or **Mark done** completes a step and moves to
  the next unfinished one; there is no Next button.
- **Reversibility** — a status line names what was completed, and **Undo** takes it
  back in one tap.
- **Peak-End** — finishing is a chime, a brief "Complete", then the next step is ready.
- **Prägnanz / Occam** — one orb, one timer, no decoration that does not carry meaning.
- **Postel** — a broken or stale local payload becomes a clean day, never an error.
- **Paradox of the Active User** — sensible defaults are preselected; no setup screen.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS v4
- Local storage only — no account, no backend, no cookies

## Structure

```
app/                  layout, page, Tailwind entry
components/
  protocol-app.tsx    the single view
lib/
  protocol.ts         protocol data + pure helpers (tested)
  use-protocol.ts     timer, persistence, sound, keyboard
tests/                node:test suite for the pure logic
```

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run check      # typecheck + tests
npm run build
```

## Checks

`npm run check` covers typecheck and tests; `npm run build` proves the
production build. Two gates enforce them:

- **GitHub Actions** — `.github/workflows/ci.yml` runs both on every push to
  `main` and every pull request.
- **pre-push hook** — `.githooks/pre-push` blocks a push when checks or the build
  fail, when the branch is behind `origin`, or when GitHub cannot be reached.
  Enable it once per clone:

  ```bash
  git config core.hooksPath .githooks
  ```

## Deploy

Pushed to `main`; Vercel builds and deploys automatically. No environment
variables and no server runtime are required.
