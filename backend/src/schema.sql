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

CREATE INDEX IF NOT EXISTS idx_usage_user ON ScreenTimeLogs(user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_user ON WalletTransactions(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_user ON Tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_task ON FocusSessions(task_id);
CREATE INDEX IF NOT EXISTS idx_logs_task ON ProcrastinationLogs(task_id);
