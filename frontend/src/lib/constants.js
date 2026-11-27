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
