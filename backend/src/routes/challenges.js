import { Router } from 'express';
import { GOAL_TYPES, describe } from '../challenges.js';
import { transaction } from '../db.js';
import { localDay } from '../economy.js';
import { areFriends, friendIds, recordActivity } from '../social.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s) => typeof s === 'string' && DATE.test(s) && !isNaN(Date.parse(s));
const MAX_DAYS = 31;

function validate(c, today) {
  if (typeof c.title !== 'string' || !c.title.trim() || c.title.trim().length > 60) return 'Title must be 1–60 characters';
  if (!GOAL_TYPES.includes(c.goal_type)) return `Goal must be one of: ${GOAL_TYPES.join(', ')}`;
  if (!Number.isInteger(c.target) || c.target < 1 || c.target > 10000) return 'Target must be a whole number between 1 and 10000';
  if (!['group', 'each'].includes(c.scope)) return 'Scope must be group or each';
  if (!validDate(c.start_date) || !validDate(c.end_date)) return 'Dates must be valid (YYYY-MM-DD)';
  if (c.end_date < c.start_date) return 'The end date must not be before the start date';
  if ((Date.parse(c.end_date) - Date.parse(c.start_date)) / 864e5 + 1 > MAX_DAYS) return `A challenge can last up to ${MAX_DAYS} days`;
  if (c.end_date < today) return 'The end date has already passed';
  return null;
}

// Optional shared goals between friends. Joining is always a choice, there are no rankings,
// and there is no reward: effort is already paid by the task, so it is never paid twice.
export default function challengeRoutes(db) {
  const r = Router();
  const get = (id) => db.prepare('SELECT * FROM Challenges WHERE id = ?').get(id);
  const isMember = (cid, uid) => !!db.prepare('SELECT 1 FROM ChallengeMembers WHERE challenge_id = ? AND user_id = ?').get(cid, uid);

  r.get('/', (req, res) => {
    const me = req.user;
    const today = localDay(me.timezone);
    const joined = db
      .prepare('SELECT c.* FROM Challenges c JOIN ChallengeMembers m ON m.challenge_id = c.id WHERE m.user_id = ? ORDER BY c.end_date DESC, c.id DESC')
      .all(me.id)
      .map((c) => describe(db, c, me));
    const friends = friendIds(db, me.id);
    const discover = friends.length
      ? db
          .prepare(
            `SELECT * FROM Challenges WHERE creator_id IN (${friends.map(() => '?').join(',')}) AND end_date >= ?
             AND id NOT IN (SELECT challenge_id FROM ChallengeMembers WHERE user_id = ?) ORDER BY start_date, id`
          )
          .all(...friends, today, me.id)
          .map((c) => describe(db, c, me))
      : [];
    res.json({ mine: joined, discover });
  });

  r.post('/', (req, res) => {
    const c = req.body ?? {};
    const error = validate(c, localDay(req.user.timezone));
    if (error) return res.status(400).json({ error });
    const id = transaction(db, () => {
      const { lastInsertRowid } = db
        .prepare('INSERT INTO Challenges (creator_id, title, goal_type, target, scope, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(req.user.id, c.title.trim(), c.goal_type, c.target, c.scope, c.start_date, c.end_date);
      db.prepare('INSERT INTO ChallengeMembers (challenge_id, user_id) VALUES (?, ?)').run(lastInsertRowid, req.user.id);
      recordActivity(db, req.user, 'challenge_joined', { refId: Number(lastInsertRowid) });
      return Number(lastInsertRowid);
    });
    res.status(201).json(describe(db, get(id), req.user));
  });

  // Only the creator's friends can join, and only before it has ended.
  r.post('/:id/join', (req, res) => {
    const ch = get(req.params.id);
    if (!ch || (ch.creator_id !== req.user.id && !areFriends(db, ch.creator_id, req.user.id))) return res.status(404).json({ error: 'Challenge not found' });
    if (ch.end_date < localDay(req.user.timezone)) return res.status(400).json({ error: 'This challenge has ended' });
    transaction(db, () => {
      const { changes } = db.prepare('INSERT OR IGNORE INTO ChallengeMembers (challenge_id, user_id) VALUES (?, ?)').run(ch.id, req.user.id);
      if (changes) recordActivity(db, req.user, 'challenge_joined', { refId: ch.id });
    });
    res.json(describe(db, ch, req.user));
  });

  // Leaving removes your contribution from the group. The challenge goes when the last member leaves.
  r.post('/:id/leave', (req, res) => {
    const ch = get(req.params.id);
    if (!ch || !isMember(ch.id, req.user.id)) return res.status(404).json({ error: 'Challenge not found' });
    transaction(db, () => {
      db.prepare('DELETE FROM ChallengeMembers WHERE challenge_id = ? AND user_id = ?').run(ch.id, req.user.id);
      if (!db.prepare('SELECT 1 FROM ChallengeMembers WHERE challenge_id = ?').get(ch.id)) db.prepare('DELETE FROM Challenges WHERE id = ?').run(ch.id);
    });
    res.status(204).end();
  });

  return r;
}
