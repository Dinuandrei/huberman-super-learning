import express, { Express, Request, Response } from 'express';
import http from 'http';
import { Server, Socket } from 'socket.io';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { PROTOCOL, STEPS, ProtocolPayload, ProtocolStep, StepId, WidgetId } from './protocol';
export type { ProtocolStep, StepId, WidgetId, ProtocolPayload } from './protocol';

// ---------------------------------------------------------------------------
// Session persistence types
// ---------------------------------------------------------------------------

export type SessionType = 'alert' | 'focus' | 'bout' | 'nsdr' | 'custom';

interface SessionLog {
  id: string;
  type: SessionType;
  minutes: number;
  completedAt: string;
  meta?: Record<string, unknown>;
}

interface SessionSummary {
  today: number;
  todayMinutes: number;
  week: number;
  total: number;
  recent: SessionLog[];
}

const SESSION_TYPES = new Set<SessionType>(['alert', 'focus', 'bout', 'nsdr', 'custom']);

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'sessions.json');
const MAX_SESSIONS = 5000;

function localDateKey(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function loadSessions(): SessionLog[] {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    const parsed: unknown = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is SessionLog => {
      if (typeof entry !== 'object' || entry === null) return false;
      const e = entry as Partial<SessionLog>;
      return typeof e.id === 'string' && typeof e.type === 'string' && typeof e.minutes === 'number';
    });
  } catch (err) {
    console.warn('Could not read sessions store; starting empty.', err);
    return [];
  }
}

let sessions: SessionLog[] = loadSessions();

function saveSessions(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(sessions.slice(-MAX_SESSIONS), null, 2));
  } catch (err) {
    console.warn('Could not persist sessions.', err);
  }
}

function summarize(): SessionSummary {
  const now = new Date();
  const todayKey = localDateKey(now);
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const today = sessions.filter((s) => localDateKey(s.completedAt) === todayKey);
  return {
    today: today.length,
    todayMinutes: Math.round(today.reduce((sum, s) => sum + s.minutes, 0)),
    week: sessions.filter((s) => new Date(s.completedAt).getTime() >= weekAgo).length,
    total: sessions.length,
    recent: sessions.slice(-12).reverse(),
  };
}

// ---------------------------------------------------------------------------
// App setup
// ---------------------------------------------------------------------------

const app: Express = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: false } });

app.use(express.json({ limit: '32kb' }));

function resolvePublicDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'public'),
    path.resolve(__dirname, '..', 'public'),
    path.resolve(__dirname, '..', '..', 'public'),
  ];
  return candidates.find((candidate) => fs.existsSync(path.join(candidate, 'index.html'))) ?? candidates[0];
}

const publicDir = resolvePublicDir();
app.use(express.static(publicDir, { maxAge: '1h', extensions: ['html'] }));

app.get('/health', (_req: Request, res: Response): void => {
  res.json({ status: 'ok', steps: STEPS.map((s) => s.id), version: 2 });
});

app.get('/api/protocol', (_req: Request, res: Response): void => {
  res.json(PROTOCOL);
});

app.get('/api/sessions', (req: Request, res: Response): void => {
  const limitRaw = Number(req.query.limit ?? 50);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 500) : 50;
  res.json({ ...summarize(), entries: sessions.slice(-limit).reverse() });
});

app.post('/api/sessions', (req: Request, res: Response): void => {
  const body = req.body as Partial<SessionLog> | undefined;
  const type = String(body?.type ?? '') as SessionType;
  const minutes = Number(body?.minutes);

  if (!SESSION_TYPES.has(type)) {
    res.status(400).json({ ok: false, error: 'Unknown session type.' });
    return;
  }
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 600) {
    res.status(400).json({ ok: false, error: 'minutes must be between 0 and 600.' });
    return;
  }

  const entry: SessionLog = {
    id: crypto.randomUUID(),
    type,
    minutes: Math.round(minutes * 10) / 10,
    completedAt: new Date().toISOString(),
    meta:
      typeof body?.meta === 'object' && body.meta !== null
        ? (body.meta as Record<string, unknown>)
        : undefined,
  };

  sessions.push(entry);
  if (sessions.length > MAX_SESSIONS) sessions = sessions.slice(-MAX_SESSIONS);
  saveSessions();

  const summary = summarize();
  io.emit('session_logged', { entry, summary });
  res.json({ ok: true, entry, summary });
});

app.use('/api', (_req: Request, res: Response): void => {
  res.status(404).json({ ok: false, error: 'Not found.' });
});

io.on('connection', (socket: Socket): void => {
  console.log(`Client connected: ${socket.id}`);
  socket.emit('protocol_data', PROTOCOL);
  socket.emit('sessions_summary', summarize());
  socket.on('disconnect', (): void => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

const PORT: number = process.env.PORT ? Number(process.env.PORT) : 3000;
const HOST = process.env.HOST ?? '0.0.0.0';

server.listen(PORT, HOST, (): void => {
  console.log(`Neuroplasticity Super-Protocol running on http://${HOST}:${PORT}`);
  console.log(`  local:  http://localhost:${PORT}`);
  console.log(`  public: ${publicDir}`);
  console.log(`  steps:  ${STEPS.length} | sessions on disk: ${sessions.length}`);
});
