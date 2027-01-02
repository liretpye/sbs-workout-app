import React, { useState } from 'react';
import { setPassword } from '../lib/supabase.js';

// Lets a member set a password, so they can sign in with email + password
// (no email link) in any browser or home-screen app.
export default function PasswordCard({ email }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [state, setState] = useState('idle');
  const [err, setErr] = useState(null);
  const ok = pw.length >= 8 && pw === pw2;

  async function save(e) {
    e.preventDefault();
    setState('saving');
    setErr(null);
    try {
      await setPassword(pw);
      setPw('');
      setPw2('');
      setState('saved');
    } catch (ex) {
      setErr(ex.message);
      setState('error');
    }
  }

  return (
    <form className="card" onSubmit={save}>
      <h3>Password</h3>
      <p className="muted small">Sign in anywhere with {email ? <strong>{email}</strong> : 'your email'} and this password.</p>
      <input type="email" autoComplete="username" value={email || ''} readOnly hidden />
      <div className="inputs">
        <label>New password
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </label>
        <label>Again
          <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </label>
      </div>
      <div className="card-foot">
        <span className="muted small">
          {state === 'saved' ? 'Password set ✓' : pw && pw.length < 8 ? 'At least 8 characters' : pw2 && pw !== pw2 ? "Passwords don't match" : ''}
          {err && <span className="error"> {err}</span>}
        </span>
        <button disabled={!ok || state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Set password'}</button>
      </div>
    </form>
  );
}
