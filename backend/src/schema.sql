-- LaterLess database schema (SQLite). Timestamps are ISO-8601 UTC strings.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS Users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  email          TEXT NOT NULL UNIQUE,         -- stored lowercase
  password_hash  TEXT NOT NULL,                -- scrypt "salt:hash" (hex), never the password
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Signed-in browsers. The cookie holds a random token; only its SHA-256 is stored here.
CREATE TABLE IF NOT EXISTS AuthSessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS Tasks (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id             INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  description         TEXT,
  due_date            TEXT NOT NULL,              -- local date, YYYY-MM-DD
  estimated_duration  INTEGER NOT NULL,           -- minutes
  status              TEXT NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'in_progress', 'completed', 'delayed')),
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  completed_at        TEXT
);

CREATE TABLE IF NOT EXISTS FocusSessions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id     INTEGER NOT NULL REFERENCES Tasks(id) ON DELETE CASCADE,
  start_time  TEXT NOT NULL,
  end_time    TEXT NOT NULL,
  duration    INTEGER NOT NULL CHECK (duration > 0)  -- seconds actually worked (pauses excluded)
);

CREATE TABLE IF NOT EXISTS ProcrastinationLogs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id     INTEGER NOT NULL REFERENCES Tasks(id) ON DELETE CASCADE,
  reason      TEXT NOT NULL CHECK (reason IN (
                'Lack of motivation', 'Social media distraction', 'Tiredness',
                'Fear of failure', 'Task feels difficult', 'Other')),
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- The earned-minutes ledger. Balances are SUMs of these rows; rows are only ever added by the server.
-- available_delta / reserved_delta are minutes (reserved = held for a gift that is waiting to be accepted).
CREATE TABLE IF NOT EXISTS WalletTransactions (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  type             TEXT NOT NULL CHECK (type IN (
                     'TASK_REWARD', 'SCREEN_TIME_SPENT', 'GIFT_RESERVED', 'GIFT_ACCEPTED',
                     'GIFT_RECEIVED', 'GIFT_DECLINED', 'GIFT_CANCELLED', 'GIFT_EXPIRED')),
  available_delta  INTEGER NOT NULL DEFAULT 0,
  reserved_delta   INTEGER NOT NULL DEFAULT 0,
  task_id          INTEGER REFERENCES Tasks(id) ON DELETE SET NULL,
  gift_id          INTEGER,
  label            TEXT NOT NULL,                 -- text snapshot, kept even if the task is deleted
  idempotency_key  TEXT UNIQUE,                   -- a repeated request with the same key is ignored
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Self-reported recreational screen time. 'wallet' = paid for with earned minutes, 'unplanned' = already happened.
CREATE TABLE IF NOT EXISTS ScreenTimeLogs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  minutes     INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 600),
  category    TEXT NOT NULL CHECK (category IN ('social', 'video', 'games', 'browsing', 'other')),
  source      TEXT NOT NULL CHECK (source IN ('wallet', 'unplanned')),
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- One row per pair of people, with user_a < user_b so a pair can never be stored twice.
CREATE TABLE IF NOT EXISTS Friendships (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id  INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  recipient_id  INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  user_a        INTEGER NOT NULL,
  user_b        INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  accepted_at   TEXT,
  CHECK (user_a < user_b),
  CHECK (requester_id != recipient_id),
  UNIQUE (user_a, user_b)
);

-- Events a user chose to share. No task titles or notes are stored here.
CREATE TABLE IF NOT EXISTS Activity (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('task_completed', 'focus_session', 'challenge_joined', 'challenge_completed')),
  amount      INTEGER,                 -- minutes, for focus sessions
  ref_id      INTEGER,                 -- task / session / challenge id; one event per thing
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_activity_once ON Activity(user_id, type, ref_id) WHERE ref_id IS NOT NULL;
-- A gift of earned minutes. The minutes sit in the sender's 'reserved' bucket while it is pending.
CREATE TABLE IF NOT EXISTS Gifts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id     INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  recipient_id  INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  amount        INTEGER NOT NULL CHECK (amount > 0),
  message       TEXT,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at    TEXT NOT NULL,
  resolved_at   TEXT,
  CHECK (sender_id != recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_gifts_sender ON Gifts(sender_id);
CREATE INDEX IF NOT EXISTS idx_gifts_recipient ON Gifts(recipient_id);
-- Optional shared goals. Progress is calculated from members' tasks and focus sessions, never stored.
CREATE TABLE IF NOT EXISTS Challenges (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id  INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  goal_type   TEXT NOT NULL CHECK (goal_type IN ('tasks_completed', 'focus_minutes', 'focus_sessions')),
  target      INTEGER NOT NULL CHECK (target BETWEEN 1 AND 10000),
  scope       TEXT NOT NULL CHECK (scope IN ('group', 'each')),  -- group: one shared total; each: everyone has their own target
  start_date  TEXT NOT NULL,                                     -- local dates, YYYY-MM-DD, inclusive
  end_date    TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS ChallengeMembers (
  challenge_id  INTEGER NOT NULL REFERENCES Challenges(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE,
  joined_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (challenge_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_members_user ON ChallengeMembers(user_id);
CREATE INDEX IF NOT EXISTS idx_friend_a ON Friendships(user_a);
CREATE INDEX IF NOT EXISTS idx_friend_b ON Friendships(user_b);
CREATE INDEX IF NOT EXISTS idx_usage_user ON ScreenTimeLogs(user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_user ON WalletTransactions(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_user ON Tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_task ON FocusSessions(task_id);
CREATE INDEX IF NOT EXISTS idx_logs_task ON ProcrastinationLogs(task_id);
