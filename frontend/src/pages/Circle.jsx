import { useState } from 'react';
import { Check, Copy, UserPlus, Users, X } from 'lucide-react';
import { useApp } from '../App.jsx';
import { api } from '../api.js';
import { EmptyState } from '../components/States.jsx';

const EVENTS = {
  task_completed: () => 'completed a task',
  focus_session: (e) => `focused for ${e.amount} min`,
  challenge_joined: () => 'joined a challenge',
  challenge_completed: () => 'finished a challenge with the group',
};

const when = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function Row({ person, children }) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="truncate font-medium">{person.name}</p>
        <p className="truncate text-sm text-muted">@{person.username}</p>
      </div>
      <div className="flex shrink-0 gap-1">{children}</div>
    </li>
  );
}

function IconButton({ label, onClick, icon: Icon, tone = 'text-soft hover:bg-surface-2' }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={`grid size-9 place-items-center rounded-lg pointer-coarse:size-11 ${tone}`}>
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

export default function Circle() {
  const { user, friends, activity, act, reload, setToast, askConfirm } = useApp();
  const [username, setUsername] = useState('');
  const [mine, setMine] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.addFriend(username);
      await reload();
      setUsername('');
      setToast(res.status === 'accepted' ? "You're now friends." : 'Request sent.');
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const saveMine = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.saveUser({ username: mine });
      await reload();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(user.username);
      setToast('Username copied.');
    } catch {
      setToast(`Your username is ${user.username}`);
    }
  };

  const empty = !friends.friends.length && !friends.incoming.length && !friends.outgoing.length;

  return (
    <>
      <h1 className="mb-5 text-2xl font-semibold tracking-tight">Circle</h1>

      <section className="card mb-4 p-4">
        {user.username ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-muted">Your username. Share it so friends can add you.</p>
              <p className="truncate text-lg font-semibold">@{user.username}</p>
            </div>
            <button type="button" className="btn btn-secondary px-3" onClick={copy}>
              <Copy className="size-4" aria-hidden /> Copy
            </button>
          </div>
        ) : (
          <form onSubmit={saveMine}>
            <label htmlFor="my-username" className="label">
              Choose a username so friends can find you
            </label>
            <div className="flex gap-2">
              <input id="my-username" className="input" maxLength={20} autoCapitalize="none" value={mine} onChange={(e) => setMine(e.target.value)} />
              <button type="submit" className="btn btn-primary" disabled={busy || mine.trim().length < 3}>
                Save
              </button>
            </div>
          </form>
        )}
      </section>

      <form onSubmit={add} className="card mb-6 p-4">
        <label htmlFor="friend-username" className="label">
          Add a friend by username
        </label>
        <div className="flex gap-2">
          <input id="friend-username" className="input" autoCapitalize="none" placeholder="e.g. sam_01" value={username} onChange={(e) => setUsername(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={busy || !username.trim()}>
            <UserPlus className="size-4" aria-hidden /> Add
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}
      </form>

      {friends.incoming.length > 0 && (
        <section aria-labelledby="req-heading" className="mb-6">
          <h2 id="req-heading" className="mb-3 text-base font-semibold">
            Requests
          </h2>
          <ul className="card divide-y divide-line">
            {friends.incoming.map(({ id, user: p }) => (
              <Row key={id} person={p}>
                <IconButton label={`Accept ${p.name}`} icon={Check} tone="text-success hover:bg-surface-2" onClick={() => act(() => api.acceptFriend(id))} />
                <IconButton label={`Decline ${p.name}`} icon={X} onClick={() => act(() => api.removeFriend(id))} />
              </Row>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="friends-heading" className="mb-6">
        <h2 id="friends-heading" className="mb-3 text-base font-semibold">
          Friends
        </h2>
        {friends.friends.length ? (
          <ul className="card divide-y divide-line">
            {friends.friends.map(({ id, user: p }) => (
              <Row key={id} person={p}>
                <IconButton
                  label={`Remove ${p.name}`}
                  icon={X}
                  onClick={() =>
                    askConfirm({
                      title: `Remove ${p.name}?`,
                      message: 'You will stop seeing each other’s shared progress. You can add each other again later.',
                      confirmLabel: 'Remove',
                      onConfirm: () => act(() => api.removeFriend(id)),
                    })
                  }
                />
              </Row>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Users}
            title={empty ? 'No friends yet' : 'No friends yet, but requests are on the way'}
            text="Friends only see your name and username, plus progress you choose to share in Profile."
          />
        )}
      </section>

      {friends.outgoing.length > 0 && (
        <section aria-labelledby="sent-heading" className="mb-6">
          <h2 id="sent-heading" className="mb-3 text-base font-semibold">
            Waiting for a reply
          </h2>
          <ul className="card divide-y divide-line">
            {friends.outgoing.map(({ id, user: p }) => (
              <Row key={id} person={p}>
                <IconButton label={`Cancel request to ${p.name}`} icon={X} onClick={() => act(() => api.removeFriend(id))} />
              </Row>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="feed-heading">
        <h2 id="feed-heading" className="mb-3 text-base font-semibold">
          Activity
        </h2>
        {activity.length ? (
          <ul className="space-y-2">
            {activity.map((e) => (
              <li key={e.id} className="card flex items-baseline justify-between gap-3 px-4 py-3 text-sm">
                <p>
                  <span className="font-medium">{e.name}</span> {EVENTS[e.type]?.(e) ?? e.type}
                </p>
                <time dateTime={e.created_at} className="shrink-0 text-xs text-muted">
                  {when(e.created_at)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nothing shared yet. Friends appear here when they choose to share their progress.</p>
        )}
      </section>
    </>
  );
}
