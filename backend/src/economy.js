// Tunable rules for the earned-minutes economy. Keep in sync with frontend/src/lib/constants.js.
export const REWARD_MIN = 0;
export const REWARD_MAX = 30;
export const DAILY_EARN_CAP = 120; // minutes a user can earn per local day
export const SCREEN_LIMIT_DEFAULT = 60;
export const SCREEN_LIMIT_MIN = 15;
export const SCREEN_LIMIT_MAX = 600;
export const GIFT_MIN = 5;
export const GIFT_MAX = 60;
export const DAILY_GIFT_LIMIT = 60; // minutes a user can send per local day
export const GIFT_EXPIRY_HOURS = 48;

/** Blueprint reward scale: small / medium / large task. */
export function suggestReward(estimatedMinutes) {
  if (estimatedMinutes <= 20) return 5;
  if (estimatedMinutes <= 45) return 10;
  if (estimatedMinutes <= 90) return 20;
  return 30;
}

export const isTimeZone = (tz) => {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** The user's local calendar day (YYYY-MM-DD) for a moment in time; falls back to UTC. */
export function localDay(timezone, date = new Date()) {
  const tz = isTimeZone(timezone) ? timezone : 'UTC';
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
