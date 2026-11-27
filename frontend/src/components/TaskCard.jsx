import { CalendarDays, Check, Coins, Hourglass, Pencil, Timer, Trash2 } from 'lucide-react';
import { useApp } from '../App.jsx';
import { api } from '../api.js';
import { STATUSES } from '../lib/constants.js';
import { dueLabel, formatDuration, localDate } from '../lib/stats.js';

export function StatusBadge({ status }) {
  const s = STATUSES[status];
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${s.badge}`}>{s.label}</span>;
}

function Action({ icon: Icon, label, onClick, danger }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs pointer-coarse:min-h-11 font-medium ${
        danger ? 'text-danger hover:bg-danger/15' : 'text-soft hover:bg-surface-2'
      }`}
    >
      <Icon className="size-3.5" aria-hidden />
      {label}
    </button>
  );
}

export default function TaskCard({ task }) {
  const { act, completeTask, focus, openTaskForm, openDelay, askConfirm } = useApp();
  const done = task.status === 'completed';
  const overdue = !done && task.due_date < localDate();
  const worked = focus[task.id];

  return (
    <li className="card p-4">
      <div className="flex items-start gap-3">
        <button
          type="button"
          aria-label={done ? `Mark "${task.title}" as not completed` : `Mark "${task.title}" as completed`}
          onClick={() =>
            done
              ? act(() => api.updateTask(task.id, { status: 'pending' }))
              : askConfirm({
                  title: `Mark "${task.title}" complete?`,
                  message: task.rewarded_at
                    ? 'Its reward was already paid, so you will not earn it twice.'
                    : task.reward_minutes
                      ? `You'll earn ${task.reward_minutes} minutes of scrolling time.`
                      : 'This task has no reward.',
                  confirmLabel: 'Mark complete',
                  tone: 'primary',
                  onConfirm: () => completeTask(task),
                })
          }
          className="-m-2.5 grid size-11 shrink-0 place-items-center"
        >
          <span className={`grid size-6 place-items-center rounded-full border-2 transition-colors ${
            done ? 'border-accent bg-accent-strong text-white' : 'border-line-strong'
          }`}>
            {done && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className={`leading-snug font-medium break-words ${done ? 'text-muted line-through' : ''}`}>{task.title}</h3>
            <StatusBadge status={task.status} />
          </div>
          {task.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{task.description}</p>}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <span className={`inline-flex items-center gap-1 ${overdue ? 'font-medium text-danger' : ''}`}>
              <CalendarDays className="size-3.5" aria-hidden />
              {dueLabel(task.due_date)}
              {overdue && ' · overdue'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Timer className="size-3.5" aria-hidden />
              {task.estimated_duration}m planned
              {worked ? ` · ${formatDuration(worked)} worked` : ''}
            </span>
            {task.reward_minutes > 0 && (
              <span className={`inline-flex items-center gap-1 ${task.rewarded_at ? 'text-success' : 'text-accent'}`}>
                <Coins className="size-3.5" aria-hidden />
                {task.rewarded_at ? `Earned ${task.reward_minutes} min` : `+${task.reward_minutes} min`}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-1 border-t border-line pt-2">
        {!done && <Action icon={Hourglass} label="Delay" onClick={() => openDelay(task)} />}
        <Action icon={Pencil} label="Edit" onClick={() => openTaskForm(task)} />
        <Action
          icon={Trash2}
          label="Delete"
          danger
          onClick={() =>
            askConfirm({
              title: 'Delete task?',
              message: `"${task.title}" and all its focus sessions and delay records will be permanently deleted.`,
              onConfirm: () => act(() => api.deleteTask(task.id)),
            })
          }
        />
      </div>
    </li>
  );
}
