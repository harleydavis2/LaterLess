import { useState } from 'react';
import { ArrowRight, BarChart3, CalendarCheck, ListTodo, Plus, Timer, Wallet } from 'lucide-react';
import { useApp } from '../App.jsx';
import TaskCard from '../components/TaskCard.jsx';
import { EmptyState } from '../components/States.jsx';
import { WeeklyChart } from '../components/Charts.jsx';
import { formatDuration, todaySummary, weekSummary, weeklyCompletions } from '../lib/stats.js';
import { dailyInsight, giftNotices } from '../lib/insights.js';

const SEEN_KEY = 'laterless.giftsSeen';
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export default function Home() {
  const { user, tasks, sessions, logs, wallet, gifts, openTaskForm } = useApp();
  // Answers to gifts you sent since you last dismissed this (first visit starts from now, so no old news).
  const [seen, setSeen] = useState(() => {
    const stored = localStorage.getItem(SEEN_KEY);
    if (stored) return stored;
    const now = new Date().toISOString();
    localStorage.setItem(SEEN_KEY, now);
    return now;
  });
  const notices = giftNotices(gifts.recent, seen);
  const dismissNotices = () => {
    const now = new Date().toISOString();
    localStorage.setItem(SEEN_KEY, now);
    setSeen(now);
  };
  const today = todaySummary(tasks);
  const week = weekSummary({ tasks, sessions, logs });
  const insight = dailyInsight({ tasks, sessions, wallet, user });

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[repeat(6,auto)_1fr] lg:items-start lg:gap-x-6">
      <header className="mb-5 lg:col-span-2 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">
            {greeting()}, {user.name}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" className="btn btn-primary px-3" onClick={() => openTaskForm({})}>
            <Plus className="size-4" aria-hidden /> Add task
          </button>
        </div>
      </header>

      {notices.length > 0 && (
        <div role="status" className="card mb-4 lg:col-span-2 flex items-start justify-between gap-3 border-accent/40 bg-accent/10 p-3 text-sm">
          <ul className="space-y-1">
            {notices.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <button type="button" className="shrink-0 text-xs text-muted hover:text-text" onClick={dismissNotices}>
            Dismiss
          </button>
        </div>
      )}

      <section aria-label="Today's progress" className="card mb-3 p-4 lg:col-start-2 lg:row-start-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-soft">Today's completion</h2>
          <span className="text-2xl font-semibold tabular-nums">{today.percent}%</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={today.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Today's completion">
          <div className="h-full rounded-full bg-accent-strong transition-[width]" style={{ width: `${today.percent}%` }} />
        </div>
      </section>

      <section aria-labelledby="insight-heading" className="card mb-6 p-4 lg:col-start-2 lg:row-start-4">
        <h2 id="insight-heading" className="text-base font-semibold">
          Today
        </h2>
        <p className="mt-1 text-sm text-soft">{insight.message}</p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
          {[
            ['Tasks done', `${insight.tasksDone} of ${insight.tasksPlanned}`],
            ['Focus', insight.focusGoal ? `${insight.focusMinutes} / ${insight.focusGoal} min` : `${insight.focusMinutes} min`],
            ['Earned', `${insight.earnedToday} min`],
            ['Screen time', `${insight.usedToday} / ${insight.screenLimit} min`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-surface-2 py-2">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <a href="#/insights" className="mt-3 inline-flex items-center gap-1 text-sm text-accent hover:underline">
          Weekly report <ArrowRight className="size-3.5" aria-hidden />
        </a>
      </section>

      <a href="#/focus" className="card mb-6 lg:col-start-2 lg:row-start-5 flex items-center gap-3 p-4 hover:bg-surface-2">
        <span className="grid size-10 place-items-center rounded-xl bg-accent/15 text-accent">
          <Timer className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Start a focus session</span>
          <span className="block truncate text-sm text-muted">
            {today.list.find((t) => t.status !== 'completed')?.title ?? 'Pick a task and start the timer'}
          </span>
        </span>
        <ArrowRight className="size-4 text-muted" aria-hidden />
      </a>

      <a href="#/wallet" className="card mb-6 lg:col-start-2 lg:row-start-6 flex items-center gap-3 p-4 hover:bg-surface-2">
        <span className="grid size-10 place-items-center rounded-xl bg-accent/15 text-accent">
          <Wallet className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium tabular-nums">{wallet.balances.available} min available</span>
          <span className="block text-sm text-muted tabular-nums">Earned this week: {wallet.balances.earnedWeek} min</span>
        </span>
        <ArrowRight className="size-4 text-muted" aria-hidden />
      </a>

      <section aria-labelledby="today-heading" className="mb-6 lg:col-start-1 lg:row-span-5 lg:row-start-3">
        <h2 id="today-heading" className="mb-3 text-base font-semibold">
          Today's tasks
        </h2>
        {today.list.length ? (
          <ul className="space-y-3">
            {today.list.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={CalendarCheck}
            title="Nothing planned for today"
            text="Add one small task you can finish today."
            action={
              <button className="btn btn-primary" onClick={() => openTaskForm({})}>
                <Plus className="size-4" aria-hidden /> Add task
              </button>
            }
          />
        )}
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:col-start-1 lg:row-start-8">
        <a href="#/tasks" className="btn btn-secondary">
          <ListTodo className="size-4" aria-hidden /> All tasks
        </a>
        <a href="#/insights" className="btn btn-secondary">
          <BarChart3 className="size-4" aria-hidden /> Insights
        </a>
      </div>

      <section aria-labelledby="week-heading" className="card p-4 lg:col-start-2 lg:row-start-7">
        <h2 id="week-heading" className="text-base font-semibold">
          This week
        </h2>
        <dl className="mt-3 mb-2 grid grid-cols-3 gap-2 text-center">
          {[
            ['Completed', week.completed],
            ['Focused', formatDuration(week.focusSeconds)],
            ['Delays', week.delays],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-bg py-2">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <WeeklyChart data={weeklyCompletions(tasks)} height={130} />
      </section>
    </div>
  );
}
