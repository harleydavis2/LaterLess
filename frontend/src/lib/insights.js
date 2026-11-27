// Daily insight and weekly report, calculated from data the app has already loaded.
// Pure functions in the user's local timezone. The wording is always encouraging: no streaks, no blame.
import { addDays, localDate } from './stats.js';

const day = (iso) => localDate(new Date(iso));
const minutesOf = (sessions) => Math.floor(sessions.reduce((sum, s) => sum + s.duration, 0) / 60);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How today is going, plus one supportive sentence. */
export function dailyInsight({ tasks, sessions, wallet, user }, today = localDate()) {
  const due = tasks.filter((t) => t.due_date === today);
  const tasksDone = tasks.filter((t) => t.completed_at && day(t.completed_at) === today).length;
  const focusMinutes = minutesOf(sessions.filter((s) => day(s.start_time) === today));
  const focusGoal = user.daily_focus_goal;
  const goalMet = focusGoal > 0 && focusMinutes >= focusGoal;

  let message;
  if (goalMet) message = 'You reached your focus goal today. Nice work.';
  else if (tasksDone > 0 || focusMinutes > 0) message = 'Good progress today. Every bit counts.';
  else if (due.length) message = 'Your day is ready when you are. Even 10 minutes in Focus is a start.';
  else message = 'A fresh day. Pick one small task to begin.';

  return {
    tasksDone,
    tasksPlanned: due.length,
    focusMinutes,
    focusGoal,
    goalMet,
    earnedToday: wallet.balances.earnedToday,
    usedToday: wallet.usage.total,
    screenLimit: wallet.usage.limit,
    message,
  };
}

/** The last 7 local days (today included). */
export function weeklyReport({ tasks, sessions, logs, wallet, usageLog, user }, today = localDate()) {
  const start = addDays(today, -6);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const inWeek = (iso) => {
    const d = day(iso);
    return d >= start && d <= today;
  };

  const weekSessions = sessions.filter((s) => inWeek(s.start_time));
  const tx = wallet.transactions.filter((t) => inWeek(t.created_at));
  const sum = (type, pick) => tx.filter((t) => t.type === type).reduce((n, t) => n + pick(t), 0);

  const usageByDay = dates.map((date) => ({
    date,
    label: new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' }),
    minutes: usageLog.filter((u) => day(u.created_at) === date).reduce((n, u) => n + u.minutes, 0),
  }));

  const reasons = {};
  for (const l of logs.filter((l) => inWeek(l.created_at))) reasons[l.reason] = (reasons[l.reason] ?? 0) + 1;
  const topReason = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0] ?? null;

  const tasksCompleted = tasks.filter((t) => t.completed_at && inWeek(t.completed_at)).length;
  const sessionCount = weekSessions.length;

  return {
    start,
    end: today,
    tasksCompleted,
    taskGoal: user.weekly_task_goal,
    taskGoalMet: user.weekly_task_goal > 0 && tasksCompleted >= user.weekly_task_goal,
    focusMinutes: minutesOf(weekSessions),
    sessionCount,
    earned: sum('TASK_REWARD', (t) => t.available_delta),
    used: sum('SCREEN_TIME_SPENT', (t) => -t.available_delta),
    gifted: sum('GIFT_ACCEPTED', (t) => -t.reserved_delta),
    received: sum('GIFT_RECEIVED', (t) => t.available_delta),
    usageByDay,
    screenLimit: user.daily_screen_limit,
    topReason: topReason && { reason: topReason[0], count: topReason[1] },
    message: sessionCount
      ? `You completed ${plural(sessionCount, 'focus session')} this week. What would you like to work on next?`
      : tasksCompleted
        ? `You completed ${plural(tasksCompleted, 'task')} this week. What would you like to work on next?`
        : 'A quiet week. You can set a fresh goal whenever you are ready.',
  };
}

/** Gifts that were answered since `sinceIso` (what the sender wants to hear about). */
export function giftNotices(recent, sinceIso) {
  return recent
    .filter((g) => g.direction === 'sent' && g.resolved_at && g.resolved_at > sinceIso)
    .map((g) =>
      g.status === 'accepted'
        ? `${g.other.name} accepted your ${g.amount}-minute gift. The minutes have been transferred.`
        : `${g.other.name}'s gift was ${g.status}. Your reserved minutes are back in your wallet.`
    );
}
