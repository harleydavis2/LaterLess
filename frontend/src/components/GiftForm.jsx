import { useState } from 'react';
import { api } from '../api.js';
import { GIFT_EXPIRY_HOURS, GIFT_MAX, GIFT_MIN } from '../lib/constants.js';

const PRESETS = [5, 10, 15, 30];

/** Gift earned minutes to a friend: choose a friend, choose an amount, review, confirm. */
export default function GiftForm({ wallet, friends, onDone, onCancel }) {
  const [step, setStep] = useState(0);
  const [friend, setFriend] = useState(null);
  const [amount, setAmount] = useState(10);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  const max = Math.min(wallet.balances.available, GIFT_MAX);
  const n = Number(amount) || 0;
  const valid = Number.isInteger(n) && n >= GIFT_MIN && n <= max;

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      await api.createGift({ recipient_id: friend.id, amount: n, message: message.trim() || null });
      await onDone(`${n} minutes are reserved for ${friend.name}. They'll be added to their wallet if accepted.`);
    } catch (err) {
      setError(err.message);
      setSending(false);
    }
  };

  if (step === 0)
    return (
      <div>
        <p className="label">Who is it for?</p>
        <ul className="space-y-2">
          {friends.map(({ user: p }) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  setFriend(p);
                  setStep(1);
                }}
                className="card flex w-full items-center justify-between px-4 py-3 text-left hover:bg-surface-2"
              >
                <span className="font-medium">{p.name}</span>
                <span className="text-sm text-muted">@{p.username}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-secondary mt-4 w-full" onClick={onCancel}>
          Cancel
        </button>
      </div>
    );

  if (step === 1)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setStep(2);
        }}
        className="space-y-4"
      >
        <p className="text-sm text-muted">
          Gift to <span className="font-medium text-text">{friend.name}</span>. You have {wallet.balances.available} minutes available.
        </p>
        <div>
          <p className="label">How many minutes?</p>
          <div className="mb-2 flex flex-wrap gap-2">
            {PRESETS.filter((p) => p <= max).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={n === p}
                onClick={() => setAmount(p)}
                className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                  n === p ? 'border-accent bg-accent-strong text-white' : 'border-line bg-surface text-soft hover:bg-surface-2'
                }`}
              >
                {p} min
              </button>
            ))}
          </div>
          <label htmlFor="gift-amount" className="sr-only">
            Minutes
          </label>
          <input id="gift-amount" type="number" inputMode="numeric" className="input" min={GIFT_MIN} max={max} step={1} required value={amount} onChange={(e) => setAmount(e.target.value)} />
          <p className="mt-1 text-xs text-muted">
            {GIFT_MIN}–{GIFT_MAX} minutes per gift.
          </p>
        </div>
        <div>
          <label htmlFor="gift-message" className="label">
            Message <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="gift-message" className="input" maxLength={120} value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn btn-secondary" onClick={() => setStep(0)}>
            Back
          </button>
          <button type="submit" className="btn btn-primary" disabled={!valid}>
            Review
          </button>
        </div>
      </form>
    );

  return (
    <div>
      <p className="text-lg font-semibold">
        Send {n} min to {friend.name}?
      </p>
      <p className="mt-2 text-sm text-soft">
        The minutes are reserved until {friend.name} accepts. If they decline, or don't reply within {GIFT_EXPIRY_HOURS} hours, they come back to your wallet.
      </p>
      {message.trim() && <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">“{message.trim()}”</p>}
      <p className="mt-3 text-sm text-muted">After sending you'll have {wallet.balances.available - n} minutes available.</p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-secondary" disabled={sending} onClick={() => setStep(1)}>
          Back
        </button>
        <button type="button" className="btn btn-primary" disabled={sending} onClick={send}>
          {sending ? 'Sending…' : 'Send gift'}
        </button>
      </div>
    </div>
  );
}
