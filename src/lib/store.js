import { getClient } from './supabase.js';

// Signed-in person. Every table carries user_id (default auth.uid()); members can
// read each other's rows (to see progress) but write only their own, so reads
// filter by user explicitly.
let currentUid = null;
export function setCurrentUser(uid) { currentUid = uid; }
export function getCurrentUser() { return currentUid; }

export async function loadProfiles() {
  const sb = getClient();
  const { data, error } = await sb.from('profiles').select('*').order('name');
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
}

export async function saveProfile(patch) {
  const sb = getClient();
  const { data, error } = await sb.from('profiles').update(patch).eq('user_id', currentUid).select().single();
  if (error) throw new Error(error.message);
  return data;
}

// Loads everything the SBS side of the app needs for one person.
export async function loadAll(uid = currentUid) {
  const sb = getClient();
  const [settings, lifts, programDays, logs, accessories, cycles] = await Promise.all([
    sb.from('settings').select('*').eq('user_id', uid).single(),
    sb.from('lifts').select('*').eq('user_id', uid).order('sort'),
    sb.from('program_days').select('*').eq('user_id', uid).order('variant').order('day').order('position'),
    sb.from('logs').select('*').eq('user_id', uid),
    sb.from('accessories').select('*').eq('user_id', uid),
    sb.from('cycles').select('*').eq('user_id', uid).order('cycle'),
  ]);
  for (const r of [settings, lifts, programDays, logs, accessories, cycles]) {
    if (r.error) throw Object.assign(new Error(r.error.message), { code: r.error.code });
  }
  const offday = await loadOffday(uid);
  return {
    offday: offday.rows,
    offdayMissing: offday.missing,
    settings: settings.data,
    lifts: lifts.data,
    programDays: programDays.data,
    logs: logs.data,
    accessories: accessories.data,
    cycles: cycles.data,
  };
}

export async function saveSettings(patch) {
  const sb = getClient();
  const { data, error } = await sb.from('settings').update(patch).eq('user_id', currentUid).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function saveLift(id, patch) {
  const sb = getClient();
  const { data, error } = await sb.from('lifts').update(patch).eq('id', id).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function upsertLog(row) {
  const sb = getClient();
  const { data, error } = await sb
    .from('logs')
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'cycle,variant,week,day,lift_id' })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function upsertAccessory(row) {
  const sb = getClient();
  const { data, error } = await sb
    .from('accessories')
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'cycle,variant,week,day,slot' })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteAccessory(id) {
  const sb = getClient();
  const { error } = await sb.from('accessories').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// Restart the program: archive the finishing cycle, start the next one at week 1
// with new starting maxes. History is kept, keyed by cycle number.
export async function resetProgram({ endingCycle, snapshotMaxes, newMaxes }) {
  const sb = getClient();
  const ins = await sb.from('cycles').upsert(
    { cycle: endingCycle, maxes: snapshotMaxes, ended_at: new Date().toISOString() },
    { onConflict: 'cycle' }
  );
  if (ins.error) throw new Error(ins.error.message);
  for (const { id, max } of newMaxes) {
    const { error } = await sb.from('lifts').update({ max }).eq('id', id);
    if (error) throw new Error(error.message);
  }
  const { data, error } = await sb.from('settings')
    .update({ current_week: 1, cycle: endingCycle + 1 }).eq('user_id', currentUid).select().single();
  if (error) throw new Error(error.message);
  return data;
}

// Permanently delete all past-cycle history (keeps the active cycle untouched).
export async function wipePastCycles(currentCycle) {
  const sb = getClient();
  let r = await sb.from('logs').delete().eq('user_id', currentUid).lt('cycle', currentCycle);
  if (r.error) throw new Error(r.error.message);
  r = await sb.from('accessories').delete().eq('user_id', currentUid).lt('cycle', currentCycle);
  if (r.error) throw new Error(r.error.message);
  r = await sb.from('cycles').delete().eq('user_id', currentUid).lt('cycle', currentCycle);
  if (r.error) throw new Error(r.error.message);
}

// ---------- off-day workouts ----------

// Off-day logs live in their own table; tolerate it not existing yet
// (migration-004 not run) so the rest of the app keeps working.
export async function loadOffday(uid = currentUid) {
  const sb = getClient();
  const { data, error } = await sb.from('offday_logs').select('*').eq('user_id', uid).order('date');
  if (error) return { rows: [], missing: true };
  return { rows: data, missing: false };
}

export async function saveOffday(row) {
  const sb = getClient();
  const payload = { date: row.date, kind: row.kind, data: row.data, updated_at: new Date().toISOString() };
  const q = row.id
    ? sb.from('offday_logs').update(payload).eq('id', row.id)
    : sb.from('offday_logs').insert(payload);
  const { data, error } = await q.select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteOffday(id) {
  const sb = getClient();
  const { error } = await sb.from('offday_logs').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ---------- routine programs (sets x rep range @ RPE) ----------

export async function loadRoutine(uid = currentUid) {
  const sb = getClient();
  const [ex, logs] = await Promise.all([
    sb.from('routine_exercises').select('*').eq('user_id', uid).order('day').order('position'),
    sb.from('routine_logs').select('*').eq('user_id', uid).order('date'),
  ]);
  for (const r of [ex, logs]) if (r.error) throw Object.assign(new Error(r.error.message), { code: r.error.code });
  const offday = await loadOffday(uid);
  return { exercises: ex.data, routineLogs: logs.data, offday: offday.rows, offdayMissing: offday.missing };
}

export async function saveRoutineLog(row) {
  const sb = getClient();
  const payload = { date: row.date, day: row.day, exercise_id: row.exercise_id, data: row.data, updated_at: new Date().toISOString() };
  const q = row.id
    ? sb.from('routine_logs').update(payload).eq('id', row.id)
    : sb.from('routine_logs').insert(payload);
  const { data, error } = await q.select().single();
  if (error) throw new Error(error.message);
  return data;
}
