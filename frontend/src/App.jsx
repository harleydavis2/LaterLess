import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, WifiOff } from 'lucide-react';
import { api, clearCache, loadAll } from './api.js';
import { focusByTask } from './lib/stats.js';
import { DAILY_EARN_CAP } from './lib/constants.js';
import BottomNav from './components/BottomNav.jsx';
import Modal from './components/Modal.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import TaskForm from './components/TaskForm.jsx';
import DelayForm from './components/DelayForm.jsx';
import { ErrorState, Loading, OfflinePage } from './components/States.jsx';
import Home from './pages/Home.jsx';
import Tasks from './pages/Tasks.jsx';
import Focus, { KEY as TIMER_KEY } from './pages/Focus.jsx';
import Insights from './pages/Insights.jsx';
import Auth from './pages/Auth.jsx';
import Circle from './pages/Circle.jsx';
import Wallet from './pages/Wallet.jsx';
import Challenges from './pages/Challenges.jsx';
import Profile from './pages/Profile.jsx';
import Onboarding from './pages/Onboarding.jsx';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const PAGES = { home: Home, circle: Circle, wallet: Wallet, challenges: Challenges, profile: Profile, tasks: Tasks, focus: Focus, insights: Insights };
// Sub-pages highlight their parent tab and get a back link.
const PARENT = { tasks: 'home', focus: 'home', insights: 'profile' };
const TAB_LABEL = { home: 'Home', profile: 'Profile' };
const pageFromHash = () => {
  const page = location.hash.replace('#/', '');
  return page in PAGES ? page : 'home';
};

export default function App() {
  const [page, setPage] = useState(pageFromHash);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);
  const [taskForm, setTaskForm] = useState(null); // null = closed, {} = new task, task = edit
  const [delayTask, setDelayTask] = useState(null);
  const [confirm, setConfirm] = useState(null); // { title, message, confirmLabel, onConfirm }

  const reload = useCallback(async () => {
    try {
      setData(await loadAll());
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    reload();
    const onHash = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onHash);
    window.addEventListener('online', reload);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('online', reload);
    };
  }, [reload]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // Runs a change, refreshes all data, and shows failures as a toast. Returns true on success.
  const act = useCallback(
    async (fn) => {
      try {
        const result = await fn();
        await reload();
        return result ?? true;
      } catch (err) {
        setToast(err.status === 401 ? 'Your session ended. Please sign in again.' : err.message);
        if (err.status === 401) reload();
        return false;
      }
    },
    [reload]
  );

  // Marks a task complete and tells the user what it earned.
  const completeTask = useCallback(
    async (task) => {
      const res = await act(() => api.updateTask(task.id, { status: 'completed' }));
      if (!res) return false;
      const r = res.reward;
      setToast(
        !r
          ? 'Task complete. Nice work.'
          : r.credited === 0
            ? `Task complete. You've reached today's ${DAILY_EARN_CAP}-minute earning cap. It resets tomorrow.`
            : r.capped
              ? `Task complete. You earned ${r.credited} of ${res.reward_minutes} minutes, because of today's ${DAILY_EARN_CAP}-minute earning cap.`
              : `Task complete. You earned ${r.credited} minutes. Nice work.`
      );
      return true;
    },
    [act]
  );

  // Also wipes this device's cached data and any running timer, so the next person starts clean.
  const signOut = useCallback(
    () =>
      act(async () => {
        await api.logout();
        await clearCache();
        localStorage.removeItem(TIMER_KEY);
        location.hash = '';
      }),
    [act]
  );

  const ctx = useMemo(
    () =>
      data && {
        ...data,
        focus: focusByTask(data.sessions),
        reload,
        act,
        completeTask,
        signOut,
        setToast,
        openTaskForm: setTaskForm,
        openDelay: setDelayTask,
        askConfirm: setConfirm,
      },
    [data, reload, act, completeTask, signOut]
  );

  if (!data && !error) return <Loading />;
  if (!data) return error.offline ? <OfflinePage onRetry={reload} /> : <ErrorState message={error.message} onRetry={reload} />;
  if (!data.user) return <Auth onDone={reload} />;
  if (!data.user.onboarded_at && !data.offline) return <Onboarding user={data.user} onDone={reload} />;

  const Page = PAGES[page];

  return (
    <AppContext.Provider value={ctx}>
      <div className="mx-auto min-h-dvh max-w-lg px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-28 md:ml-56 md:mr-0 md:max-w-3xl md:px-8 md:pt-8 md:pb-10 lg:max-w-5xl">
        {(data.offline || error) && (
          <div role="status" className="mb-4 flex items-start gap-2 rounded-xl bg-warn/15 px-3 py-2 text-sm text-warn">
            <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {data.offline
                ? "You're offline — showing your last saved data. Changes need a connection."
                : `Couldn't refresh: ${error.message}`}
            </span>
          </div>
        )}
        {PARENT[page] && (
          <a href={`#/${PARENT[page]}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
            <ChevronLeft className="size-4" aria-hidden /> {TAB_LABEL[PARENT[page]]}
          </a>
        )}
        <Page />
      </div>

      <BottomNav current={PARENT[page] ?? page} badges={{ circle: data.friends.incoming.length, wallet: data.gifts.incoming.length }} />

      {toast && (
        <div role="alert" className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md md:right-6 md:bottom-6 md:left-auto md:mx-0 rounded-xl bg-elevated px-4 py-3 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}

      <Modal open={!!taskForm} onClose={() => setTaskForm(null)} title={taskForm?.id ? 'Edit task' : 'New task'}>
        {taskForm && (
          <TaskForm
            task={taskForm}
            onCancel={() => setTaskForm(null)}
            onSave={async (values) => {
              await (taskForm.id ? api.updateTask(taskForm.id, values) : api.createTask(values));
              await reload();
              setTaskForm(null);
            }}
          />
        )}
      </Modal>

      <Modal open={!!delayTask} onClose={() => setDelayTask(null)} title="Why are you putting this off?">
        {delayTask && (
          <DelayForm
            task={delayTask}
            onCancel={() => setDelayTask(null)}
            onSave={async (values) => {
              await api.createLog({ task_id: delayTask.id, ...values });
              await reload();
              setDelayTask(null);
              setToast('Delay logged. Small steps count — try 10 minutes in Focus.');
            }}
          />
        )}
      </Modal>

      <ConfirmDialog {...confirm} open={!!confirm} onClose={() => setConfirm(null)} />
    </AppContext.Provider>
  );
}
