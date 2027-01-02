-- Migration: mark a lift incomplete for a week (run once).
-- Incomplete = didn't finish for reasons other than strength (time, equipment,
-- skipped). The week counts as done, and next week's training max stays the same.
alter table logs add column if not exists incomplete boolean not null default false;
