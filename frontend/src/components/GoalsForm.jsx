import { useState } from 'react';
import { api } from '../api.js';
import NumberChoice from './NumberChoice.jsx';

// Ranges must match backend/src/routes/user.js.
export const GOALS = {
  daily_focus_goal: { label: 'Daily focus goal', unit: 'min', presets: [30, 60, 90], min: 0, max: 600 },
  weekly_task_goal: { label: 'Weekly task goal', unit: 'tasks', presets: [5, 10, 15], min: 0, max: 100 },
  daily_screen_limit: { label: 'Daily screen-time limit', unit: 'min', presets: [30, 60, 120], min: 15, max: 600 },
};

/** The goal inputs; pass `fields` to show a subset (the onboarding steps do). */
export function GoalFields({ values, setValues, fields = Object.keys(GOALS) }) {
  return fields.map((key) => (
    <NumberChoice key={key} id={key} {...GOALS[key]} value={values[key]} onChange={(v) => setValues((s) => ({ ...s, [key]: v }))} />
  ));
}

export function ShareToggle({ checked, onChange }) {
  return (
    <label className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-3 text-sm">
      <input type="checkbox" className="mt-0.5 size-4 accent-accent-strong" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block font-medium">Share my progress with friends</span>
        <span className="block text-muted">
          Friends would see that you completed a task or a focus session, never task names, notes or screen-time numbers. Off by default.
        </span>
      </span>
    </label>
  );
}

/** Goals, screen-time limit and sharing in one form (Profile and "Set new goals"). */
export default function GoalsForm({ user, onSaved, submitLabel = 'Save goals' }) {
  const [values, setValues] = useState({
    daily_focus_goal: user.daily_focus_goal,
    weekly_task_goal: user.weekly_task_goal,
    daily_screen_limit: user.daily_screen_limit,
  });
  const [share, setShare] = useState(!!user.share_activity);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.saveUser({ ...values, share_activity: share });
      await onSaved();
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <GoalFields values={values} setValues={setValues} />
      <p className="text-xs text-muted">Earned minutes never let you go past your screen-time limit.</p>
      <ShareToggle checked={share} onChange={setShare} />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={saving}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </form>
  );
}
