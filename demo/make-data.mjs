// Builds sample data for the offline prototype: Jordan's 3-day program, cycle 1,
// weeks 1-11 logged, week 12 Days 1-2 logged, Day 3 open. One lift in week 11
// is marked incomplete so the history shows what that looks like.
import fs from 'fs';
import { planForLift } from '../src/lib/program.js';
const d = JSON.parse(fs.readFileSync(new URL('../tests/extracted.json', import.meta.url)));
const spec = [
  // name, scheme source, max, sort
  ['Squat', 'Squat', 205], ['Bench Press', 'Bench Press', 140], ['Seated OHP', 'Seated OHP', 100],
  ['Front Squat', 'Front Squat', 125], ['Paused Squat', 'Paused Squat', 95], ['Close Grip Bench', 'Close Grip Bench', 105],
  ['Long Pause Bench', 'Long Pause Bench', 95], ['Incline Press', 'Incline Press', 105], ['DB rows', 'DB rows', 36],
  ['Trap Bar Deadlift', 'Deadlift', 235], ['Lat Pulldown', 'Pull-ups', 130], ['Chest-Supported Row', 'Barbell rows', 110],
];
const lifts = spec.map(([name, src, max], i) => {
  const meta = d.lifts.find((l) => l.name === src);
  const { sets, ...adj } = d.adjustments[src];
  return {
    id: i + 1, name, role: meta.role, max, single_at8_pct: meta.single_at8_pct, set_goal: sets, adj,
    weekly_intensity: d.weekly_intensity[src], rep_targets: d.rep_targets[src], rir_targets: d.rir_targets[src],
    sort: i + 1, start_weight: name === 'Incline Press' ? 0 : null,
  };
});
const id = (n) => lifts.find((l) => l.name === n).id;
const days = {
  1: ['Squat', 'Seated OHP', 'Long Pause Bench', 'Lat Pulldown'],
  2: ['Bench Press', 'Front Squat', 'Incline Press', 'Chest-Supported Row'],
  3: ['Trap Bar Deadlift', 'Close Grip Bench', 'Paused Squat', 'DB rows'],
};
const program_days = [];
for (const [day, names] of Object.entries(days))
  names.forEach((n, i) => program_days.push({ id: program_days.length + 1, variant: 3, day: Number(day), position: i + 1, lift_id: id(n) }));
const settings = { id: 1, rounding: 2.5, units: 'lbs', weeks: 21, days_per_week: 3, current_week: 1, cycle: 1, offday_start: null, pushup_goal: 100 };

const logs = [];
const start = Date.parse('2026-10-12T17:00:00Z');
function addLog(week, day, liftName, fields) {
  const t = new Date(start + ((week - 1) * 7 + (day - 1) * 2) * 86400000).toISOString();
  logs.push({ id: logs.length + 1, cycle: 1, variant: 3, week, day, lift_id: id(liftName), sets_completed: null,
    rir_last_set: null, single_at8: null, notes: null, video: null, incomplete: false, updated_at: t, ...fields });
}
for (let week = 1; week <= 12; week++) {
  for (const [day, names] of Object.entries(days)) {
    if (week === 12 && Number(day) === 3) continue;
    for (const n of names) {
      const lift = lifts.find((l) => l.name === n);
      const e = planForLift(lift, logs, 3, settings)[week - 1];
      if (week === 11 && n === 'Lat Pulldown') { addLog(week, Number(day), n, { incomplete: true, sets_completed: 1 }); continue; }
      // mostly on target, sometimes one rep extra in the tank
      const extra = (week + n.length) % 3 === 0 ? 1 : 0;
      addLog(week, Number(day), n, { sets_completed: e.setGoal, rir_last_set: e.rirTarget + extra });
    }
  }
}
fs.writeFileSync(new URL('./data.json', import.meta.url), JSON.stringify({ settings: [settings], lifts, program_days, logs, accessories: [], cycles: [], offday_logs: [] }));
console.log('lifts', lifts.length, 'logs', logs.length);
