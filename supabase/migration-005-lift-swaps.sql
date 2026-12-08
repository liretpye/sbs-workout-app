-- Migration: swap three lifts (run once).
--   Sumo Deadlift -> Trap Bar Deadlift
--   Barbell rows  -> Chest-Supported Row (machine)
--   Pull-ups      -> Lat Pulldown
-- New lifts copy the old lift's role, rep scheme and progression, and start with max 0,
-- which makes the Workout tab ask for a test set to set the starting weight.
-- The old lifts are kept so their logged history stays in Progress.

insert into lifts (name, role, max, single_at8_pct, set_goal, adj, weekly_intensity, rep_targets, rir_targets, sort)
select 'Trap Bar Deadlift', role, 0, single_at8_pct, set_goal, adj, weekly_intensity, rep_targets, rir_targets, sort
from lifts where name = 'Sumo Deadlift' on conflict (name) do nothing;

insert into lifts (name, role, max, single_at8_pct, set_goal, adj, weekly_intensity, rep_targets, rir_targets, sort)
select 'Chest-Supported Row', role, 0, single_at8_pct, set_goal, adj, weekly_intensity, rep_targets, rir_targets, sort
from lifts where name = 'Barbell rows' on conflict (name) do nothing;

insert into lifts (name, role, max, single_at8_pct, set_goal, adj, weekly_intensity, rep_targets, rir_targets, sort)
select 'Lat Pulldown', role, 0, single_at8_pct, set_goal, adj, weekly_intensity, rep_targets, rir_targets, sort
from lifts where name = 'Pull-ups' on conflict (name) do nothing;

update program_days set lift_id = (select id from lifts where name = 'Trap Bar Deadlift')
where lift_id = (select id from lifts where name = 'Sumo Deadlift');
update program_days set lift_id = (select id from lifts where name = 'Chest-Supported Row')
where lift_id = (select id from lifts where name = 'Barbell rows');
update program_days set lift_id = (select id from lifts where name = 'Lat Pulldown')
where lift_id = (select id from lifts where name = 'Pull-ups');
