import { useState } from 'react';
import { Check, Gift, Minus, Wallet as WalletIcon, X } from 'lucide-react';
import { useApp } from '../App.jsx';
import { EmptyState } from '../components/States.jsx';
import { TX_TYPES } from '../lib/constants.js';
import Modal from '../components/Modal.jsx';
import UseTimeForm from '../components/UseTimeForm.jsx';
import GiftForm from '../components/GiftForm.jsx';
import { GIFT_MIN } from '../lib/constants.js';
import { api } from '../api.js';

const dayLabel = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const expiry = (iso) => {
  const hours = Math.max(0, Math.ceil((new Date(iso) - Date.now()) / 36e5));
  return hours > 1 ? `Expires in ${hours} hours` : 'Expires within the hour';
};
const timeLabel = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

function Small({ label, value }) {
  return (
    <div className="rounded-xl bg-surface-2 py-2 text-center">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function Amount({ tx }) {
  // Reservations move minutes between buckets; show the change to what you can spend, or the held amount.
  const n = tx.available_delta !== 0 ? tx.available_delta : tx.reserved_delta;
  const tone = tx.available_delta > 0 ? 'text-success' : tx.available_delta < 0 ? 'text-soft' : 'text-muted';
  return (
    <span className={`shrink-0 font-semibold tabular-nums ${tone}`}>
      {n > 0 ? '+' : ''}
      {n} min
    </span>
  );
}

export default function Wallet() {
  const { wallet, gifts, friends, act, reload, setToast } = useApp();
  const [sheet, setSheet] = useState(null); // null | 'spend' | 'log' | 'gift'
  const b = wallet.balances;
  const u = wallet.usage;
  const pct = Math.min(100, Math.round((u.total / u.limit) * 100));

  // Accept, decline or cancel. If the gift was settled some other way meanwhile, say so instead of claiming success.
  const answer = async (gift, call, expected) => {
    const res = await act(() => call(gift.id));
    if (!res) return;
    if (res.status !== expected) return setToast(`This gift is no longer waiting. It was ${res.status}.`);
    setToast(
      expected === 'accepted'
        ? `Gift accepted. ${gift.amount} minutes were added to your wallet.`
        : expected === 'declined'
          ? 'Gift declined.'
          : 'Gift cancelled. Your minutes are back in your wallet.'
    );
  };

  // Group the history by local day, newest first.
  const days = [];
  for (const tx of wallet.transactions) {
    const label = dayLabel(tx.created_at);
    if (days.at(-1)?.label !== label) days.push({ label, items: [] });
    days.at(-1).items.push(tx);
  }

  return (
    <>
      <h1 className="mb-5 text-2xl font-semibold tracking-tight">Wallet</h1>

      <section aria-label="Balance" className="card mb-6 p-4">
        <p className="text-sm text-muted">Available to use or gift</p>
        <p className="mt-1 text-4xl font-semibold tabular-nums">
          {b.available} <span className="text-base font-medium text-muted">min</span>
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Small label="Reserved" value={`${b.reserved} min`} />
          <Small label="Earned this week" value={`${b.earnedWeek} min`} />
          <Small label="Used today" value={`${b.spentToday} min`} />
        </div>
      </section>

      <div className="mb-6 grid gap-3">
        <button type="button" className="btn btn-primary" disabled={b.available < 1} onClick={() => setSheet('spend')}>
          <Minus className="size-4" aria-hidden /> Use time
        </button>
        {b.available < 1 && <p className="-mt-1 text-center text-xs text-muted">Complete a task to earn minutes you can use.</p>}
        <button type="button" className="btn btn-secondary" disabled={b.available < GIFT_MIN || !friends.friends.length} onClick={() => setSheet('gift')}>
          <Gift className="size-4" aria-hidden /> Gift time
        </button>
        {!friends.friends.length ? (
          <p className="-mt-1 text-center text-xs text-muted">
            Add a friend in <a href="#/circle" className="underline">Circle</a> to gift minutes.
          </p>
        ) : (
          b.available < GIFT_MIN && <p className="-mt-1 text-center text-xs text-muted">You need at least {GIFT_MIN} available minutes to gift.</p>
        )}
        <button type="button" className="text-sm text-muted hover:text-text" onClick={() => setSheet('log')}>
          Log time I already spent
        </button>
      </div>

      {gifts.incoming.length > 0 && (
        <section aria-labelledby="inbox-heading" className="mb-6">
          <h2 id="inbox-heading" className="mb-3 text-base font-semibold">
            Gift inbox
          </h2>
          <ul className="space-y-2">
            {gifts.incoming.map((g) => (
              <li key={g.id} className="card p-4">
                <p className="font-medium">
                  {g.other.name} sent you {g.amount} min
                </p>
                {g.message && <p className="mt-1 text-sm text-soft">“{g.message}”</p>}
                <p className="mt-1 text-xs text-muted">{expiry(g.expires_at)}</p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <button type="button" className="btn btn-secondary" onClick={() => answer(g, api.declineGift, 'declined')}>
                    <X className="size-4" aria-hidden /> Decline
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => answer(g, api.acceptGift, 'accepted')}>
                    <Check className="size-4" aria-hidden /> Accept
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {gifts.outgoing.length > 0 && (
        <section aria-labelledby="sent-heading" className="mb-6">
          <h2 id="sent-heading" className="mb-3 text-base font-semibold">
            Sent, waiting for a reply
          </h2>
          <ul className="card divide-y divide-line">
            {gifts.outgoing.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {g.amount} min to {g.other.name}
                  </p>
                  <p className="text-xs text-muted">Reserved · {expiry(g.expires_at)}</p>
                </div>
                <button type="button" className="btn btn-secondary px-3 py-1.5" onClick={() => answer(g, api.cancelGift, 'cancelled')}>
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="usage-heading" className="card mb-6 p-4">
        <div className="flex items-baseline justify-between">
          <h2 id="usage-heading" className="text-base font-semibold">
            Today's screen time
          </h2>
          <span className="text-xs text-muted">Self-reported</span>
        </div>
        <p className="mt-2 text-sm tabular-nums">
          <span className="text-2xl font-semibold">{u.total}</span> of {u.limit} min
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={u.total} aria-valuemin={0} aria-valuemax={u.limit} aria-label="Screen time used today">
          <div className="h-full rounded-full bg-accent-strong transition-[width]" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted tabular-nums">
          {u.wallet} min from your wallet · {u.unplanned} min logged separately
        </p>
      </section>

      <h2 className="mb-3 text-base font-semibold">History</h2>
      {days.length ? (
        days.map((d) => (
          <section key={d.label} aria-label={d.label} className="mb-5">
            <h3 className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">{d.label}</h3>
            <ul className="card divide-y divide-line">
              {d.items.map((tx) => (
                <li key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium break-words">{TX_TYPES[tx.type] ?? tx.type}</p>
                    <p className="truncate text-xs text-muted">
                      {tx.label} · {timeLabel(tx.created_at)}
                    </p>
                  </div>
                  <Amount tx={tx} />
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <EmptyState icon={WalletIcon} title="Nothing here yet" text="Finish a task that has a reward and your minutes show up here." />
      )}

      <Modal open={!!sheet} onClose={() => setSheet(null)} title={sheet === 'spend' ? 'Use scrolling time' : sheet === 'gift' ? 'Gift time' : 'Log time already spent'}>
        {sheet === 'gift' && (
          <GiftForm
            wallet={wallet}
            friends={friends.friends}
            onCancel={() => setSheet(null)}
            onDone={async (message) => {
              await reload();
              setSheet(null);
              setToast(message);
            }}
          />
        )}
        {(sheet === 'spend' || sheet === 'log') && (
          <UseTimeForm
            mode={sheet}
            wallet={wallet}
            onCancel={() => setSheet(null)}
            onDone={async (message) => {
              await reload();
              setSheet(null);
              setToast(message);
            }}
          />
        )}
      </Modal>
    </>
  );
}
