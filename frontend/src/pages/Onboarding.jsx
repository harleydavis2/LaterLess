import { useState } from 'react';
import { api } from '../api.js';
import TaskForm from '../components/TaskForm.jsx';
import { GoalFields, ShareToggle } from '../components/GoalsForm.jsx';

const STEPS = ['Welcome', 'Profile', 'Goals', 'Limits', 'First task'];
const suggestUsername = (name) => {
  const base = name.toLowerCase().replace(/[^a-z0-9_]/g, '');
  return (base + '_pt').slice(0, 20).replace(/^_+/, '').padEnd(3, '0');
};

export default function Onboarding({ user, onDone }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username ?? suggestUsername(user.name));
  const [values, setValues] = useState({
    daily_focus_goal: user.daily_focus_goal,
    weekly_task_goal: user.weekly_task_goal,
    daily_screen_limit: user.daily_screen_limit,
  });
  const [share, setShare] = useState(!!user.share_activity);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const next = () => {
    setError(null);
    setStep((s) => s + 1);
  };
  // Saves some fields (plus the timezone, silently), then moves on. Skipping just moves on.
  const save = async (fields) => {
    setBusy(true);
    setError(null);
    try {
      await api.saveUser({ ...fields, timezone: tz });
      setStep((s) => s + 1);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };
  const finish = async () => {
    setBusy(true);
    try {
      await api.finishOnboarding();
      await onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const nav = ({ onContinue, skip = true, label = 'Continue' }) => (
    <div className="mt-6 grid gap-3">
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={onContinue}>
        {busy ? 'Saving…' : label}
      </button>
      <div className="flex justify-between text-sm">
        {step > 0 ? (
          <button type="button" className="text-muted hover:text-text" onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : (
          <span />
        )}
        {skip && (
          <button type="button" className="text-muted hover:text-text" onClick={next}>
            Skip
          </button>
        )}
      </div>
    </div>
  );

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <ol aria-label="Setup progress" className="mb-6 flex justify-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined} className={`h-1.5 w-8 rounded-full ${i <= step ? 'bg-accent' : 'bg-line'}`}>
            <span className="sr-only">{s}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user.name}</h1>
          <p className="mt-2 text-soft">
            Make time count. Finish a task, earn scrolling minutes, and spend them, or gift them to a friend. A few quick questions and you are in.
          </p>
          {nav({ onContinue: next, skip: false, label: 'Get started' })}
        </section>
      )}

      {step === 1 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">Your profile</h1>
          <p className="mt-1 text-sm text-muted">Friends add you by username. Nothing else about you is shown.</p>
          <label htmlFor="ob-name" className="label mt-5">
            Display name
          </label>
          <input id="ob-name" className="input" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
          <label htmlFor="ob-username" className="label mt-4">
            Username
          </label>
          <input id="ob-username" className="input" maxLength={20} autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
          <p className="mt-1 text-xs text-muted">3–20 letters, numbers or underscores.</p>
          {nav({ skip: false, onContinue: () => save({ name, username }) })}
        </section>
      )}

      {step === 2 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">Set your goals</h1>
          <p className="mt-1 text-sm text-muted">Realistic beats ambitious. You can change these any time.</p>
          <div className="mt-5 space-y-4">
            <GoalFields values={values} setValues={setValues} fields={['daily_focus_goal', 'weekly_task_goal']} />
          </div>
          {nav({ onContinue: () => save({ daily_focus_goal: values.daily_focus_goal, weekly_task_goal: values.weekly_task_goal }) })}
        </section>
      )}

      {step === 3 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">Screen-time limit</h1>
          <p className="mt-1 text-sm text-muted">Earned minutes never let you go past this limit.</p>
          <div className="mt-5 space-y-4">
            <GoalFields values={values} setValues={setValues} fields={['daily_screen_limit']} />
            <ShareToggle checked={share} onChange={setShare} />
          </div>
          {nav({ onContinue: () => save({ daily_screen_limit: values.daily_screen_limit, share_activity: share }) })}
        </section>
      )}

      {step === 4 && (
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">Add your first task</h1>
          <p className="mt-1 mb-5 text-sm text-muted">Pick something small you can finish today.</p>
          <TaskForm
            task={{}}
            cancelLabel="Skip for now"
            onCancel={finish}
            onSave={async (task) => {
              await api.createTask(task);
              await finish();
            }}
          />
          <button type="button" className="mt-4 text-sm text-muted hover:text-text" onClick={() => setStep(3)}>
            Back
          </button>
        </section>
      )}
    </main>
  );
}
