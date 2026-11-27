import { DAILY_EARN_CAP, localDay } from './economy.js';

// The wallet is a ledger. Balances are always summed from WalletTransactions, never stored,
// and the only way to change them is to add a transaction here on the server.

const DAY_MS = 864e5;
export const CATEGORIES = ['social', 'video', 'games', 'browsing', 'other'];

/**
 * Adds one ledger row. If `key` was already used, nothing happens and false is returned,
 * so a retried request can never credit twice.
 */
export function post(db, { userId, type, available = 0, reserved = 0, taskId = null, giftId = null, label, key = null }) {
  const { changes } = db
    .prepare(
      `INSERT INTO WalletTransactions (user_id, type, available_delta, reserved_delta, task_id, gift_id, label, idempotency_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(idempotency_key) DO NOTHING`
    )
    .run(userId, type, available, reserved, taskId, giftId, label, key);
  return changes > 0;
}

/** Every number the wallet screen shows, calculated from the ledger. */
export function balances(db, user, now = new Date()) {
  const totals = db
    .prepare('SELECT COALESCE(SUM(available_delta), 0) AS available, COALESCE(SUM(reserved_delta), 0) AS reserved FROM WalletTransactions WHERE user_id = ?')
    .get(user.id);
  const lifetime = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'GIFT_ACCEPTED' THEN -reserved_delta END), 0) AS gifted,
         COALESCE(SUM(CASE WHEN type = 'GIFT_RECEIVED' THEN available_delta END), 0) AS received
       FROM WalletTransactions WHERE user_id = ?`
    )
    .get(user.id);

  // "Today" and "this week" are the user's own calendar days, so look at recent rows and bucket them here.
  const today = localDay(user.timezone, now);
  const weekStart = localDay(user.timezone, new Date(now.getTime() - 6 * DAY_MS));
  const recent = db
    .prepare('SELECT type, available_delta, created_at FROM WalletTransactions WHERE user_id = ? AND created_at >= ?')
    .all(user.id, new Date(now.getTime() - 9 * DAY_MS).toISOString());
  let earnedToday = 0;
  let earnedWeek = 0;
  let spentToday = 0;
  for (const row of recent) {
    const day = localDay(user.timezone, new Date(row.created_at));
    if (row.type === 'TASK_REWARD') {
      if (day === today) earnedToday += row.available_delta;
      if (day >= weekStart && day <= today) earnedWeek += row.available_delta;
    } else if (row.type === 'SCREEN_TIME_SPENT' && day === today) {
      spentToday -= row.available_delta;
    }
  }
  return { ...totals, gifted: lifetime.gifted, received: lifetime.received, earnedToday, earnedWeek, spentToday };
}

/**
 * Pays a task's reward once. Call inside a transaction, after the task row is saved as completed.
 * Returns null when there is nothing to pay, or { credited, capped } otherwise.
 * A task is only ever rewarded once, even if it is un-completed and completed again.
 */
export function awardTask(db, user, task) {
  if (task.status !== 'completed' || task.rewarded_at || task.reward_minutes <= 0) return null;
  const room = DAILY_EARN_CAP - balances(db, user).earnedToday;
  const credited = Math.min(task.reward_minutes, Math.max(room, 0));
  if (credited <= 0) return { credited: 0, capped: true }; // cap reached: stays unrewarded, can still pay on another day
  post(db, { userId: user.id, type: 'TASK_REWARD', available: credited, taskId: task.id, label: task.title, key: `task:${task.id}` });
  db.prepare('UPDATE Tasks SET rewarded_at = ? WHERE id = ?').run(new Date().toISOString(), task.id);
  return { credited, capped: credited < task.reward_minutes };
}

/** Screen time logged today (the user's own calendar day), split by where it came from. */
export function usageToday(db, user, now = new Date()) {
  const today = localDay(user.timezone, now);
  const rows = db
    .prepare('SELECT minutes, source, created_at FROM ScreenTimeLogs WHERE user_id = ? AND created_at >= ?')
    .all(user.id, new Date(now.getTime() - 2 * DAY_MS).toISOString());
  const out = { wallet: 0, unplanned: 0 };
  for (const row of rows) if (localDay(user.timezone, new Date(row.created_at)) === today) out[row.source] += row.minutes;
  return { ...out, total: out.wallet + out.unplanned, limit: user.daily_screen_limit };
}

export function recentTransactions(db, userId, limit = 100) {
  return db.prepare('SELECT * FROM WalletTransactions WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(userId, limit);
}
