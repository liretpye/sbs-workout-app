import React, { useEffect, useMemo, useRef, useState } from 'react';
import { saveRoutineLog, saveProfile } from '../lib/store.js';
import { isoDate, addDays, prettyDate } from '../lib/offday.js';
import { suggest, lastLog, nextDay, hasWork, metric, metricLabel } from '../lib/routine.js';
import { LineChart, Sparkline, OffdaySummary, fmt } from './Progress.jsx';
import PasswordCard from './PasswordCard.jsx';

const RPES = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10];

function repText(ex) {
  const range = ex.rep_min === ex.rep_max ? `${ex.rep_max}` : `${ex.rep_min}–${ex.rep_max}`;
  const unit = ex.kind === 'carry' ? ' sec' : ex.rep_unit && ex.rep_unit !== 'reps' ? ex.rep_unit.replace('reps', '') : '';
  return `${ex.sets} × ${range}${unit}`;
}

function describe(ex, data) {
  if (!data) return '';
  const list = (a) => (a || []).filter((v) => v !== null && v !== undefined && v !== '').join(' · ');
  if (ex.kind === 'negative') return `${list(data.secs)} s`;
  if (ex.kind === 'carry') return `${data.weight ?? '?'} × ${list(data.secs)} s`;
  const w = data.weight != null && data.weight !== '' ? `${fmt(Number(data.weight))} × ` : '';
  return `${w}${list(data.reps)}${data.rpe != null && data.rpe !== '' ? ` @ ${data.rpe}` : ''}`;
}

/* ---------- workout ---------- */

export function RoutineWorkout({ data, setData }) {
  const { exercises, routineLogs } = data;
  const today = isoDate();
  const [date, setDate] = useState(today);
  const upNext = useMemo(() => nextDay(exercises, routineLogs, date), [exercises, routineLogs, date]);
  const [day, setDay] = useState(upNext);
  const days = useMemo(() => [...new Set(exercises.map((e) => e.day))].sort((a, b) => a - b), [exercises]);
  const exs = exercises.filter((e) => e.day === day).sort((a, b) => a.position - b.position);

  const done = exs.filter((ex) => {
    const row = routineLogs.find((l) => l.exercise_id === ex.id && l.date === date);
    return row && hasWork(ex, row.data);
  }).length;

  function put(row) {
    setData((d) => ({ ...d, routineLogs: [...d.routineLogs.filter((r) => r.id !== row.id), row] }));
  }

  function moveDate(n) {
    const next = addDays(date, n);
    setDate(next);
    setDay(nextDay(exercises, routineLogs, next));
  }

  return (
    <div className="page">
      <div className="workout-head">
        <div className="week-nav">
          <button aria-label="Previous day" onClick={() => moveDate(-1)}>‹</button>
          <div className="date-label">{prettyDate(date, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
          {date === today ? (
            <span className="now-pill current">today</span>
          ) : (
            <button className="now-pill jump" onClick={() => { setDate(today); setDay(nextDay(exercises, routineLogs, today)); }}>→ today</button>
          )}
          <button aria-label="Next day" onClick={() => moveDate(1)} disabled={date >= today}>›</button>
        </div>
        <div className="day-tabs">
          {days.map((d) => (
            <button key={d} className={d === day ? 'active' : ''} onClick={() => setDay(d)}>
              Day {d}{d === upNext && d !== day ? ' · next' : ''}
            </button>
          ))}
        </div>
      </div>

      <div className="card day-summary">
        <div className="ds-head">
          <span className="ds-title">Day {day} session</span>
          <span className={`ds-progress ${done === exs.length && exs.length ? 'all-done' : ''}`}>{done}/{exs.length} logged</span>
        </div>
        <div className="ds-bar"><div className="ds-bar-fill" style={{ width: exs.length ? `${(done / exs.length) * 100}%` : 0 }} /></div>
      </div>

      {exs.map((ex) => (
        <ExerciseCard key={`${ex.id}-${date}`} ex={ex} day={day} date={date}
          exercises={exercises} logs={routineLogs} put={put} />
      ))}
    </div>
  );
}

function ExerciseCard({ ex, day, date, exercises, logs, put }) {
  const row = logs.find((l) => l.exercise_id === ex.id && l.date === date);
  const last = useMemo(() => lastLog(exercises, logs, ex, date), [exercises, logs, ex, date]);
  const sug = useMemo(() => suggest(ex, last), [ex, last]);
  const logged = !!row && hasWork(ex, row.data);
  const [open, setOpen] = useState(!logged);
  const [v, setV] = useState(() => ({
    weight: row?.data?.weight ?? sug.weight ?? '',
    reps: row?.data?.reps ?? [],
    secs: row?.data?.secs ?? [],
    rpe: row?.data?.rpe ?? null,
    reps_per_set: row?.data?.reps_per_set ?? sug.reps ?? ex.rep_max,
  }));
  const [saveState, setSaveState] = useState('idle');
  const idRef = useRef(row?.id ?? null);
  const latest = useRef(v);
  latest.current = v;
  const timer = useRef(null);
  const chain = useRef(Promise.resolve());
  useEffect(() => () => clearTimeout(timer.current), []);

  function update(patch) {
    setV((s) => ({ ...s, ...patch }));
    setSaveState('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      chain.current = chain.current.then(save);
    }, 700);
  }

  async function save() {
    const s = latest.current;
    const clean = (a) => {
      const out = [...a];
      while (out.length && (out[out.length - 1] === null || out[out.length - 1] === undefined || out[out.length - 1] === '')) out.pop();
      return out.map((x) => (x === '' || x === null || x === undefined ? null : Number(x)));
    };
    const payload = { weight: s.weight === '' || s.weight == null ? null : Number(s.weight) };
    if (ex.kind === 'negative') Object.assign(payload, { secs: clean(s.secs), reps_per_set: s.reps_per_set });
    else if (ex.kind === 'carry') Object.assign(payload, { secs: clean(s.secs) });
    else Object.assign(payload, { reps: clean(s.reps), rpe: ex.kind === 'weighted' ? s.rpe : null });
    try {
      const saved = await saveRoutineLog({ id: idRef.current, date, day, exercise_id: ex.id, data: payload });
      idRef.current = saved.id;
      put(saved);
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  }

  const setArr = (key, i, val) => {
    const a = [...(v[key] || [])];
    a[i] = val;
    update({ [key]: a });
  };

  const showWeight = ex.kind !== 'negative';
  const perSet = ex.kind === 'negative' ? v.reps_per_set : 1;

  return (
    <div className={`card lift-card ${open ? 'open' : 'closed'}`}>
      <button className="lift-summary" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="ls-left">
          <span className="ls-name">{ex.name}</span>
          <span className="ls-rx">{repText(ex)} · {ex.target}</span>
        </div>
        <div className="ls-right">
          {logged && <span className="chip even">{describe(ex, row.data)}</span>}
          <span className="chev">{open ? '▾' : '▸'}</span>
        </div>
      </button>

      {open && (
        <div className="lift-body">
          <div className={`rt-suggest ${sug.up ? 'up' : ''}`}>{sug.up ? '↑ ' : ''}{sug.text}</div>
          {last && <div className="muted small rt-last">Last time ({prettyDate(last.date, { month: 'short', day: 'numeric' })}): {describe(ex, last.data)}</div>}

          {showWeight && (
            <div className="inputs">
              <label>Weight (lbs){ex.kind === 'carry' ? ' per hand' : ''}
                <input type="number" inputMode="decimal" step="any" value={v.weight ?? ''}
                  placeholder={ex.kind === 'controlled' ? 'optional' : ''}
                  onChange={(e) => update({ weight: e.target.value })} />
              </label>
            </div>
          )}

          <div className="field-label">
            {ex.kind === 'negative' ? 'Seconds per lowering' : ex.kind === 'carry' ? 'Seconds per set' : `Reps per set${ex.rep_unit && ex.rep_unit !== 'reps' ? ` (${ex.rep_unit.replace('reps/', 'per ')})` : ''}`}
          </div>
          <div className="rt-sets">
            {Array.from({ length: ex.sets }, (_, s) => (
              <div key={s} className="rt-set">
                <span className="rt-set-label">Set {s + 1}</span>
                <div className="rt-set-inputs">
                  {Array.from({ length: perSet }, (_, r) => {
                    const i = s * perSet + r;
                    const key = ex.kind === 'negative' || ex.kind === 'carry' ? 'secs' : 'reps';
                    const ph = ex.kind === 'negative' ? String(sug.secs ?? '') : ex.kind === 'carry' ? String(ex.rep_max) : String(ex.rep_max);
                    return (
                      <input key={r} type="number" inputMode="numeric" min="0" className="ad-input"
                        aria-label={`Set ${s + 1}${perSet > 1 ? ` rep ${r + 1}` : ''}`}
                        placeholder={ph} value={v[key]?.[i] ?? ''}
                        onChange={(e) => setArr(key, i, e.target.value)} />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {ex.kind === 'weighted' && (
            <>
              <div className="field-label">RPE on the last set</div>
              <div className="chip-row rt-rpe">
                {RPES.map((n) => (
                  <button key={n} className={`chip pick ${Number(v.rpe) === n ? 'on' : ''}`}
                    onClick={() => update({ rpe: Number(v.rpe) === n ? null : n })}>{n}</button>
                ))}
              </div>
            </>
          )}

          <div className="card-foot">
            <span />
            <span className={`save-state ${saveState}`}>
              {saveState === 'saving' ? 'saving…' : saveState === 'saved' ? 'saved ✓' : saveState === 'error' ? "couldn't save" : ''}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- progress ---------- */

export function RoutineProgress({ data, person }) {
  const { exercises, routineLogs, offday = [] } = data;
  const names = useMemo(() => {
    const seen = new Map();
    for (const e of [...exercises].sort((a, b) => a.day - b.day || a.position - b.position)) if (!seen.has(e.name)) seen.set(e.name, e);
    return [...seen.values()];
  }, [exercises]);
  const [sel, setSel] = useState(names[0]?.name);

  const series = useMemo(() => {
    const out = {};
    for (const ex of names) {
      const ids = new Set(exercises.filter((e) => e.name === ex.name).map((e) => e.id));
      const pts = routineLogs
        .filter((l) => ids.has(l.exercise_id) && metric(ex, l.data) != null)
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map((l, i) => ({ week: i + 1, value: metric(ex, l.data), date: l.date, data: l.data }));
      out[ex.name] = pts;
    }
    return out;
  }, [names, exercises, routineLogs]);

  const sessions = new Set(routineLogs.filter((l) => {
    const ex = exercises.find((e) => e.id === l.exercise_id);
    return ex && hasWork(ex, l.data);
  }).map((l) => l.date)).size;
  const selEx = names.find((e) => e.name === sel);
  const selPts = series[sel] || [];

  return (
    <div className="page">
      <h2 className="progress-title">Progress{person ? ` · ${person.name}` : ''} · {sessions} session{sessions === 1 ? '' : 's'}</h2>

      <div className="tile-grid">
        {names.map((ex) => {
          const pts = series[ex.name];
          if (!pts.length) return (
            <div key={ex.name} className="card stat-tile">
              <div className="st-label">{ex.name}</div>
              <div className="st-value muted">—</div>
              <div className="st-best">nothing logged yet</div>
            </div>
          );
          const first = pts[0].value, cur = pts[pts.length - 1].value, d = cur - first;
          const { unit, label } = metricLabel(ex, pts[pts.length - 1].data);
          return (
            <button key={ex.name} className={`card stat-tile rt-tile ${sel === ex.name ? 'sel' : ''}`} onClick={() => setSel(ex.name)}>
              <div className="st-label">{ex.name}</div>
              <div className="st-value">{fmt(cur)}<span className="st-unit">{unit} {label}</span></div>
              <div className={`st-delta ${d > 0 ? 'up' : d < 0 ? 'down' : 'even'}`}>{d >= 0 ? '+' : ''}{fmt(d)} since first</div>
              <Sparkline values={pts.map((p) => p.value)} />
            </button>
          );
        })}
      </div>

      {selEx && (
        <div className="card chart-card">
          <h3>{selEx.name}</h3>
          <p className="muted chart-sub">{(() => { const m = metricLabel(selEx, selPts[selPts.length - 1]?.data); return `${m.label} (${m.unit})`; })()} by session</p>
          <LineChart points={selPts.map((p) => ({ ...p, marker: true }))} domainWeeks={Math.max(2, selPts.length)}
            xLabel={(w) => `${w}`} tipTitle={(h) => prettyDate(h.date, { month: 'short', day: 'numeric' })}
            tip={(h) => describe(selEx, h.data)} />
        </div>
      )}

      <OffdaySummary rows={offday} custom />
    </div>
  );
}

/* ---------- setup ---------- */

export function RoutineSetup({ data, setData, user, onSignOut }) {
  const { profile, exercises } = data;
  const [name, setName] = useState(profile?.name ?? '');
  const [state, setState] = useState('idle');
  const days = [...new Set(exercises.map((e) => e.day))].sort((a, b) => a - b);

  async function saveName() {
    setState('saving');
    try {
      const p = await saveProfile({ name: name.trim() || profile.name });
      setData((d) => ({ ...d, profile: p, people: d.people.map((x) => (x.user_id === p.user_id ? p : x)) }));
      setState('saved');
    } catch {
      setState('error');
    }
  }

  return (
    <div className="page">
      <div className="card">
        <h3>Account</h3>
        <p className="muted">Signed in as <strong>{user?.email || profile?.name}</strong>.</p>
        <div className="inputs">
          <label>Name
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <div className="card-foot">
          <button className="secondary" onClick={onSignOut}>Sign out</button>
          <span>
            <span className={`save-state ${state}`}>{state === 'saved' ? 'saved ✓' : state === 'error' ? "couldn't save" : ''}</span>{' '}
            <button onClick={saveName} disabled={state === 'saving'}>Save</button>
          </span>
        </div>
      </div>

      <PasswordCard email={user?.email} />

      <div className="card">
        <h3>Program</h3>
        {days.map((d) => (
          <div key={d} className="rt-prog-day">
            <div className="field-label">Day {d}</div>
            <table className="od-table rt-prog">
              <tbody>
                {exercises.filter((e) => e.day === d).sort((a, b) => a.position - b.position).map((e) => (
                  <tr key={e.id}><td>{e.name}</td><td>{repText(e)}</td><td>{e.target}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
