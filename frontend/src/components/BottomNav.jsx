import { CircleUserRound, House, Trophy, Users, Wallet } from 'lucide-react';

const ITEMS = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'circle', label: 'Circle', icon: Users },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
  { id: 'challenges', label: 'Challenges', icon: Trophy },
  { id: 'profile', label: 'Profile', icon: CircleUserRound },
];

// badges: { [tabId]: count } — a small count for things waiting on the user.
export default function BottomNav({ current, badges = {} }) {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:inset-y-0 md:right-auto md:w-56 md:border-t-0 md:border-r md:pt-6 md:pb-0">
      <p className="mb-4 hidden px-6 text-lg font-semibold tracking-tight md:block">ProcrastiTrack</p>
      <ul className="mx-auto grid max-w-lg grid-cols-5 md:flex md:max-w-none md:flex-col md:gap-1 md:px-3">
        {ITEMS.map(({ id, label, icon: Icon }) => {
          const active = id === current;
          const badge = badges[id];
          return (
            <li key={id}>
              <a
                href={`#/${id}`}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium md:flex-row md:gap-3 md:rounded-xl md:px-3 md:py-2.5 md:text-sm ${active ? 'text-accent md:bg-surface-2' : 'text-muted hover:text-text'}`}
              >
                <span className="relative">
                  <Icon className="size-5" strokeWidth={active ? 2.4 : 2} aria-hidden />
                  {badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 grid min-w-4 place-items-center rounded-full bg-accent-strong px-1 text-[10px] leading-4 text-white">
                      <span className="sr-only">{badge} waiting: </span>
                      {badge}
                    </span>
                  )}
                </span>
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
