import { useState } from 'react';
import { Plus, Trophy } from 'lucide-react';
import { useApp } from '../App.jsx';
import { api } from '../api.js';
import { EmptyState } from '../components/States.jsx';
import Modal from '../components/Modal.jsx';
import ChallengeForm, { goalText } from '../components/ChallengeForm.jsx';
import { localDate } from '../lib/stats.js';

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const shortDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function timing(c) {
  const today = localDate();
  if (c.phase === 'upcoming') return `Starts ${shortDate(c.start_date)}`;
  if (c.phase === 'ended') return `Ended ${shortDate(c.end_date)}`;
  const left = daysBetween(today, c.end_date);
  return left === 0 ? 'Last day' : `${left} day${left === 1 ? '' : 's'} left`;
}

function ChallengeCard({ c, children }) {
  const { total, target, mine, done, members_done } = c.progress;
  const pct = Math.min(100, Math.round((total / target) * 100));
  return (
    <li className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-medium break-words">{c.title}</h3>
          <p className="text-sm text-muted">
            {goalText(c)} · {timing(c)}
          </p>
        </div>
        {done && <span className="shrink-0 rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">Goal reached</span>}
      </div>
      {c.joined && (
        <>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={total} aria-valuemin={0} aria-valuemax={target} aria-label={`${c.title} progress`}>
            <div className="h-full rounded-full bg-accent-strong transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm tabular-nums">
            {c.scope === 'group' ? (
              <>
                <span className="font-semibold">{total}</span> of {target} together · you added {mine}
              </>
            ) : (
              <>
                <span className="font-semibold">{total}</span> of {target}
                {c.member_count > 1 && ` · ${members_done} of ${c.member_count} have reached it`}
              </>
            )}
          </p>
        </>
      )}
      <p className="mt-2 text-xs text-muted">
        By {c.creator.name} · {c.member_count} {c.member_count === 1 ? 'member' : 'members'}
        {c.joined && c.members.length > 0 && ` · ${c.members.filter((m) => m.contributed).map((m) => m.name).join(', ') || 'no one yet'} contributed`}
      </p>
      {children}
    </li>
  );
}

export default function Challenges() {
  const { challenges, act, reload, setToast, askConfirm } = useApp();
  const [creating, setCreating] = useState(false);

  const live = challenges.mine.filter((c) => c.phase !== 'ended');
  const finished = challenges.mine.filter((c) => c.phase === 'ended');

  return (
    <>
      <header className="mb-5 flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Challenges</h1>
        <button type="button" className="btn btn-primary px-3" onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden /> New
        </button>
      </header>

      <section aria-labelledby="live-heading" className="mb-6">
        <h2 id="live-heading" className="mb-3 text-base font-semibold">
          Your challenges
        </h2>
        {live.length ? (
          <ul className="space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
            {live.map((c) => (
              <ChallengeCard key={c.id} c={c}>
                <button
                  type="button"
                  className="mt-3 text-xs text-muted hover:text-text"
                  onClick={() =>
                    askConfirm({
                      title: `Leave "${c.title}"?`,
                      message: 'Your contribution leaves with you. You can rejoin while it is still running.',
                      confirmLabel: 'Leave',
                      onConfirm: () => act(() => api.leaveChallenge(c.id)),
                    })
                  }
                >
                  Leave challenge
                </button>
              </ChallengeCard>
            ))}
          </ul>
        ) : (
          <EmptyState icon={Trophy} title="No challenges right now" text="Challenges are optional shared goals with friends. Start one, or join one a friend made." />
        )}
      </section>

      {challenges.discover.length > 0 && (
        <section aria-labelledby="discover-heading" className="mb-6">
          <h2 id="discover-heading" className="mb-3 text-base font-semibold">
            From your friends
          </h2>
          <ul className="space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
            {challenges.discover.map((c) => (
              <ChallengeCard key={c.id} c={c}>
                <button
                  type="button"
                  className="btn btn-primary mt-3 w-full"
                  onClick={async () => (await act(() => api.joinChallenge(c.id))) && setToast(`You joined ${c.title}.`)}
                >
                  Join
                </button>
              </ChallengeCard>
            ))}
          </ul>
        </section>
      )}

      {finished.length > 0 && (
        <section aria-labelledby="done-heading">
          <h2 id="done-heading" className="mb-3 text-base font-semibold">
            Finished
          </h2>
          <ul className="space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
            {finished.map((c) => (
              <ChallengeCard key={c.id} c={c}>
                <p className="mt-3 text-sm text-soft">
                  {c.progress.done ? 'You reached the goal. Nice work.' : 'This one did not reach its goal, and that is okay.'}{' '}
                  <a href="#/profile" className="text-accent underline">
                    What would you like to work on next?
                  </a>
                </p>
              </ChallengeCard>
            ))}
          </ul>
        </section>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="New challenge">
        {creating && (
          <ChallengeForm
            onCancel={() => setCreating(false)}
            onSave={async (values) => {
              await api.createChallenge(values);
              await reload();
              setCreating(false);
              setToast('Challenge created. Friends can join it from their Challenges tab.');
            }}
          />
        )}
      </Modal>
    </>
  );
}
