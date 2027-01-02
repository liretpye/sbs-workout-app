import { computeLiftPlan, nextTM, lookupByIntensity, mround } from './engine.js';

// Build the engine's program params from a lifts-table row.
export function programFromLift(lift, settings) {
  return {
    weeks: settings.weeks,
    rounding: Number(settings.rounding),
    weeklyIntensity: numMap(lift.weekly_intensity),
    repTargets: lift.rep_targets,
    rirTargets: lift.rir_targets,
    adjustments: { sets: Number(lift.set_goal), ...numMap(lift.adj) },
  };
}

// logs: all log rows; returns {week: {...}} for one lift in one variant+cycle
// If a lift has more than one log in a week (it moved to another day mid-week),
// the most recently saved one counts.
export function logsForLift(logs, variant, liftId, cycle = 1) {
  const out = {};
  const at = {};
  for (const l of logs) {
    if (l.variant === variant && l.lift_id === liftId && (l.cycle ?? 1) === cycle) {
      const t = l.updated_at ? Date.parse(l.updated_at) : 0;
      if (at[l.week] !== undefined && t < at[l.week]) continue;
      at[l.week] = t;
      out[l.week] = {
        setsCompleted: nn(l.sets_completed),
        rirLastSet: nn(l.rir_last_set),
        singleAt8: nn(l.single_at8),
        incomplete: !!l.incomplete,
        video: l.video,
        notes: l.notes,
      };
    }
  }
  return out;
}

export function planForLift(lift, logs, variant, settings, cycle = settings.cycle ?? 1) {
  const program = programFromLift(lift, settings);
  const logsByWeek = logsForLift(logs, variant, lift.id, cycle);
  return computeLiftPlan(
    { ...lift, max: Number(lift.max), single_at8_pct: Number(lift.single_at8_pct) },
    logsByWeek,
    program
  );
}

// Preview next week's TM given this week's (possibly unsaved) inputs.
export function previewNextTM(weekEntry, lift, settings) {
  const program = programFromLift(lift, settings);
  const tm = nextTM(
    weekEntry.tm,
    { setsCompleted: weekEntry.log.setsCompleted, rirLastSet: weekEntry.log.rirLastSet },
    { setGoal: weekEntry.setGoal, rirTarget: weekEntry.rirTarget },
    program.adjustments
  );
  return tm;
}

export { lookupByIntensity, mround };

function numMap(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) out[k] = Number(v);
  return out;
}

function nn(v) {
  return v === null || v === undefined || v === '' ? null : Number(v);
}

// Derive the current program week from workout timestamps.
// Rule: take the most recently saved log's week; if that week's full session
// list is logged, or the last save was over 7 days ago, you're on the next week.
// settings.current_week acts as a floor (covers the initial spreadsheet import).
export function detectCurrentWeek({ logs, variant, programDays, settings, now = Date.now() }) {
  const cycle = settings.cycle ?? 1;
  const vlogs = logs.filter(
    (l) => l.variant === variant && (l.cycle ?? 1) === cycle &&
      ((l.sets_completed !== null && l.sets_completed !== undefined) || l.incomplete) && l.updated_at
  );
  const floor = settings.current_week || 1;
  if (!vlogs.length) return Math.min(floor, settings.weeks);
  const last = vlogs.reduce((a, b) => (new Date(a.updated_at) > new Date(b.updated_at) ? a : b));
  let wk = last.week;
  const ageDays = (now - new Date(last.updated_at).getTime()) / 86400000;
  const pds = programDays.filter((p) => p.variant === variant);
  // A week is complete when every day has as many logged lifts as it has slots.
  // Counting per day (not matching lift ids) keeps a finished week complete after
  // a lift is swapped out of the program.
  const slotsPerDay = new Map();
  for (const pd of pds) slotsPerDay.set(pd.day, (slotsPerDay.get(pd.day) || 0) + 1);
  const complete =
    pds.length > 0 &&
    [...slotsPerDay].every(
      ([day, n]) => new Set(vlogs.filter((l) => l.week === wk && l.day === day).map((l) => l.lift_id)).size >= n
    );
  if (ageDays > 7 || complete) wk += 1;
  return Math.min(Math.max(wk, floor), settings.weeks);
}

// Starting max from a test set: lifted `weight` for `reps` with `rir` reps left.
// Uses this lift's own tables: at intensity p the program prescribes
// repTargets(p) reps with rirTargets(p) in reserve, i.e. repTargets(p)+rirTargets(p)
// reps to failure. Find the p whose capacity matches the test set (interpolated)
// and return weight / p.
export function maxFromTestSet(lift, weight, reps, rir = 0) {
  const cap = Number(reps) + Number(rir || 0);
  const pts = Object.keys(lift.rep_targets)
    .map(Number)
    .sort((a, b) => a - b)
    .map((p) => ({ p, c: Number(lookupByIntensity(lift.rep_targets, p)) + Number(lookupByIntensity(lift.rir_targets, p) || 0) }));
  // capacity falls as intensity rises
  let p;
  if (cap >= pts[0].c) p = pts[0].p * (pts[0].c / cap) ** 0.25; // lighter than the table covers: gentle extrapolation
  else if (cap <= pts[pts.length - 1].c) p = pts[pts.length - 1].p;
  else {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (cap <= a.c && cap >= b.c) {
        p = a.c === b.c ? a.p : a.p + ((a.c - cap) / (a.c - b.c)) * (b.p - a.p);
        break;
      }
    }
  }
  return Number(weight) / p;
}

export function needsTestSet(lift) {
  return !(Number(lift.max) > 0);
}
