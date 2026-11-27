import { useState } from 'react';
import { Minus, Wallet as WalletIcon } from 'lucide-react';
import { useApp } from '../App.jsx';
import { EmptyState } from '../components/States.jsx';
import { TX_TYPES } from '../lib/constants.js';
import Modal from '../components/Modal.jsx';
import UseTimeForm from '../components/UseTimeForm.jsx';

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
  const { wallet, reload, setToast } = useApp();
  const [sheet, setSheet] = useState(null); // null | 'spend' | 'log'
  const b = wallet.balances;
  const u = wallet.usage;
  const pct = Math.min(100, Math.round((u.total / u.limit) * 100));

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
        <button type="button" className="text-sm text-muted hover:text-text" onClick={() => setSheet('log')}>
          Log time I already spent
        </button>
      </div>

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

      <Modal open={!!sheet} onClose={() => setSheet(null)} title={sheet === 'spend' ? 'Use scrolling time' : 'Log time already spent'}>
        {sheet && (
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
