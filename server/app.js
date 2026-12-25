import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { draw } from './draw.js';

class Refuse extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const MAX_PEOPLE = 200;
const newId = () => randomBytes(6).toString('hex');
const newToken = () => randomBytes(18).toString('base64url');
const sameText = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0;
const digest = (s) => createHash('sha256').update(s).digest();

function cleanName(raw) {
  const name = String(raw ?? '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!/\p{L}/u.test(name)) throw new Refuse(400, 'Type your name first.');
  if ([...name].length > 24) throw new Refuse(400, 'Keep it to 24 characters so it fits on the bauble.');
  return name;
}

function checkFree(state, name, exceptId) {
  if (state.people.some((p) => p.id !== exceptId && sameText(p.name, name)))
    throw new Refuse(409, `${name} is already on the tree. Add your surname or an initial. If that was you, use your saved link or ask the organiser for it.`);
}

const requireOpen = (state) => {
  if (state.phase !== 'open') throw new Refuse(409, 'The names have already been drawn.');
};

export function createApp({ store, adminPassword, eventLabel, distDir }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4kb' }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const bearer = (req) => (req.get('authorization') ?? '').replace(/^Bearer /, '');
  const find = (state, req) => {
    const token = bearer(req);
    return token ? state.people.find((p) => p.token === token) : undefined;
  };
  const mustFind = (state, req) => {
    const me = find(state, req);
    if (!me) throw new Refuse(401, 'We could not find your name. Open your saved link, or ask the organiser for it.');
    return me;
  };

  // A whole classroom can share one IP address, so this is generous.
  const joinLimit = rateLimit({ windowMs: 60_000, limit: 120, message: { error: 'Too many tries. Wait a minute.' } });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.get('/api/state', (req, res) => {
    const state = store.get();
    const me = find(state, req);
    res.json({
      phase: state.phase,
      eventLabel,
      people: state.people.map(({ id, name }) => ({ id, name })),
      me: me ? { id: me.id, name: me.name } : null,
    });
  });

  app.post('/api/join', joinLimit, async (req, res) => {
    const name = cleanName(req.body?.name);
    const person = await store.update((s) => {
      requireOpen(s);
      checkFree(s, name);
      if (s.people.length >= MAX_PEOPLE) throw new Refuse(409, 'The tree is full.');
      const p = { id: newId(), token: newToken(), name, givesTo: null, openedAt: null };
      s.people.push(p);
      return p;
    });
    res.status(201).json({ token: person.token, me: { id: person.id, name: person.name } });
  });

  app.patch('/api/me', joinLimit, async (req, res) => {
    const name = cleanName(req.body?.name);
    await store.update((s) => {
      const me = mustFind(s, req);
      requireOpen(s);
      checkFree(s, name, me.id);
      me.name = name;
    });
    res.json({ ok: true });
  });

  app.post('/api/open', async (req, res) => {
    let state = store.get();
    let me = mustFind(state, req);
    if (state.phase !== 'drawn') throw new Refuse(409, 'The draw has not started yet.');
    if (!me.openedAt) {
      await store.update((s) => {
        const p = mustFind(s, req);
        if (s.phase !== 'drawn') throw new Refuse(409, 'The draw has not started yet.');
        p.openedAt ??= new Date().toISOString();
      });
      state = store.get();
      me = mustFind(state, req);
    }
    res.json({ givesTo: state.people.find((p) => p.id === me.givesTo).name });
  });

  // ---- Organiser ----
  const admin = express.Router();
  admin.use(rateLimit({ windowMs: 10 * 60_000, limit: 20, skipSuccessfulRequests: true, requestWasSuccessful: (_q, r) => r.statusCode !== 401, message: { error: 'Too many wrong passwords. Try again in 10 minutes.' } }));
  admin.use((req, _res, next) => {
    if (!timingSafeEqual(digest(bearer(req)), digest(adminPassword))) throw new Refuse(401, 'Wrong password.');
    next();
  });

  admin.get('/', (_req, res) => {
    const s = store.get();
    res.json({ phase: s.phase, eventLabel, people: s.people.map(({ id, name, token, openedAt }) => ({ id, name, token, opened: !!openedAt })) });
  });
  admin.get('/pairs', (_req, res) => {
    const s = store.get();
    const names = new Map(s.people.map((p) => [p.id, p.name]));
    res.json(s.people.filter((p) => p.givesTo).map((p) => ({ from: p.name, to: names.get(p.givesTo) })));
  });
  admin.delete('/people/:id', async (req, res) => {
    await store.update((s) => {
      requireOpen(s);
      s.people = s.people.filter((p) => p.id !== req.params.id);
    });
    res.json({ ok: true });
  });
  admin.post('/start', async (req, res) => {
    await store.update((s) => {
      requireOpen(s);
      if (s.people.length < 3) throw new Refuse(409, 'You need at least 3 names.');
      // Someone may have joined after the organiser last looked at the list.
      if (req.body?.count !== s.people.length) throw new Refuse(409, 'The list just changed. Check it again, then start.');
      const pairs = draw(s.people.map((p) => p.id));
      for (const p of s.people) p.givesTo = pairs.get(p.id);
      s.phase = 'drawn';
    });
    res.json({ ok: true });
  });
  admin.post('/reopen', async (_req, res) => {
    await store.update((s) => {
      s.phase = 'open';
      for (const p of s.people) p.givesTo = p.openedAt = null;
    });
    res.json({ ok: true });
  });
  app.use('/api/admin', admin);

  app.use('/api', () => {
    throw new Refuse(404, 'Not found.');
  });

  if (distDir) {
    app.use((_req, res, next) => {
      res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' });
      next();
    });
    app.use('/assets', express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }));
    app.get('/admin', (_req, res) => res.sendFile(path.join(distDir, 'admin.html')));
    app.use(express.static(distDir));
  }

  app.use((err, _req, res, _next) => {
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong. Try again.' : err.message });
  });
  return app;
}
