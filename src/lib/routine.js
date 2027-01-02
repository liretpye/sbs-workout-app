// Routine programs: fixed sets x rep range at a target RPE, with double progression.
//
// Exercise kinds:
//   weighted    weight + reps per set + RPE. Top of the range on every set at or
//               under the target RPE -> add `increment` next time; else same weight.
//   negative    seconds per lowering. Beat last time's average by a second; once
//               every lowering is 10s+, add a rep.
//   carry       weight + seconds per set. Top of the time range on every set -> add weight.
//   controlled  weight (optional) + reps per set. No automatic increase.

export const NEGATIVE_GOAL_SECONDS = 10;

// "RPE 7–8" -> 8, "RPE 8–9" -> 9; null when the target has no RPE.
export function rpeCeiling(target) {
  const m = /RPE\s*([\d.]+)(?:\s*[–-]\s*([\d.]+))?/i.exec(target || '');
  if (!m) return null;
  return Number(m[2] ?? m[1]);
}

const nums = (arr) => (arr || []).filter((v) => v !== null && v !== undefined && v !== '').map(Number);

// Most recent log for an exercise, matched by name so the same movement on two
// days (negative pull-ups) shares its history. Excludes `beforeDate` and later.
export function lastLog(exercises, logs, ex, beforeDate) {
  const ids = new Set(exercises.filter((e) => e.name === ex.name).map((e) => e.id));
  let best = null;
  for (const l of logs) {
    if (!ids.has(l.exercise_id) || l.date >= beforeDate) continue;
    if (!hasWork(ex, l.data)) continue;
    if (!best || l.date > best.date || (l.date === best.date && l.updated_at > best.updated_at)) best = l;
  }
  return best;
}

export function hasWork(ex, data) {
  if (!data) return false;
  if (ex.kind === 'negative' || ex.kind === 'carry') return nums(data.secs).length > 0;
  return nums(data.reps).length > 0;
}

// What to aim for today, from the last session. Returns
// { weight, reps, secs, text, up } where `up` marks an increase.
export function suggest(ex, last) {
  const d = last?.data;
  const unit = ex.rep_unit && ex.rep_unit !== 'reps' ? ex.rep_unit.replace('reps', '') : '';
  const range = ex.rep_min === ex.rep_max ? `${ex.rep_max}` : `${ex.rep_min}–${ex.rep_max}`;

  if (ex.kind === 'negative') {
    const secs = nums(d?.secs);
    const reps = Math.max(ex.rep_max, d?.reps_per_set ?? 0);
    if (!secs.length) return { reps, text: `${ex.sets}×${reps}, lower as slowly as you can` };
    const min = Math.min(...secs);
    const avg = secs.reduce((a, b) => a + b, 0) / secs.length;
    if (min >= NEGATIVE_GOAL_SECONDS) {
      return { reps: reps + 1, secs: NEGATIVE_GOAL_SECONDS, up: true, text: `All ${NEGATIVE_GOAL_SECONDS}s+ last time: try ${reps + 1} reps per set` };
    }
    const goal = Math.min(NEGATIVE_GOAL_SECONDS, Math.round(avg) + 1);
    return { reps, secs: goal, text: `Aim for ${goal}s each (last avg ${avg.toFixed(1)}s)` };
  }

  if (ex.kind === 'carry') {
    const secs = nums(d?.secs);
    const w = d?.weight ?? null;
    if (!secs.length || w == null) return { weight: null, text: `${ex.sets}×${range}s, pick a heavy weight you can hold` };
    if (secs.length >= ex.sets && Math.min(...secs) >= ex.rep_max) {
      return { weight: w + Number(ex.increment || 5), up: true, text: `Hit ${ex.rep_max}s on every set: go up to ${fmt(w + Number(ex.increment || 5))}` };
    }
    return { weight: w, text: `Same weight, aim for ${ex.rep_max}s on every set` };
  }

  const reps = nums(d?.reps);
  const w = d?.weight ?? null;
  if (ex.kind === 'controlled') {
    if (!reps.length) return { weight: w, text: `${ex.sets}×${range}${unit}, slow and controlled` };
    return { weight: w, text: w ? `Same weight as last time: ${fmt(w)}` : 'Same as last time' };
  }

  // weighted
  if (!reps.length || w == null) {
    const ceil = rpeCeiling(ex.target);
    return { weight: null, text: `Pick a weight you could do ${ex.rep_max} times${ceil ? ` at RPE ${ceil}` : ''}` };
  }
  const ceil = rpeCeiling(ex.target);
  const rpe = d?.rpe == null || d?.rpe === '' ? null : Number(d.rpe);
  const allTop = reps.length >= ex.sets && Math.min(...reps) >= ex.rep_max;
  const easyEnough = ceil == null || rpe == null || rpe <= ceil;
  if (allTop && easyEnough) {
    const next = w + Number(ex.increment || 5);
    return { weight: next, up: true, text: `Top of the range last time: go up to ${fmt(next)}` };
  }
  if (allTop && !easyEnough) return { weight: w, text: `Same weight, aim for RPE ${ceil} or easier` };
  return { weight: w, text: `Same weight, aim for ${ex.rep_max}${unit} on every set` };
}

// Which day is next: the other day from the most recent session, or today's day
// if something is already logged today.
export function nextDay(exercises, logs, today) {
  const days = [...new Set(exercises.map((e) => e.day))].sort((a, b) => a - b);
  if (!days.length) return 1;
  const exDay = Object.fromEntries(exercises.map((e) => [e.id, e.day]));
  const todays = logs.filter((l) => l.date === today);
  if (todays.length) return todays[todays.length - 1].day ?? exDay[todays[0].exercise_id];
  let last = null;
  for (const l of logs) if (l.date < today && (!last || l.date > last.date)) last = l;
  if (!last) return days[0];
  const d = last.day ?? exDay[last.exercise_id];
  return days[(days.indexOf(d) + 1) % days.length];
}

// Progress metric per session for one exercise name.
export function metric(ex, data) {
  if (!data) return null;
  if (ex.kind === 'negative') {
    const s = nums(data.secs);
    return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null;
  }
  if (ex.kind === 'carry') return data.weight ?? null;
  const reps = nums(data.reps);
  if (!reps.length) return null;
  // no weight (bodyweight): total reps
  if (data.weight == null) return reps.reduce((a, b) => a + b, 0);
  if (ex.kind === 'controlled') return data.weight;
  return data.weight * (1 + Math.max(...reps) / 30); // Epley estimate
}

// Unit and label for an exercise's progress metric, given its latest log data.
export function metricLabel(ex, data) {
  if (ex.kind === 'negative') return { unit: 's', label: 'avg lowering' };
  if (data && data.weight == null && ex.kind !== 'carry') return { unit: 'reps', label: 'total' };
  if (ex.kind === 'carry' || ex.kind === 'controlled') return { unit: 'lbs', label: 'weight' };
  return { unit: 'lbs', label: 'est. 1RM' };
}

function fmt(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}
