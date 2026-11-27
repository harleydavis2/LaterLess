import { ArrowRight, BarChart3, CalendarCheck, ListTodo, Plus, Timer, Wallet } from 'lucide-react';
import { useApp } from '../App.jsx';
import TaskCard from '../components/TaskCard.jsx';
import { EmptyState } from '../components/States.jsx';
import { WeeklyChart } from '../components/Charts.jsx';
import { formatDuration, todaySummary, weekSummary, weeklyCompletions } from '../lib/stats.js';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

function Stat({ label, value, tone = 'text-text' }) {
  return (
    <div className="card px-3 py-3">
      <p className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{label}</p>
    </div>
  );
}

export default function Home() {
  const { user, tasks, sessions, logs, wallet, openTaskForm } = useApp();
  const today = todaySummary(tasks);
  const week = weekSummary({ tasks, sessions, logs });

  return (
    <>
      <header className="mb-5 flex items-start justify-between gap-3">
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

      <section aria-label="Today's progress" className="card mb-3 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-soft">Today's completion</h2>
          <span className="text-2xl font-semibold tabular-nums">{today.percent}%</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={today.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Today's completion">
          <div className="h-full rounded-full bg-accent-strong transition-[width]" style={{ width: `${today.percent}%` }} />
        </div>
      </section>

      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Planned today" value={today.planned} />
        <Stat label="Completed" value={today.completed} tone="text-accent" />
        <Stat label="Delayed" value={today.delayed} tone={today.delayed ? 'text-warn' : 'text-text'} />
      </div>

      <a href="#/focus" className="card mb-6 flex items-center gap-3 p-4 hover:bg-surface-2">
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

      <a href="#/wallet" className="card mb-6 flex items-center gap-3 p-4 hover:bg-surface-2">
        <span className="grid size-10 place-items-center rounded-xl bg-accent/15 text-accent">
          <Wallet className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium tabular-nums">{wallet.balances.available} min available</span>
          <span className="block text-sm text-muted tabular-nums">Earned this week: {wallet.balances.earnedWeek} min</span>
        </span>
        <ArrowRight className="size-4 text-muted" aria-hidden />
      </a>

      <section aria-labelledby="today-heading" className="mb-6">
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

      <div className="mb-6 grid grid-cols-2 gap-3">
        <a href="#/tasks" className="btn btn-secondary">
          <ListTodo className="size-4" aria-hidden /> All tasks
        </a>
        <a href="#/insights" className="btn btn-secondary">
          <BarChart3 className="size-4" aria-hidden /> Insights
        </a>
      </div>

      <section aria-labelledby="week-heading" className="card p-4">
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
    </>
  );
}
