import { useRef, useState } from 'react';
import { api } from '../api.js';

const PRESETS = [5, 10, 15, 30];
// Must match CATEGORIES in backend/src/wallet.js.
export const CATEGORIES = [
  ['social', 'Social'],
  ['video', 'Video'],
  ['games', 'Games'],
  ['browsing', 'Browsing'],
  ['other', 'Other'],
];

/**
 * mode 'spend': use earned minutes. mode 'log': record time that already happened (never blocked, never touches the wallet).
 * All usage is self-reported.
 */
export default function UseTimeForm({ mode, wallet, onDone, onCancel }) {
  const [minutes, setMinutes] = useState(10);
  const [category, setCategory] = useState('video');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  // One key per opened form: tapping Confirm twice, or a retry, can only spend once.
  const key = useRef(crypto.randomUUID());

  const spend = mode === 'spend';
  const { available } = wallet.balances;
  const { total, limit } = wallet.usage;
  const n = Number(minutes) || 0;
  const tooMuch = spend && n > available;

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = { minutes: n, category, note: note.trim() || null };
      await (spend ? api.spendTime(body, key.current) : api.logUsage(body));
      await onDone(spend ? `Enjoy it. ${n} minutes used.` : 'Logged. Thanks for keeping track.');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <p className="label">{spend ? 'How long?' : 'How long was it?'}</p>
        <div className="mb-2 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={n === p}
              onClick={() => setMinutes(p)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                n === p ? 'border-accent bg-accent-strong text-white' : 'border-line bg-surface text-soft hover:bg-surface-2'
              }`}
            >
              {p} min
            </button>
          ))}
        </div>
        <label htmlFor="use-minutes" className="sr-only">
          Minutes
        </label>
        <input id="use-minutes" type="number" inputMode="numeric" className="input" min={1} max={600} step={1} required value={minutes} onChange={(e) => setMinutes(e.target.value)} />
      </div>

      <div>
        <p className="label">What for?</p>
        <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
          {CATEGORIES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={category === value}
              onClick={() => setCategory(value)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                category === value ? 'border-accent bg-accent-strong text-white' : 'border-line bg-surface text-soft hover:bg-surface-2'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="use-note" className="label">
          Note <span className="font-normal text-muted">(optional)</span>
        </label>
        <input id="use-note" className="input" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      <p className="rounded-xl bg-surface-2 p-3 text-sm text-soft">
        {spend ? (
          tooMuch ? (
            <>You have {available} minutes available.</>
          ) : (
            <>
              After this: <strong className="text-text">{available - n} min left</strong> in your wallet, and {total + n} of your {limit}-minute limit used today.
            </>
          )
        ) : (
          <>This only records what already happened. It does not change your wallet. Self-reported.</>
        )}
      </p>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving || tooMuch || n < 1}>
          {saving ? 'Saving…' : spend ? 'Use time' : 'Log time'}
        </button>
      </div>
    </form>
  );
}
