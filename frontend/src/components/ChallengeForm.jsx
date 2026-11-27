import { useState } from 'react';
import { addDays, localDate } from '../lib/stats.js';

const PRESETS = [
  { name: 'Focus Friday', goal_type: 'focus_sessions', target: 1, scope: 'each', days: 1, blurb: 'One focus session, your own pace.' },
  { name: 'Study Together', goal_type: 'focus_sessions', target: 10, scope: 'group', days: 7, blurb: 'The group finishes 10 sessions in a week.' },
  { name: 'Weekly Squad', goal_type: 'tasks_completed', target: 10, scope: 'group', days: 7, blurb: 'The group completes 10 tasks in a week.' },
];

export const GOAL_UNITS = {
  tasks_completed: ['task', 'tasks'],
  focus_sessions: ['focus session', 'focus sessions'],
  focus_minutes: ['focus minute', 'focus minutes'],
};

export const goalText = (c) => `${c.scope === 'group' ? 'Together' : 'Each'}: ${c.target} ${GOAL_UNITS[c.goal_type][c.target === 1 ? 0 : 1]}`;

/** Start a challenge from a preset or from scratch. Friends choose whether to join; nothing here is a ranking. */
export default function ChallengeForm({ onSave, onCancel }) {
  const today = localDate();
  const [v, setV] = useState({ title: '', goal_type: 'focus_sessions', target: 5, scope: 'group', start_date: today, end_date: addDays(today, 6) });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setV({ ...v, [key]: e.target.value });

  const usePreset = (p) => setV({ title: p.name, goal_type: p.goal_type, target: p.target, scope: p.scope, start_date: today, end_date: addDays(today, p.days - 1) });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({ ...v, target: Number(v.target) });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <p className="label">Start from</p>
        <div className="grid gap-2">
          {PRESETS.map((p) => (
            <button key={p.name} type="button" onClick={() => usePreset(p)} className="card px-4 py-2.5 text-left hover:bg-surface-2">
              <span className="block text-sm font-medium">{p.name}</span>
              <span className="block text-xs text-muted">{p.blurb}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="ch-title" className="label">
          Name
        </label>
        <input id="ch-title" className="input" required maxLength={60} value={v.title} onChange={set('title')} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="ch-goal" className="label">
            Counts
          </label>
          <select id="ch-goal" className="input" value={v.goal_type} onChange={set('goal_type')}>
            <option value="focus_sessions">Focus sessions</option>
            <option value="focus_minutes">Focus minutes</option>
            <option value="tasks_completed">Tasks completed</option>
          </select>
        </div>
        <div>
          <label htmlFor="ch-target" className="label">
            Target
          </label>
          <input id="ch-target" type="number" inputMode="numeric" className="input" min={1} max={10000} required value={v.target} onChange={set('target')} />
        </div>
      </div>
      <div>
        <label htmlFor="ch-scope" className="label">
          Who reaches it
        </label>
        <select id="ch-scope" className="input" value={v.scope} onChange={set('scope')}>
          <option value="group">The group, together</option>
          <option value="each">Each person, at their own pace</option>
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="ch-start" className="label">
            Starts
          </label>
          <input id="ch-start" type="date" className="input" required value={v.start_date} onChange={set('start_date')} />
        </div>
        <div>
          <label htmlFor="ch-end" className="label">
            Ends
          </label>
          <input id="ch-end" type="date" className="input" required value={v.end_date} onChange={set('end_date')} />
        </div>
      </div>
      <p className="text-xs text-muted">Only your friends can see and join it. Nobody has to, and nothing happens if a goal is missed.</p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Creating…' : 'Create'}
        </button>
      </div>
    </form>
  );
}
