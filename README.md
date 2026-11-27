# ProcrastiTrack – Make time count (PWA)

A small mobile-first web app for students: plan daily tasks, time focused work, log **why** you delay tasks, and see weekly statistics.

**Stack:** React + Vite + Tailwind CSS + Lucide + Recharts · Node.js + Express · SQLite (Node's built-in `node:sqlite`) · vite-plugin-pwa (Workbox).

## Run it

Requires **Node.js 22.13 or newer** (uses the built-in SQLite module, so nothing native has to compile).

```bash
npm run install:all
```

**Demo / production mode** (one server, PWA installable, works offline):

```bash
npm run build
```

```bash
npm start
```

Open http://localhost:3001.

**Development mode** (hot reload), in two terminals:

```bash
npm --prefix backend run dev
```

```bash
npm --prefix frontend run dev
```

Open http://localhost:5173. Vite proxies `/api` to the backend. The service worker is only active in the production build.

**Tests:** `npm test` runs the backend API test and the statistics unit tests.

**Config** (optional `backend/.env`, see `.env.example`): `PORT` (default 3001) and `DB_PATH` (default `backend/data/laterless.db`). The frontend's dev proxy target can be changed with `API_URL`.

## Deploy on Railway

Railway uses the root `npm run build` and `npm start` scripts, so no extra config is needed. SQLite needs a disk that survives redeploys:

1. In the service, add a **Volume** mounted at `/data`.
2. Add the variable `DB_PATH=/data/laterless.db`.
3. Under Settings → Networking, click **Generate Domain**.

Without the volume, all data (including accounts) is wiped on every deploy.

## Folder structure

```
backend/
  src/schema.sql        database tables, foreign keys, CHECK constraints
  src/db.js             opens SQLite and applies the schema
  src/auth.js           password hashing, session cookies, requireAuth
  src/app.js            Express app: mounts routes, JSON errors, serves frontend/dist
  src/routes/           auth.js, user.js, tasks.js, sessions.js, logs.js, wallet.js, usage.js, friends.js, gifts.js, challenges.js, activity.js
  test/api.test.js      end-to-end API test (in-memory DB)
frontend/
  src/api.js            fetch wrapper + IndexedDB cache of the last loaded data
  src/App.jsx           data loading, tab routing (#/home …), shared modals, context
  src/lib/stats.js      all dashboard/insight statistics (pure functions, unit-tested)
  src/pages/            Auth (sign in / sign up), Home, Tasks, Focus, Insights
  src/components/       TaskCard, TaskForm, DelayForm, Modal, ConfirmDialog, Charts, States …
  vite.config.js        PWA manifest + service worker config
```

## Database

| Table | Columns |
|---|---|
| Users | id, name, email (unique), password_hash, username (unique), timezone, daily_focus_goal, weekly_task_goal, daily_screen_limit, share_activity (default 0), onboarded_at, created_at |
| AuthSessions | token_hash (SHA-256 of the cookie token), user_id, expires_at |
| Tasks | id, user_id, title, description, due_date, estimated_duration, status (pending / in_progress / completed / delayed), reward_minutes (0-30), rewarded_at, created_at, completed_at |
| FocusSessions | id, task_id, start_time, end_time, duration (seconds) |
| ProcrastinationLogs | id, task_id, reason, note, created_at |
| WalletTransactions | id, user_id, type, available_delta, reserved_delta, task_id, gift_id, label, idempotency_key (unique), created_at |
| ScreenTimeLogs | id, user_id, minutes, category, source (wallet / unplanned), note, created_at |
| Friendships | id, user_a < user_b, requester_id, status (pending / accepted) |
| Activity | id, user_id, type, amount, ref_id (opt-in events, never titles) |
| Gifts | id, sender_id, recipient_id, amount, status (pending / accepted / declined / cancelled / expired), message, expires_at |
| Challenges / ChallengeMembers | shared goals (tasks, focus minutes or sessions) among friends |

Deleting a task deletes its sessions and logs; a rewarded task's wallet transaction stays (task_id becomes NULL).

## Earn Your Scroll: how the economy works

- Finishing a task with a reward (0-30 min, suggested from its estimate) credits the wallet **once**, ever (idempotency key `task:<id>`). Un-completing and re-completing never pays twice. Earning is capped at 120 min per local day.
- **Balances are derived** from the `WalletTransactions` ledger and are never client-writable. Available never goes negative; reserved minutes can't be spent.
- "Use time" debits the wallet and is checked against the daily screen-time limit. Screen time is a **self-reported log**; there is no automatic tracking.
- **Gifts** (5-60 min, 60 min/day, friends only) reserve minutes, then are accepted, declined, cancelled or expire after 48 h, resolving exactly once. Expiry is applied lazily on read.
- **Privacy:** friends only ever see your name, username and activity events (e.g. "completed a task") if you opted in. Never titles, notes or usage.
- Constants live in `backend/src/economy.js` and are mirrored in `frontend/src/lib/constants.js`.

## Accounts

- **Sign up** with name, email and a password of 8+ characters; **sign in** with email and password. Sign out is on the Profile tab.
- Passwords are hashed with scrypt (Node's built-in `crypto`) and a random salt. The plain password is never stored.
- Signing in sets a random session token in an `HttpOnly`, `SameSite=Lax` cookie (marked `Secure` over HTTPS) that lasts 30 days. Only the token's SHA-256 is stored.
- Every task, focus session and delay log belongs to one user, and the API only ever returns or changes the signed-in user's own data.
- After 10 failed sign-ins from one IP address, sign-in is blocked for 15 minutes (kept in memory, so it resets when the server restarts).
- Signing out also clears that device's offline cache and any running timer.
- There is no password reset or email verification.
- A database created before accounts existed keeps its old profile and tasks, but nobody can sign into that profile.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/signup` | create an account `{ name, email, password }` and sign in |
| POST | `/api/auth/login` | sign in `{ email, password }` |
| POST | `/api/auth/logout` | sign out |
| GET / PUT | `/api/user` | the signed-in user (`null` if signed out) / update profile and goals |
| POST | `/api/user/onboarded` | finish onboarding |
| GET | `/api/tasks?status=` | list tasks (optional status filter) |
| POST | `/api/tasks` | create a task |
| PATCH | `/api/tasks/:id` | update any fields (sets `completed_at` automatically) |
| DELETE | `/api/tasks/:id` | delete a task |
| GET / POST | `/api/sessions` | list / save focus sessions |
| GET / POST | `/api/logs` | procrastination history / log a delay (also marks the task Delayed) |
| GET | `/api/wallet` | balances, usage today and ledger (read-only) |
| GET / POST | `/api/usage` | usage log / log unplanned time |
| POST | `/api/usage/spend` | use earned minutes (`Idempotency-Key` header supported) |
| GET / POST / DELETE | `/api/friends`, `/api/friends/:id/accept` | friends, requests, accept, remove |
| GET | `/api/activity` | friends' opted-in activity |
| GET / POST | `/api/gifts`, `/api/gifts/:id/accept\|decline\|cancel` | gift time |
| GET / POST | `/api/challenges`, `/:id/join`, `/:id/leave` | shared challenges |

Everything except `/api/auth/*` and `GET /api/user` returns 401 when signed out. All input is validated on the server; errors come back as `{ "error": "message" }` (400, 401, 404, 409 or 429).

## How the main features work

- **Procrastination logging:** "Delay" on any open task opens a sheet with the 6 reasons and an optional note. Insights shows the most common reason, a breakdown, and the full delay history.
- **Focus timer:** a stopwatch tied to one task. Its state is kept in `localStorage` as timestamps, so refreshing or closing the page doesn't lose time. If saving fails (e.g. offline), the time stays on the timer so it can be saved later.
- **Statistics:** nothing is hard-coded. Everything is calculated from the real tasks, sessions and logs in `src/lib/stats.js`, in the user's local timezone.

## Offline support (what it does and doesn't do)

- The app shell (HTML, JS, CSS, icons) is precached by the service worker, so the app opens without a connection after the first visit.
- The last successfully loaded user, tasks, sessions and logs are stored in **IndexedDB**. Offline, the app shows that data with an "offline" banner.
- If there's no connection and nothing cached yet, an offline fallback screen is shown.
- **Changes need a connection.** Creating, editing or logging while offline shows a clear error and nothing is saved. There is **no offline sync**.

## Out of scope / follow-ups

Not built: PROVE (photo/quiz verification), Focus Connect (video), chat, leaderboards, native screen-time tracking, push notifications, email, block/report, account deletion, password reset. Internal identifiers keep the old `laterless` name (cookie, IndexedDB, localStorage) so the rebrand doesn't sign anyone out.
