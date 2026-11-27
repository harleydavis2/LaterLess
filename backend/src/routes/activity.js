import { Router } from 'express';
import { friendIds } from '../social.js';

export default function activityRoutes(db) {
  const r = Router();

  // What friends chose to share, newest first. Only the type, an optional amount and the friend's name:
  // never task titles, notes or screen time. Turning sharing off hides a friend's past events too.
  r.get('/', (req, res) => {
    const ids = friendIds(db, req.user.id);
    if (!ids.length) return res.json([]);
    const rows = db
      .prepare(
        `SELECT a.id, a.type, a.amount, a.created_at, u.name FROM Activity a
         JOIN Users u ON u.id = a.user_id
         WHERE a.user_id IN (${ids.map(() => '?').join(',')}) AND u.share_activity = 1
         ORDER BY a.id DESC LIMIT 50`
      )
      .all(...ids);
    res.json(rows);
  });

  return r;
}
