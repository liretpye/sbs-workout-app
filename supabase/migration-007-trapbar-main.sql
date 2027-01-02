-- Migration: Trap Bar Deadlift becomes the main deadlift on Day 3 (3-day program). Run once.
-- It takes the Deadlift's plan (role, weekly intensities, sets, progression); the rep
-- tables are the same for both, so its starting max carries over unchanged.
-- Day 1 drops its trap bar slot, leaving four lifts on each day.
update lifts t
set role = d.role, weekly_intensity = d.weekly_intensity, adj = d.adj, set_goal = d.set_goal,
    single_at8_pct = d.single_at8_pct, sort = d.sort
from lifts d
where t.name = 'Trap Bar Deadlift' and d.name = 'Deadlift';

delete from program_days
where variant = 3 and day = 1 and lift_id = (select id from lifts where name = 'Trap Bar Deadlift');

update program_days set lift_id = (select id from lifts where name = 'Trap Bar Deadlift')
where variant = 3 and day = 3 and lift_id = (select id from lifts where name = 'Deadlift');
