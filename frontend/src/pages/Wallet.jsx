import { Wallet as WalletIcon } from 'lucide-react';
import { useApp } from '../App.jsx';
import { EmptyState } from '../components/States.jsx';
import { TX_TYPES } from '../lib/constants.js';

const dayLabel = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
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
  const { wallet } = useApp();
  const b = wallet.balances;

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
    </>
  );
}
