// Must match the CHECK constraints in backend/src/schema.sql.
export const REASONS = [
  'Lack of motivation',
  'Social media distraction',
  'Tiredness',
  'Fear of failure',
  'Task feels difficult',
  'Other',
];

export const STATUSES = {
  pending: { label: 'Pending', badge: 'bg-surface-2 text-soft' },
  in_progress: { label: 'In progress', badge: 'bg-info/15 text-info' },
  completed: { label: 'Completed', badge: 'bg-accent/15 text-accent' },
  delayed: { label: 'Delayed', badge: 'bg-warn/15 text-warn' },
};

// Must match backend/src/economy.js.
export const REWARD_MAX = 30;
export const DAILY_EARN_CAP = 120;

/** Blueprint reward scale: small / medium / large task. */
export const suggestReward = (estimatedMinutes) =>
  estimatedMinutes <= 20 ? 5 : estimatedMinutes <= 45 ? 10 : estimatedMinutes <= 90 ? 20 : 30;

export const TX_TYPES = {
  TASK_REWARD: 'Task reward',
  SCREEN_TIME_SPENT: 'Scrolling time used',
  GIFT_RESERVED: 'Gift reserved',
  GIFT_ACCEPTED: 'Gift accepted',
  GIFT_RECEIVED: 'Gift received',
  GIFT_DECLINED: 'Gift declined',
  GIFT_CANCELLED: 'Gift cancelled',
  GIFT_EXPIRED: 'Gift expired',
};

// Must match backend/src/economy.js.
export const GIFT_MIN = 5;
export const GIFT_MAX = 60;
export const GIFT_EXPIRY_HOURS = 48;
