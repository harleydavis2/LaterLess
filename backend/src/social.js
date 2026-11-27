// Friendships and shared activity. Everything friends can see goes through here.

const pair = (a, b) => (a < b ? [a, b] : [b, a]);

export const findFriendship = (db, a, b) => {
  const [x, y] = pair(a, b);
  return db.prepare('SELECT * FROM Friendships WHERE user_a = ? AND user_b = ?').get(x, y);
};

export const areFriends = (db, a, b) => findFriendship(db, a, b)?.status === 'accepted';

/** Ids of everyone the user is friends with. */
export const friendIds = (db, userId) =>
  db
    .prepare(
      `SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END AS id FROM Friendships
       WHERE status = 'accepted' AND (user_a = ? OR user_b = ?)`
    )
    .all(userId, userId, userId)
    .map((r) => r.id);

export const createFriendship = (db, requesterId, recipientId) => {
  const [a, b] = pair(requesterId, recipientId);
  return db
    .prepare("INSERT INTO Friendships (requester_id, recipient_id, user_a, user_b, status) VALUES (?, ?, ?, ?, 'pending')")
    .run(requesterId, recipientId, a, b).lastInsertRowid;
};

/**
 * Records "this happened" for friends to see, but only if the user chose to share (off by default).
 * Stores no task names or notes. `refId` makes one event per task or challenge at most.
 */
export function recordActivity(db, user, type, { amount = null, refId = null } = {}) {
  if (!user.share_activity) return;
  db.prepare('INSERT OR IGNORE INTO Activity (user_id, type, amount, ref_id) VALUES (?, ?, ?, ?)').run(user.id, type, amount, refId);
}
