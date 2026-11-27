import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { requireAuth } from './auth.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/user.js';
import taskRoutes from './routes/tasks.js';
import sessionRoutes from './routes/sessions.js';
import logRoutes from './routes/logs.js';
import walletRoutes from './routes/wallet.js';
import usageRoutes from './routes/usage.js';
import friendRoutes from './routes/friends.js';
import activityRoutes from './routes/activity.js';
import giftRoutes from './routes/gifts.js';
import challengeRoutes from './routes/challenges.js';

const DIST = fileURLToPath(new URL('../../frontend/dist', import.meta.url));

export function createApp(db) {
  const app = express();
  // Behind one HTTPS proxy (Railway): trust it for req.ip and req.secure (secure cookies).
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20kb' }));

  // On Railway the database only survives redeploys when DB_PATH is inside an attached volume.
  app.get('/api/health', (req, res) => {
    const volume = process.env.RAILWAY_VOLUME_MOUNT_PATH;
    res.json({
      ok: true,
      persistentStorage: process.env.RAILWAY_ENVIRONMENT ? !!volume && (process.env.DB_PATH ?? '').startsWith(volume) : null,
    });
  });
  app.use('/api/auth', authRoutes(db));
  app.use('/api/user', userRoutes(db));
  app.use('/api/tasks', requireAuth(db), taskRoutes(db));
  app.use('/api/sessions', requireAuth(db), sessionRoutes(db));
  app.use('/api/logs', requireAuth(db), logRoutes(db));
  app.use('/api/wallet', requireAuth(db), walletRoutes(db));
  app.use('/api/usage', requireAuth(db), usageRoutes(db));
  app.use('/api/friends', requireAuth(db), friendRoutes(db));
  app.use('/api/activity', requireAuth(db), activityRoutes(db));
  app.use('/api/gifts', requireAuth(db), giftRoutes(db));
  app.use('/api/challenges', requireAuth(db), challengeRoutes(db));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // After `npm run build` in frontend/, serve the PWA from the same origin.
  if (existsSync(DIST)) {
    app.use(express.static(DIST));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile('index.html', { root: DIST }) : next()));
  }

  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server' : err.message });
  });

  return app;
}
