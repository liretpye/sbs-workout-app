import React, { useEffect, useState, useCallback } from 'react';
import logo from './assets/logo.png';
import Connect from './pages/Connect.jsx';
import Workout from './pages/Workout.jsx';
import Progress from './pages/Progress.jsx';
import Offday from './pages/Offday.jsx';
import Setup from './pages/Setup.jsx';
import Login from './pages/Login.jsx';
import { RoutineWorkout, RoutineProgress, RoutineSetup } from './pages/Routine.jsx';
import { getStoredConfig, getSession, onAuthChange, signOut } from './lib/supabase.js';
import { loadAll, loadRoutine, loadProfiles, setCurrentUser } from './lib/store.js';

function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="clock">
      <span className="clock-date">
        {now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
      </span>
      <span className="clock-time">
        {now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
      </span>
    </div>
  );
}

export default function App() {
  // phases: connect -> auth (checking session) -> login | loading -> ready | denied | error
  const [phase, setPhase] = useState(getStoredConfig() ? 'auth' : 'connect');
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('workout');

  // Who is signed in decides which program to load: 'sbs' (linear progression)
  // or 'routine' (fixed sets x rep range at RPE).
  async function loadForUser() {
    const s = await getSession();
    const people = await loadProfiles();
    const me = people.find((p) => p.user_id === s?.user?.id);
    if (!me) throw Object.assign(new Error('not a member'), { code: 'PGRST116' });
    setCurrentUser(me.user_id);
    const d = me.program === 'routine' ? await loadRoutine(me.user_id) : await loadAll(me.user_id);
    return { ...d, profile: me, people };
  }

  const refresh = useCallback(async () => {
    try {
      setError(null);
      let d;
      // A freshly renewed sign-in token can be rejected for a few seconds when this
      // device's clock runs slightly ahead of the server ("JWT issued at future").
      for (let attempt = 0; ; attempt++) {
        try {
          d = await loadForUser();
          break;
        } catch (e) {
          if (attempt < 5 && /issued at future/i.test(e.message)) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          throw e;
        }
      }
      setData(d);
      setPhase('ready');
    } catch (e) {
      // Signed in but the database policies return no rows: not the owner.
      if (e.code === 'PGRST116') setPhase('denied');
      else {
        setError(e.message);
        setPhase('error');
      }
    }
  }, []);

  // Resolve the session (including the redirect back from GitHub), then keep in sync.
  useEffect(() => {
    if (phase === 'connect') return;
    let cancelled = false;
    getSession().then((s) => {
      if (cancelled) return;
      setUser(s?.user ?? null);
      setPhase((p) => (p === 'auth' ? (s ? 'loading' : 'login') : p));
    });
    const off = onAuthChange((s) => {
      setUser(s?.user ?? null);
      setPhase((p) => (s ? (p === 'login' ? 'loading' : p) : p === 'connect' ? p : 'login'));
    });
    return () => {
      cancelled = true;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase === 'connect']);

  useEffect(() => {
    if (phase === 'loading') refresh();
  }, [phase, refresh]);

  if (phase === 'connect') {
    return <Connect onConnected={() => setPhase('auth')} />;
  }
  if (phase === 'auth') {
    return <div className="center-screen">Checking sign-in…</div>;
  }
  if (phase === 'login' || phase === 'denied') {
    return <Login denied={phase === 'denied'} user={user} onSignedOut={() => setPhase('login')} />;
  }
  if (phase === 'loading') {
    return <div className="center-screen">Loading your program…</div>;
  }
  if (phase === 'error') {
    return (
      <div className="center-screen">
        <div className="card error-card">
          <h2>Couldn't load data</h2>
          <p>{error}</p>
          {/does not exist|schema cache/i.test(error || '') && (
            <p className="muted">
              Make sure you ran <code>schema.sql</code> and <code>seed.sql</code> in your Supabase
              project's SQL editor.
            </p>
          )}
          <div className="row">
            <button onClick={() => setPhase('loading')}>Retry</button>
            <button className="secondary" onClick={() => setPhase('connect')}>
              Change connection
            </button>
          </div>
        </div>
      </div>
    );
  }

  const routine = data?.profile?.program === 'routine';

  return (
    <div className="app">
      <header className="topbar">
        <img className="logo" src={logo} alt="SBS Linear Progression" />
        <Clock />
      </header>
      <nav className="main-nav">
        <button className={tab === 'workout' ? 'active' : ''} onClick={() => setTab('workout')}>
          <span className="nav-icon">🏋️</span>
          Workout
        </button>
        <button className={tab === 'offday' ? 'active' : ''} onClick={() => setTab('offday')}>
          <span className="nav-icon">🏠</span>
          Off-day
        </button>
        <button className={tab === 'progress' ? 'active' : ''} onClick={() => setTab('progress')}>
          <span className="nav-icon">📈</span>
          Progress
        </button>
        <button className={tab === 'setup' ? 'active' : ''} onClick={() => setTab('setup')}>
          <span className="nav-icon">⚙️</span>
          Setup
        </button>
      </nav>
      {tab === 'workout' ? (
        routine ? <RoutineWorkout data={data} setData={setData} /> : <Workout data={data} setData={setData} />
      ) : tab === 'offday' ? (
        <Offday data={data} setData={setData} custom={routine} />
      ) : tab === 'progress' ? (
        <ProgressTab data={data} />
      ) : routine ? (
        <RoutineSetup data={data} setData={setData} user={user}
          onSignOut={async () => { await signOut(); setData(null); setPhase('login'); }} />
      ) : (
        <Setup data={data} setData={setData} user={user} onReconnect={() => setPhase('connect')} onReload={refresh}
          onSignOut={async () => { await signOut(); setData(null); setPhase('login'); }} />
      )}
    </div>
  );
}

// Progress for yourself or another member (read-only). Each person's data is
// loaded with their own program type.
function ProgressTab({ data }) {
  const me = data.profile;
  const people = [me, ...(data.people || []).filter((p) => p.user_id !== me.user_id)];
  const [who, setWho] = useState(me.user_id);
  const [others, setOthers] = useState({});
  const [err, setErr] = useState(null);
  const person = people.find((p) => p.user_id === who) || me;

  useEffect(() => {
    if (who === me.user_id || others[who]) return;
    let live = true;
    (person.program === 'routine' ? loadRoutine(who) : loadAll(who))
      .then((d) => live && setOthers((o) => ({ ...o, [who]: d })))
      .catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [who]); // eslint-disable-line react-hooks/exhaustive-deps

  const d = who === me.user_id ? data : others[who];
  const self = who === me.user_id;

  return (
    <>
      {people.length > 1 && (
        <div className="page person-switch-wrap">
          <div className="seg-control person-switch">
            {people.map((p) => (
              <button key={p.user_id} className={p.user_id === who ? 'active' : ''} onClick={() => { setErr(null); setWho(p.user_id); }}>
                {p.user_id === me.user_id ? 'You' : p.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {err ? (
        <div className="page"><div className="card"><p className="error">Couldn't load {person.name}'s progress: {err}</p></div></div>
      ) : !d ? (
        <div className="page"><p className="muted">Loading {person.name}'s progress…</p></div>
      ) : person.program === 'routine' ? (
        <RoutineProgress data={d} person={self ? null : person} />
      ) : (
        <Progress data={d} person={self ? null : person} />
      )}
    </>
  );
}
