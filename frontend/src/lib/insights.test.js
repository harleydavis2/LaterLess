import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, localDate } from './stats.js';
import { dailyInsight, giftNotices, weeklyReport } from './insights.js';

const today = localDate();
const at = (d, hour = 12) => new Date(`${d}T${String(hour).padStart(2, '0')}:00:00`).toISOString();
const user = { daily_focus_goal: 30, weekly_task_goal: 2, daily_screen_limit: 60 };
const wallet = (transactions = [], earnedToday = 0) => ({
  balances: { earnedToday },
  usage: { total: 5, limit: 60 },
  transactions,
});
const empty = { tasks: [], sessions: [], logs: [], usageLog: [], wallet: wallet(), user };

test('daily insight: empty day is encouraging, never blaming', () => {
  const d = dailyInsight(empty, today);
  assert.equal(d.tasksDone, 0);
  assert.equal(d.focusMinutes, 0);
  assert.match(d.message, /fresh day/i);
  assert.doesNotMatch(d.message, /fail|lazy|behind|missed/i);
});

test('daily insight: planned but not started, some progress, goal met', () => {
  const planned = { ...empty, tasks: [{ id: 1, due_date: today, completed_at: null }] };
  assert.match(dailyInsight(planned, today).message, /10 minutes/);

  const some = { ...empty, sessions: [{ start_time: at(today), duration: 600 }] };
  const s = dailyInsight(some, today);
  assert.equal(s.focusMinutes, 10);
  assert.equal(s.goalMet, false);
  assert.match(s.message, /Good progress/);

  const met = dailyInsight({ ...empty, sessions: [{ start_time: at(today), duration: 1800 }] }, today);
  assert.equal(met.goalMet, true);
  assert.match(met.message, /focus goal/);
});

test('daily insight: a focus goal of 0 means no goal, and yesterday does not count', () => {
  const noGoal = dailyInsight({ ...empty, user: { ...user, daily_focus_goal: 0 }, sessions: [{ start_time: at(today), duration: 6000 }] }, today);
  assert.equal(noGoal.goalMet, false);
  const old = dailyInsight({ ...empty, sessions: [{ start_time: at(addDays(today, -1)), duration: 6000 }] }, today);
  assert.equal(old.focusMinutes, 0);
});

test('weekly report: counts only the last 7 local days and sums the ledger', () => {
  const tx = (type, available_delta, reserved_delta, d) => ({ type, available_delta, reserved_delta, created_at: at(d) });
  const report = weeklyReport(
    {
      tasks: [
        { completed_at: at(today) },
        { completed_at: at(addDays(today, -6)) },
        { completed_at: at(addDays(today, -7)) }, // just outside
      ],
      sessions: [
        { start_time: at(today), duration: 1500 },
        { start_time: at(addDays(today, -8)), duration: 3000 },
      ],
      logs: [
        { reason: 'Tiredness', created_at: at(today) },
        { reason: 'Tiredness', created_at: at(addDays(today, -1)) },
        { reason: 'Other', created_at: at(addDays(today, -2)) },
        { reason: 'Other', created_at: at(addDays(today, -20)) },
        { reason: 'Other', created_at: at(addDays(today, -21)) },
      ],
      usageLog: [
        { minutes: 20, created_at: at(today) },
        { minutes: 10, created_at: at(today, 9) },
        { minutes: 99, created_at: at(addDays(today, -9)) },
      ],
      wallet: wallet([
        tx('TASK_REWARD', 15, 0, today),
        tx('TASK_REWARD', 10, 0, addDays(today, -3)),
        tx('TASK_REWARD', 30, 0, addDays(today, -12)),
        tx('SCREEN_TIME_SPENT', -10, 0, today),
        tx('GIFT_ACCEPTED', 0, -5, today),
        tx('GIFT_RECEIVED', 8, 0, addDays(today, -1)),
      ]),
      user,
    },
    today
  );
  assert.equal(report.tasksCompleted, 2);
  assert.equal(report.taskGoalMet, true);
  assert.equal(report.focusMinutes, 25);
  assert.equal(report.sessionCount, 1);
  assert.deepEqual([report.earned, report.used, report.gifted, report.received], [25, 10, 5, 8]);
  assert.equal(report.usageByDay.length, 7);
  assert.equal(report.usageByDay.at(-1).minutes, 30);
  assert.equal(report.usageByDay.reduce((n, d) => n + d.minutes, 0), 30, 'older usage is left out');
  assert.deepEqual(report.topReason, { reason: 'Tiredness', count: 2 });
  assert.match(report.message, /1 focus session this week/);
});

test('weekly report: quiet weeks stay kind, goal 0 is never "met"', () => {
  const r = weeklyReport({ ...empty, user: { ...user, weekly_task_goal: 0 } }, today);
  assert.equal(r.tasksCompleted, 0);
  assert.equal(r.taskGoalMet, false);
  assert.equal(r.topReason, null);
  assert.match(r.message, /quiet week/);
  assert.doesNotMatch(r.message, /fail|lazy|behind|missed/i);
});

test('gift notices: only gifts you sent that were answered after your last visit', () => {
  const g = (over) => ({ direction: 'sent', amount: 15, other: { name: 'Ana' }, status: 'accepted', resolved_at: '2026-11-28T10:00:00Z', ...over });
  const since = '2026-11-28T09:00:00Z';
  assert.deepEqual(giftNotices([g()], since), ['Ana accepted your 15-minute gift. The minutes have been transferred.']);
  assert.match(giftNotices([g({ status: 'declined' })], since)[0], /declined\. Your reserved minutes are back/);
  assert.equal(giftNotices([g({ resolved_at: '2026-11-28T08:00:00Z' })], since).length, 0, 'already seen');
  assert.equal(giftNotices([g({ direction: 'received' })], since).length, 0);
});
