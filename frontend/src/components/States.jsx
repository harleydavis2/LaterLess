import { CircleAlert, LoaderCircle, WifiOff } from 'lucide-react';

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-full bg-surface-2 text-muted">
        <Icon className="size-6" aria-hidden />
      </div>
      <p className="font-medium">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function FullScreen({ children }) {
  return <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">{children}</main>;
}

export function Loading() {
  return (
    <FullScreen>
      <LoaderCircle className="size-8 animate-spin text-accent" aria-hidden />
      <p className="mt-3 text-sm text-muted" role="status">
        Loading ProcrastiTrack…
      </p>
    </FullScreen>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <FullScreen>
      <CircleAlert className="size-10 text-danger" aria-hidden />
      <h1 className="mt-3 text-lg font-semibold">Something went wrong</h1>
      <p className="mt-1 text-sm text-muted">{message}</p>
      <button className="btn btn-primary mt-5" onClick={onRetry}>
        Try again
      </button>
    </FullScreen>
  );
}

// Offline fallback page: shown when there's no connection and nothing has been cached yet.
export function OfflinePage({ onRetry }) {
  return (
    <FullScreen>
      <WifiOff className="size-10 text-muted" aria-hidden />
      <h1 className="mt-3 text-lg font-semibold">You're offline</h1>
      <p className="mt-1 text-sm text-muted">
        ProcrastiTrack needs a connection the first time it loads your data. After that, your tasks stay viewable offline.
      </p>
      <button className="btn btn-primary mt-5" onClick={onRetry}>
        Try again
      </button>
    </FullScreen>
  );
}
