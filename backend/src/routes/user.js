import { Router } from 'express';
import { currentUser, requireAuth } from '../auth.js';
import { SCREEN_LIMIT_MAX, SCREEN_LIMIT_MIN, isTimeZone } from '../economy.js';

const USERNAME = /^[a-z0-9_]{3,20}$/;
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

// Each editable field: how to check it, the message if it's wrong, and how to store it.
const FIELDS = {
  name: { ok: (v) => typeof v === 'string' && v.trim() && v.trim().length <= 50, msg: 'Name must be 1–50 characters', clean: (v) => v.trim() },
  username: {
    ok: (v) => typeof v === 'string' && USERNAME.test(v.trim().toLowerCase()),
    msg: 'Username must be 3–20 characters: letters, numbers or underscores',
    clean: (v) => v.trim().toLowerCase(),
  },
  timezone: { ok: isTimeZone, msg: 'Unknown timezone', clean: (v) => v },
  daily_focus_goal: { ok: (v) => int(v, 0, 600), msg: 'Daily focus goal must be 0–600 minutes', clean: (v) => v },
  weekly_task_goal: { ok: (v) => int(v, 0, 100), msg: 'Weekly task goal must be 0–100 tasks', clean: (v) => v },
  daily_screen_limit: {
    ok: (v) => int(v, SCREEN_LIMIT_MIN, SCREEN_LIMIT_MAX),
    msg: `Daily screen-time limit must be ${SCREEN_LIMIT_MIN}–${SCREEN_LIMIT_MAX} minutes`,
    clean: (v) => v,
  },
  share_activity: { ok: (v) => typeof v === 'boolean', msg: 'Sharing must be on or off', clean: (v) => (v ? 1 : 0) },
};

export default function userRoutes(db) {
  const r = Router();

  // null when signed out, so the app knows to show the sign-in page.
  r.get('/', (req, res) => res.json(currentUser(db, req)));

  // Partial update: send any subset of the editable fields.
  r.put('/', requireAuth(db), (req, res) => {
    const body = req.body ?? {};
    const sent = Object.keys(FIELDS).filter((f) => f in body);
    if (!sent.length) return res.status(400).json({ error: 'Nothing to update' });
    for (const f of sent) if (!FIELDS[f].ok(body[f])) return res.status(400).json({ error: FIELDS[f].msg });
    try {
      db.prepare(`UPDATE Users SET ${sent.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`).run(...sent.map((f) => FIELDS[f].clean(body[f])), req.user.id);
    } catch (err) {
      if (/UNIQUE/.test(err.message)) return res.status(409).json({ error: 'That username is taken' });
      throw err;
    }
    res.json(currentUser(db, req));
  });

  // Marks the welcome walk-through as finished (or skipped).
  r.post('/onboarded', requireAuth(db), (req, res) => {
    db.prepare('UPDATE Users SET onboarded_at = COALESCE(onboarded_at, ?) WHERE id = ?').run(new Date().toISOString(), req.user.id);
    res.json(currentUser(db, req));
  });

  return r;
}
