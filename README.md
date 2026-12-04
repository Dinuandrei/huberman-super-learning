# Neuroplasticity Super-Protocol — four tools

An interactive implementation of Dr. Andrew Huberman's
[Teach & Learn Better with a Neuroplasticity Super-Protocol](https://www.hubermanlab.com/newsletter/teach-and-learn-better-with-a-neuroplasticity-super-protocol)
(Neural Network newsletter, October 29, 2021), reduced to the parts that
actually benefit from software.

## The four tools

| # | Tool | What it does |
|---|------|--------------|
| 1 | **Get Alert** | Guided cyclic breathwork: 25–30 nose-in/mouth-out breaths, then empty-lung and full-lung holds with an animated breathing orb. |
| 2 | **Get Focused** | Visual-fixation timer (30/45/60 s) with a narrowing attention tunnel and progress ring. |
| 3 | **Limit Sessions to 90 Minutes** | A clean 90-minute ceiling timer with 25/50/90-minute presets, 2–3 h spacing guard and the 270 min/day budget. |
| 4 | **Do NSDR After a Bout** | 10/20/30-minute NSDR with a breathing orb, body-scan cues and optional browser voice cues. |

The guided run is simply **alert → focus → 90-minute bout → NSDR**.
Completion is tracked for the day and resets at midnight.

## Off-app by design

These newsletter steps are intentionally not interactive tools — they are
behaviors you run live in the real learning session:

- **3. Generate repetitions** — repeat the process slightly faster than reflexive.
- **4. Expect & embrace errors** — aim for roughly 15% errors, then retry immediately.
- **5. Insert micro-rests** — a random 10-second pause per ~2 minutes of learning.
- **6. Random intermittent reward** — keep payoff unpredictable.
- **9. Deep sleep** — non-negotiable, and the actual rewiring window.

A one-line reminder in the bout tool covers 3–6 while the timer runs. Sleep is
called out in the overview and NSDR copy, but has no tracker.

## Run it

```bash
npm install
npm run dev          # ts-node, http://localhost:3000
# or
npm run build && npm start
```

`PORT` and `HOST` are respected. Production output goes to `dist/`.

## Deploy to Vercel

The site is deployed as **static files** — Vercel serverless functions cannot
hold the Socket.IO connection or write `data/sessions.json`. The build compiles
the protocol and exports it to `public/protocol.json`; progress and the session
log live in `localStorage`, so no backend is required.

```bash
npm run build
npx vercel --prod
```

`vercel.json` already sets the build command, `public/` as the output directory
and the security headers. The first deploy also works from a Git import — Vercel
runs `npm run build` and serves `public/`.

The optional Express server still runs locally (`npm run dev`) with the API and
Socket.IO; the browser simply prefers `/api/sessions` when it answers and falls
back to the on-device log otherwise.

## What's in the app

- **Guided run** — alert → focus → bout → NSDR with completion tracking.
- **Today's progress** — a four-item checklist in `localStorage`, reset at midnight.
- **Animated everything** — canvas neural background, breathing orbs, progress rings, staged reveals and a completion burst; full `prefers-reduced-motion` path.
- **Sound** — cues synthesized with WebAudio (no audio assets); NSDR speech cues are optional.
- **Session log** — completed sessions are stored on the device and, when the Express server is running, also posted to `data/sessions.json`.
- **Live sync** — the local server broadcasts new session summaries over Socket.IO; the static build uses the on-device log instead.
- **Mobile** — the rail becomes a horizontal step scroller; rings scale to the viewport.

## API

| Method | Route | Purpose |
|--------|-------|---------|
| `GET` | `/health` | Liveness + step ids |
| `GET` | `/api/protocol` | The four-tool payload and defaults |
| `GET` | `/api/sessions` | Today/week/total summary + recent entries |
| `POST` | `/api/sessions` | `{ type, minutes, meta? }` — logs a completed session |

Allowed session types: `alert`, `focus`, `bout`, `nsdr`, `custom`.

## Checks

```bash
npm run typecheck    # server TypeScript
npm run check        # typecheck + syntax-check every browser script
npm run build
```

Behavioral tools only — not medical advice.
