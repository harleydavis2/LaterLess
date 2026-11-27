import { transaction } from './db.js';
import { post } from './wallet.js';

// A gift moves minutes in three steps: reserve (sender's available -> reserved), then exactly one of
// accept (reserved leaves the sender, recipient is credited) or release (reserved goes back to available:
// declined, cancelled or expired). Every step is guarded by the gift still being 'pending', so a repeated
// tap or retry cannot move the minutes twice.

const nowIso = () => new Date().toISOString();

/** Pending gift -> accepted. Returns true only for the one call that actually did it. */
export function acceptGift(db, gift, names) {
  return transaction(db, () => {
    const now = nowIso();
    const { changes } = db
      .prepare("UPDATE Gifts SET status = 'accepted', resolved_at = ? WHERE id = ? AND status = 'pending' AND expires_at > ?")
      .run(now, gift.id, now);
    if (!changes) return false;
    post(db, { userId: gift.sender_id, type: 'GIFT_ACCEPTED', reserved: -gift.amount, giftId: gift.id, label: `To ${names.recipient}`, key: `gift:${gift.id}:accepted:sender` });
    post(db, { userId: gift.recipient_id, type: 'GIFT_RECEIVED', available: gift.amount, giftId: gift.id, label: `From ${names.sender}`, key: `gift:${gift.id}:accepted:recipient` });
    return true;
  });
}

const RELEASE = {
  declined: { type: 'GIFT_DECLINED', label: (n) => `${n.recipient} declined` },
  cancelled: { type: 'GIFT_CANCELLED', label: (n) => `Cancelled gift to ${n.recipient}` },
  expired: { type: 'GIFT_EXPIRED', label: (n) => `No reply from ${n.recipient}` },
};

/** Pending gift -> declined / cancelled / expired, returning the reserved minutes to the sender. */
export function releaseGift(db, gift, status, names) {
  return transaction(db, () => {
    const now = nowIso();
    const { changes } = db.prepare("UPDATE Gifts SET status = ?, resolved_at = ? WHERE id = ? AND status = 'pending'").run(status, now, gift.id);
    if (!changes) return false;
    const { type, label } = RELEASE[status];
    post(db, { userId: gift.sender_id, type, available: gift.amount, reserved: -gift.amount, giftId: gift.id, label: label(names), key: `gift:${gift.id}:${status}` });
    return true;
  });
}

/** Lazily expires gifts nobody answered in time (there is no background job, so this runs before gift and wallet reads). */
export function expireGifts(db) {
  const late = db
    .prepare(
      `SELECT g.*, s.name AS sender_name, r.name AS recipient_name FROM Gifts g
       JOIN Users s ON s.id = g.sender_id JOIN Users r ON r.id = g.recipient_id
       WHERE g.status = 'pending' AND g.expires_at <= ?`
    )
    .all(nowIso());
  for (const g of late) releaseGift(db, g, 'expired', { sender: g.sender_name, recipient: g.recipient_name });
}
