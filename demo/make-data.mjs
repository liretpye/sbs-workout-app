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
// ---- two members: Jordan (SBS) and his partner (2-day routine) ----
const J = 'u-jordan', P = 'u-partner';
const own = (rows, uid) => rows.map((r) => ({ ...r, user_id: uid }));
const profiles = [
  { user_id: J, name: 'Jordan', program: 'sbs' },
  { user_id: P, name: 'Partner', program: 'routine' },
];
const R = [
  [1, 'Back squat', 'weighted', 3, 4, 6, 'reps', 'RPE 7–8', 5],
  [1, 'Bench press', 'weighted', 3, 4, 6, 'reps', 'RPE 7–8', 2.5],
  [1, 'Barbell hip thrust', 'weighted', 3, 8, 10, 'reps', 'RPE 8–9', 5],
  [1, 'Barbell reverse lunges', 'weighted', 2, 8, 8, 'reps/leg', 'RPE 7–8', 5],
  [1, 'Negative pull-ups', 'negative', 2, 2, 2, 'reps', 'Timed progression', 0],
  [1, 'Turkish get-ups', 'controlled', 2, 2, 2, 'reps/side', 'Controlled', 0],
  [2, 'Conventional deadlift', 'weighted', 3, 3, 5, 'reps', 'RPE 7–8', 5],
  [2, 'Overhead press', 'weighted', 3, 4, 6, 'reps', 'RPE 7–8', 2.5],
  [2, 'DB or barbell row', 'weighted', 3, 8, 10, 'reps', 'RPE 8–9', 2.5],
  [2, 'Cossack squats', 'controlled', 2, 6, 6, 'reps/side', 'Controlled', 0],
  [2, 'Negative pull-ups', 'negative', 2, 2, 2, 'reps', 'Timed progression', 0],
  [2, 'Farmer carries', 'carry', 3, 30, 40, 'sec', 'Heavy, controlled', 5],
];
const pos = { 1: 0, 2: 0 };
const routine_exercises = R.map(([day, name, kind, sets, rep_min, rep_max, rep_unit, target, increment], i) => ({
  id: 500 + i, user_id: P, day, position: ++pos[day], name, kind, sets, rep_min, rep_max, rep_unit, target, increment,
}));
const exId = (day, name) => routine_exercises.find((e) => e.day === day && e.name === name).id;
const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return iso(d); };
// six sessions over two weeks, alternating days; Day 1 is next today
const sessions = [[14, 1, 0], [12, 2, 0], [9, 1, 1], [7, 2, 1], [4, 1, 2], [2, 2, 2]];
const routine_logs = [];
for (const [ago, day, k] of sessions) {
  const date = daysAgo(ago);
  const add = (name, data) => routine_logs.push({ id: 900 + routine_logs.length, user_id: P, date, day, exercise_id: exId(day, name), data, updated_at: date + 'T18:00:00Z' });
  if (day === 1) {
    add('Back squat', { weight: 95 + 5 * k, reps: k === 2 ? [6, 6, 6] : [6, 5, 5], rpe: 7.5 });
    add('Bench press', { weight: 65 + 2.5 * (k > 1 ? 1 : 0), reps: [6, 5, 4], rpe: 8 });
    add('Barbell hip thrust', { weight: 135 + 10 * k, reps: [10, 10, 9 + (k === 2 ? 1 : 0)], rpe: 8.5 });
    add('Barbell reverse lunges', { weight: 45, reps: [8, 8], rpe: 8.5 });
    add('Negative pull-ups', { secs: [4 + k, 4 + k, 3 + k, 3 + k], reps_per_set: 2 });
    add('Turkish get-ups', { weight: 15, reps: [2, 2] });
  } else {
    add('Conventional deadlift', { weight: 135 + 10 * k, reps: [5, 5, 4 + (k > 0 ? 1 : 0)], rpe: 7.5 });
    add('Overhead press', { weight: 45, reps: [6, 5, 5], rpe: 8 });
    add('DB or barbell row', { weight: 30 + 2.5 * k, reps: [10, 9, 9], rpe: 8.5 });
    add('Cossack squats', { weight: null, reps: [6, 6] });
    add('Negative pull-ups', { secs: [5 + k, 4 + k, 4 + k, 4 + k], reps_per_set: 2 });
    add('Farmer carries', { weight: 35, secs: k === 2 ? [40, 40, 40] : [40, 35, 30] });
  }
}
const offday_logs = [
  { id: 1, user_id: P, date: daysAgo(3), kind: 'activity', data: { name: 'Yoga', minutes: 45 } },
  { id: 2, user_id: J, date: daysAgo(1), kind: 'pushups', data: { sets: 6 } },
];
fs.writeFileSync(new URL('./data.json', import.meta.url), JSON.stringify({
  profiles,
  settings: own([settings], J), lifts: own(lifts, J), program_days: own(program_days, J), logs: own(logs, J),
  accessories: [], cycles: [], offday_logs, routine_exercises, routine_logs,
}));
console.log('lifts', lifts.length, 'logs', logs.length);
