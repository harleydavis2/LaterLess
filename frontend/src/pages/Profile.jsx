import { useState } from 'react';
import { BarChart3, KeyRound, LogOut } from 'lucide-react';
import { useApp } from '../App.jsx';
import ProfileForm from '../components/ProfileForm.jsx';
import InstallApp from '../components/InstallApp.jsx';
import ChangePasswordForm from '../components/ChangePasswordForm.jsx';
import GoalsForm from '../components/GoalsForm.jsx';
import { KEY as TIMER_KEY } from './Focus.jsx';

export default function Profile() {
  const { user, reload, signOut, askConfirm, setToast } = useApp();
  const [changingPassword, setChangingPassword] = useState(false);

  const confirmSignOut = () => {
    if (!localStorage.getItem(TIMER_KEY)) return signOut();
    askConfirm({
      title: 'Sign out?',
      message: 'Your focus timer is still running. Signing out discards that unsaved time.',
      confirmLabel: 'Sign out',
      onConfirm: signOut,
    });
  };

  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Profile</h1>
      <p className="mb-5 text-sm text-muted">
        Signed in as <span className="font-medium text-text">{user.email}</span>
      </p>

      <section className="card mb-4 p-4">
        <ProfileForm
          initialName={user.name}
          submitLabel="Save name"
          onSaved={async () => {
            await reload();
            setToast('Name saved.');
          }}
        />
      </section>

      <section className="card mb-4 p-4">
        <h2 className="mb-3 text-base font-semibold">Goals and limits</h2>
        <GoalsForm
          key={`${user.daily_focus_goal}-${user.weekly_task_goal}-${user.daily_screen_limit}-${user.share_activity}`}
          user={user}
          onSaved={async () => {
            await reload();
            setToast('Goals saved.');
          }}
        />
      </section>

      <a href="#/insights" className="card mb-4 flex items-center gap-3 p-4 hover:bg-surface-2">
        <BarChart3 className="size-5 text-accent" aria-hidden />
        <span className="font-medium">Insights and weekly report</span>
      </a>

      <section className="card mb-4 space-y-3 p-4">
        {changingPassword ? (
          <ChangePasswordForm
            onDone={() => {
              setChangingPassword(false);
              setToast('Password updated.');
            }}
          />
        ) : (
          <button type="button" className="btn btn-secondary w-full" onClick={() => setChangingPassword(true)}>
            <KeyRound className="size-4" aria-hidden /> Change password
          </button>
        )}
        <InstallApp />
        <button type="button" className="btn btn-secondary w-full" onClick={confirmSignOut}>
          <LogOut className="size-4" aria-hidden /> Sign out
        </button>
      </section>
    </>
  );
}
