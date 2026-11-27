import { Router } from 'express';
import { createFriendship, findFriendship } from '../social.js';

export default function friendRoutes(db) {
  const r = Router();

  // Friends only ever see each other's name and username.
  r.get('/', (req, res) => {
    const me = req.user.id;
    const rows = db
      .prepare(
        `SELECT f.id, f.status, f.requester_id, u.id AS user_id, u.name, u.username FROM Friendships f
         JOIN Users u ON u.id = CASE WHEN f.user_a = ? THEN f.user_b ELSE f.user_a END
         WHERE f.user_a = ? OR f.user_b = ? ORDER BY u.name COLLATE NOCASE`
      )
      .all(me, me, me);
    const shape = (row) => ({ id: row.id, user: { id: row.user_id, name: row.name, username: row.username } });
    res.json({
      friends: rows.filter((x) => x.status === 'accepted').map(shape),
      incoming: rows.filter((x) => x.status === 'pending' && x.requester_id !== me).map(shape),
      outgoing: rows.filter((x) => x.status === 'pending' && x.requester_id === me).map(shape),
    });
  });

  // Send a request by username. If they already asked you, this accepts it.
  r.post('/', (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase().replace(/^@/, '') : '';
    if (!username) return res.status(400).json({ error: 'Enter a username' });
    const other = db.prepare('SELECT id FROM Users WHERE username = ?').get(username);
    if (!other) return res.status(404).json({ error: 'No one has that username' });
    if (other.id === req.user.id) return res.status(400).json({ error: "That's your own username" });

    const existing = findFriendship(db, req.user.id, other.id);
    if (existing?.status === 'accepted') return res.status(409).json({ error: 'You are already friends' });
    if (existing && existing.requester_id === req.user.id) return res.status(409).json({ error: 'Request already sent' });
    if (existing) {
      db.prepare("UPDATE Friendships SET status = 'accepted', accepted_at = ? WHERE id = ?").run(new Date().toISOString(), existing.id);
      return res.json({ status: 'accepted' });
    }
    createFriendship(db, req.user.id, other.id);
    res.status(201).json({ status: 'pending' });
  });

  r.post('/:id/accept', (req, res) => {
    const { changes } = db
      .prepare("UPDATE Friendships SET status = 'accepted', accepted_at = ? WHERE id = ? AND recipient_id = ? AND status = 'pending'")
      .run(new Date().toISOString(), req.params.id, req.user.id);
    if (!changes) return res.status(404).json({ error: 'Request not found' });
    res.json({ status: 'accepted' });
  });

  // Decline a request, cancel one you sent, or remove a friend.
  r.delete('/:id', (req, res) => {
    const { changes } = db.prepare('DELETE FROM Friendships WHERE id = ? AND (requester_id = ? OR recipient_id = ?)').run(req.params.id, req.user.id, req.user.id);
    if (!changes) return res.status(404).json({ error: 'Not found' });
    res.status(204).end();
  });

  return r;
}
