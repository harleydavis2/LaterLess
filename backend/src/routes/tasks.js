import { Router } from 'express';
import { STATUSES, transaction } from '../db.js';
import { REWARD_MAX, REWARD_MIN } from '../economy.js';
import { awardTask } from '../wallet.js';
import { recordActivity } from '../social.js';

const FIELDS = ['title', 'description', 'due_date', 'estimated_duration', 'status', 'reward_minutes'];

function validateTask(t) {
  if (typeof t.title !== 'string' || !t.title.trim()) return 'Title is required';
  if (t.title.trim().length > 120) return 'Title must be 120 characters or fewer';
  if (t.description != null && typeof t.description !== 'string') return 'Description must be text';
  if (t.description && t.description.length > 1000) return 'Description must be 1000 characters or fewer';
  if (typeof t.due_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.due_date) || isNaN(Date.parse(t.due_date)))
    return 'Due date must be a valid date (YYYY-MM-DD)';
  if (!Number.isInteger(t.estimated_duration) || t.estimated_duration < 1 || t.estimated_duration > 1440)
    return 'Estimated duration must be a whole number of minutes between 1 and 1440';
  if (!Number.isInteger(t.reward_minutes) || t.reward_minutes < REWARD_MIN || t.reward_minutes > REWARD_MAX)
    return `Reward must be a whole number of minutes between ${REWARD_MIN} and ${REWARD_MAX}`;
  if (!STATUSES.includes(t.status)) return `Status must be one of: ${STATUSES.join(', ')}`;
  return null;
}

const pick = (body = {}) => Object.fromEntries(FIELDS.filter((f) => f in body).map((f) => [f, body[f]]));

export default function taskRoutes(db) {
  const r = Router();
  const find = (id, userId) => db.prepare('SELECT * FROM Tasks WHERE id = ? AND user_id = ?').get(id, userId);

  r.get('/', (req, res) => {
    const { status } = req.query;
    if (status && !STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status filter' });
    const rows = status
      ? db.prepare('SELECT * FROM Tasks WHERE user_id = ? AND status = ? ORDER BY due_date, id').all(req.user.id, status)
      : db.prepare('SELECT * FROM Tasks WHERE user_id = ? ORDER BY due_date, id').all(req.user.id);
    res.json(rows);
  });

  r.post('/', (req, res) => {
    const t = { description: null, status: 'pending', reward_minutes: 0, ...pick(req.body) };
    const error = validateTask(t);
    if (error) return res.status(400).json({ error });
    const { task, reward } = transaction(db, () => {
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO Tasks (user_id, title, description, due_date, estimated_duration, status, reward_minutes, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user.id,
          t.title.trim(),
          t.description?.trim() || null,
          t.due_date,
          t.estimated_duration,
          t.status,
          t.reward_minutes,
          t.status === 'completed' ? new Date().toISOString() : null
        );
      const created = find(lastInsertRowid, req.user.id);
      if (created.status === 'completed') recordActivity(db, req.user, 'task_completed', { refId: created.id });
      return { reward: awardTask(db, req.user, created), task: find(lastInsertRowid, req.user.id) };
    });
    res.status(201).json({ ...task, reward });
  });

  // Partial update: merge the sent fields over the stored task, then validate the result.
  r.patch('/:id', (req, res) => {
    const existing = find(req.params.id, req.user.id);
    if (!existing) return res.status(404).json({ error: 'Task not found' });
    const t = { ...existing, ...pick(req.body) };
    const error = validateTask(t);
    if (error) return res.status(400).json({ error });
    if (existing.rewarded_at && t.reward_minutes !== existing.reward_minutes)
      return res.status(400).json({ error: 'The reward is locked once it has been earned' });
    const completedAt =
      t.status !== 'completed' ? null : existing.status === 'completed' ? existing.completed_at : new Date().toISOString();
    const { task, reward } = transaction(db, () => {
      db.prepare(
        `UPDATE Tasks SET title = ?, description = ?, due_date = ?, estimated_duration = ?, status = ?, reward_minutes = ?, completed_at = ?
         WHERE id = ?`
      ).run(t.title.trim(), t.description?.trim() || null, t.due_date, t.estimated_duration, t.status, t.reward_minutes, completedAt, existing.id);
      if (existing.status !== 'completed' && t.status === 'completed') recordActivity(db, req.user, 'task_completed', { refId: existing.id });
      // Un-completing never takes the reward back, and re-completing never pays it again (rewarded_at stays set).
      return { reward: awardTask(db, req.user, find(existing.id, req.user.id)), task: find(existing.id, req.user.id) };
    });
    res.json({ ...task, reward });
  });

  // Sessions and procrastination logs are removed with the task (ON DELETE CASCADE).
  r.delete('/:id', (req, res) => {
    const { changes } = db.prepare('DELETE FROM Tasks WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    if (!changes) return res.status(404).json({ error: 'Task not found' });
    res.status(204).end();
  });

  return r;
}
