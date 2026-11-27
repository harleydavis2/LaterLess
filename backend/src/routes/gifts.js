import { Router } from 'express';
import { transaction } from '../db.js';
import { DAILY_GIFT_LIMIT, GIFT_EXPIRY_HOURS, GIFT_MAX, GIFT_MIN, localDay } from '../economy.js';
import { acceptGift, expireGifts, releaseGift } from '../gifts.js';
import { areFriends } from '../social.js';
import { balances, post } from '../wallet.js';

const WITH_NAMES = `SELECT g.*, s.name AS sender_name, s.username AS sender_username, r.name AS recipient_name, r.username AS recipient_username
  FROM Gifts g JOIN Users s ON s.id = g.sender_id JOIN Users r ON r.id = g.recipient_id`;

export default function giftRoutes(db) {
  const r = Router();
  const find = (id) => db.prepare(`${WITH_NAMES} WHERE g.id = ?`).get(id);

  // A gift as the signed-in user should see it: the other person's name and username, never their tasks or usage.
  const shape = (g, me) => {
    const sent = g.sender_id === me;
    return {
      id: g.id,
      direction: sent ? 'sent' : 'received',
      amount: g.amount,
      message: g.message,
      status: g.status,
      created_at: g.created_at,
      expires_at: g.expires_at,
      resolved_at: g.resolved_at,
      other: sent ? { id: g.recipient_id, name: g.recipient_name, username: g.recipient_username } : { id: g.sender_id, name: g.sender_name, username: g.sender_username },
    };
  };
  const names = (g) => ({ sender: g.sender_name, recipient: g.recipient_name });

  r.get('/', (req, res) => {
    expireGifts(db);
    const me = req.user.id;
    const rows = db.prepare(`${WITH_NAMES} WHERE g.sender_id = ? OR g.recipient_id = ? ORDER BY g.id DESC LIMIT 60`).all(me, me).map((g) => shape(g, me));
    res.json({
      incoming: rows.filter((g) => g.status === 'pending' && g.direction === 'received'),
      outgoing: rows.filter((g) => g.status === 'pending' && g.direction === 'sent'),
      recent: rows.filter((g) => g.status !== 'pending').slice(0, 20),
    });
  });

  r.post('/', (req, res) => {
    expireGifts(db);
    const { recipient_id, amount, message } = req.body ?? {};
    if (!Number.isInteger(recipient_id)) return res.status(400).json({ error: 'Choose a friend' });
    if (!Number.isInteger(amount) || amount < GIFT_MIN || amount > GIFT_MAX)
      return res.status(400).json({ error: `A gift must be between ${GIFT_MIN} and ${GIFT_MAX} minutes` });
    if (message != null && (typeof message !== 'string' || message.length > 120)) return res.status(400).json({ error: 'Message must be 120 characters or fewer' });
    if (!areFriends(db, req.user.id, recipient_id)) return res.status(403).json({ error: 'You can only gift minutes to friends' });
    const recipient = db.prepare('SELECT id, name FROM Users WHERE id = ?').get(recipient_id);

    const outcome = transaction(db, () => {
      const { available } = balances(db, req.user);
      if (amount > available) return { error: `You have ${available} minutes available.` };
      // Pending and accepted gifts count toward today's limit; ones that came back do not.
      const today = localDay(req.user.timezone);
      const sentToday = db
        .prepare("SELECT amount, created_at FROM Gifts WHERE sender_id = ? AND status IN ('pending', 'accepted') AND created_at >= ?")
        .all(req.user.id, new Date(Date.now() - 2 * 864e5).toISOString())
        .filter((g) => localDay(req.user.timezone, new Date(g.created_at)) === today)
        .reduce((sum, g) => sum + g.amount, 0);
      if (sentToday + amount > DAILY_GIFT_LIMIT)
        return { error: `You can send up to ${DAILY_GIFT_LIMIT} minutes a day. It resets at midnight.` };

      const expires = new Date(Date.now() + GIFT_EXPIRY_HOURS * 36e5).toISOString();
      const { lastInsertRowid } = db
        .prepare('INSERT INTO Gifts (sender_id, recipient_id, amount, message, expires_at) VALUES (?, ?, ?, ?, ?)')
        .run(req.user.id, recipient_id, amount, message?.trim() || null, expires);
      post(db, { userId: req.user.id, type: 'GIFT_RESERVED', available: -amount, reserved: amount, giftId: Number(lastInsertRowid), label: `To ${recipient.name}`, key: `gift:${lastInsertRowid}:reserve` });
      return { id: Number(lastInsertRowid) };
    });
    if (outcome.error) return res.status(400).json({ error: outcome.error });
    res.status(201).json(shape(find(outcome.id), req.user.id));
  });

  // The right person acts on a pending gift. Anyone else gets 404; a gift that is no longer pending
  // just returns its current state, so a repeated tap changes nothing.
  const action = (path, who, run) =>
    r.post(path, (req, res) => {
      expireGifts(db);
      const g = find(req.params.id);
      if (!g || g[who] !== req.user.id) return res.status(404).json({ error: 'Gift not found' });
      run(g);
      res.json(shape(find(g.id), req.user.id));
    });

  action('/:id/accept', 'recipient_id', (g) => acceptGift(db, g, names(g)));
  action('/:id/decline', 'recipient_id', (g) => releaseGift(db, g, 'declined', names(g)));
  action('/:id/cancel', 'sender_id', (g) => releaseGift(db, g, 'cancelled', names(g)));

  return r;
}
