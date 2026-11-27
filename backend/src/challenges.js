import { localDay } from './economy.js';
import { recordActivity } from './social.js';

export const GOAL_TYPES = ['tasks_completed', 'focus_minutes', 'focus_sessions'];
const DAY_MS = 864e5;

/** What one member has contributed during the challenge, counted from their own tasks and focus sessions in their own local days. */
export function memberValue(db, member, ch) {
  const from = new Date(Date.parse(ch.start_date) - 2 * DAY_MS).toISOString();
  const to = new Date(Date.parse(ch.end_date) + 3 * DAY_MS).toISOString();
  const inRange = (iso) => {
    const day = localDay(member.timezone, new Date(iso));
    return day >= ch.start_date && day <= ch.end_date;
  };
  if (ch.goal_type === 'tasks_completed') {
    return db
      .prepare("SELECT completed_at FROM Tasks WHERE user_id = ? AND status = 'completed' AND completed_at BETWEEN ? AND ?")
      .all(member.id, from, to)
      .filter((t) => inRange(t.completed_at)).length;
  }
  const sessions = db
    .prepare(
      `SELECT s.start_time, s.duration FROM FocusSessions s JOIN Tasks t ON t.id = s.task_id
       WHERE t.user_id = ? AND s.start_time BETWEEN ? AND ?`
    )
    .all(member.id, from, to)
    .filter((s) => inRange(s.start_time));
  return ch.goal_type === 'focus_sessions' ? sessions.length : Math.floor(sessions.reduce((sum, s) => sum + s.duration, 0) / 60);
}

/**
 * A challenge as one member sees it. Members are shown by name with a yes/no for "has contributed":
 * other people's numbers are never exposed, so there is nothing to rank.
 */
export function describe(db, ch, me) {
  const members = db
    .prepare('SELECT u.id, u.name, u.timezone, u.share_activity FROM ChallengeMembers m JOIN Users u ON u.id = m.user_id WHERE m.challenge_id = ? ORDER BY m.joined_at')
    .all(ch.id);
  const values = new Map(members.map((m) => [m.id, memberValue(db, m, ch)]));
  const mine = values.get(me.id) ?? 0;
  const group = ch.scope === 'group';
  const total = group ? [...values.values()].reduce((a, b) => a + b, 0) : mine;
  const done = total >= ch.target;

  // First time the goal is reached, tell the members who chose to share (once each, via the unique activity key).
  if (done) {
    const finishers = group ? members : members.filter((m) => values.get(m.id) >= ch.target);
    for (const m of finishers) recordActivity(db, m, 'challenge_completed', { refId: ch.id });
  }

  const today = localDay(me.timezone);
  const creator = db.prepare('SELECT name, username FROM Users WHERE id = ?').get(ch.creator_id);
  return {
    id: ch.id,
    title: ch.title,
    goal_type: ch.goal_type,
    target: ch.target,
    scope: ch.scope,
    start_date: ch.start_date,
    end_date: ch.end_date,
    phase: today < ch.start_date ? 'upcoming' : today > ch.end_date ? 'ended' : 'active',
    creator,
    joined: values.has(me.id),
    member_count: members.length,
    progress: {
      total,
      target: ch.target,
      mine,
      done,
      members_done: group ? null : members.filter((m) => values.get(m.id) >= ch.target).length,
    },
    members: members.map((m) => ({ name: m.name, contributed: values.get(m.id) > 0 })),
  };
}
