import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { REWARD_MAX, REWARD_MIN, SCREEN_LIMIT_DEFAULT } from './economy.js';
import { fileURLToPath } from 'node:url';

export const STATUSES = ['pending', 'in_progress', 'completed', 'delayed'];
export const REASONS = [
  'Lack of motivation',
  'Social media distraction',
  'Tiredness',
  'Fear of failure',
  'Task feels difficult',
  'Other',
];

const DEFAULT_PATH = fileURLToPath(new URL('../data/laterless.db', import.meta.url));

/** Adds a column to an existing table if it isn't there yet (also upgrades older databases). */
export function addColumn(db, table, column, definition) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

/** Runs fn inside one write transaction: everything commits, or nothing does. */
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function openDb(file = process.env.DB_PATH || DEFAULT_PATH) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  // Databases created before accounts existed have no login columns; add them.
  // Their old profile has no email/password, so it can't be signed into.
  if (!db.prepare('PRAGMA table_info(Users)').all().some((c) => c.name === 'email')) {
    db.exec(`ALTER TABLE Users ADD COLUMN email TEXT;
             ALTER TABLE Users ADD COLUMN password_hash TEXT;
             CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON Users(email);`);
  }
  addColumn(db, 'Users', 'username', 'TEXT');
  addColumn(db, 'Users', 'timezone', 'TEXT');
  addColumn(db, 'Users', 'daily_focus_goal', 'INTEGER NOT NULL DEFAULT 60');
  addColumn(db, 'Users', 'weekly_task_goal', 'INTEGER NOT NULL DEFAULT 10');
  addColumn(db, 'Users', 'daily_screen_limit', `INTEGER NOT NULL DEFAULT ${SCREEN_LIMIT_DEFAULT}`);
  addColumn(db, 'Users', 'share_activity', 'INTEGER NOT NULL DEFAULT 0');
  addColumn(db, 'Users', 'onboarded_at', 'TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON Users(username)');
  addColumn(db, 'Tasks', 'reward_minutes', `INTEGER NOT NULL DEFAULT 0 CHECK (reward_minutes BETWEEN ${REWARD_MIN} AND ${REWARD_MAX})`);
  addColumn(db, 'Tasks', 'rewarded_at', 'TEXT');
  return db;
}
