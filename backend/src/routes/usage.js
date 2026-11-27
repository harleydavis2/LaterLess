import { Router } from 'express';
import { transaction } from '../db.js';
import { CATEGORIES, balances, post, usageToday } from '../wallet.js';

/** Checks the fields shared by "use time" and "log unplanned time". Returns an error message or null. */
export function validateUsage({ minutes, category, note }) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) return 'Minutes must be a whole number between 1 and 600';
  if (!CATEGORIES.includes(category)) return `Category must be one of: ${CATEGORIES.join(', ')}`;
  if (note != null && (typeof note !== 'string' || note.length > 120)) return 'Note must be 120 characters or fewer';
  return null;
}

const insertLog = (db, userId, { minutes, category, note }, source) =>
  db
    .prepare('INSERT INTO ScreenTimeLogs (user_id, minutes, category, source, note) VALUES (?, ?, ?, ?, ?)')
    .run(userId, minutes, category, source, note?.trim() || null);

// Screen time here is self-reported: the web app cannot see what a phone is doing.
export default function usageRoutes(db) {
  const r = Router();

  // Recent log, newest first (the weekly report reads this).
  r.get('/', (req, res) => {
    const days = Math.min(Math.max(Number(req.query.days) || 14, 1), 60);
    const since = new Date(Date.now() - days * 864e5).toISOString();
    res.json(db.prepare('SELECT * FROM ScreenTimeLogs WHERE user_id = ? AND created_at >= ? ORDER BY id DESC').all(req.user.id, since));
  });

  // Time that already happened outside the wallet. It is only recorded: it never blocks, never touches the balance.
  r.post('/', (req, res) => {
    const error = validateUsage(req.body ?? {});
    if (error) return res.status(400).json({ error });
    insertLog(db, req.user.id, req.body, 'unplanned');
    res.status(201).json({ usage: usageToday(db, req.user) });
  });

  // Spends earned minutes on recreational time. The balance check, the daily limit and the ledger write
  // happen together, so two taps can never spend the same minutes twice.
  r.post('/spend', (req, res) => {
    const error = validateUsage(req.body ?? {});
    if (error) return res.status(400).json({ error });
    const { minutes, category } = req.body;
    const header = req.get('Idempotency-Key');
    const key = header ? `spend:${req.user.id}:${header.slice(0, 64)}` : null;

    const outcome = transaction(db, () => {
      if (key && db.prepare('SELECT 1 FROM WalletTransactions WHERE idempotency_key = ?').get(key)) return { repeated: true };
      const { available } = balances(db, req.user);
      if (minutes > available) return { error: `You have ${available} minutes available.` };
      const used = usageToday(db, req.user);
      if (used.total + minutes > req.user.daily_screen_limit)
        return { error: `That would go past your daily limit of ${req.user.daily_screen_limit} minutes. It resets at midnight.` };
      post(db, { userId: req.user.id, type: 'SCREEN_TIME_SPENT', available: -minutes, label: category, key });
      insertLog(db, req.user.id, req.body, 'wallet');
      return {};
    });
    if (outcome.error) return res.status(400).json({ error: outcome.error });
    res.status(outcome.repeated ? 200 : 201).json({ balances: balances(db, req.user), usage: usageToday(db, req.user) });
  });

  return r;
}
