import React, { useState } from 'react';
import { signInWithGitHub, signInWithEmail, verifyEmailCode, signOut } from '../lib/supabase.js';
import logo from '../assets/logo.png';

// denied: signed in, but this GitHub account isn't the owner.
export default function Login({ denied, user, onSignedOut }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [email, setEmail] = useState(() => {
    try { return localStorage.getItem('sbs-login-email') || ''; } catch { return ''; }
  });
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');

  function friendly(msg) {
    if (/rate limit|security purposes|too many/i.test(msg)) return 'Too many emails sent for now. Use the code from your last email, or wait a few minutes and try again.';
    if (/signups not allowed|not found|otp_disabled/i.test(msg)) return "That email doesn't have access.";
    if (/expired|invalid/i.test(msg)) return 'That code is wrong or has expired. Request a new one.';
    return msg;
  }

  async function sendCode(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      try { localStorage.setItem('sbs-login-email', email.trim()); } catch {}
      await signInWithEmail(email.trim());
      setSent(true);
    } catch (err) {
      setError(friendly(err.message));
    }
    setBusy(false);
  }

  async function submitCode(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await verifyEmailCode(email.trim(), code.trim());
      // the app picks up the new session and loads
    } catch (err) {
      setError(friendly(err.message));
      setBusy(false);
    }
  }

  async function go() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGitHub(); // navigates away to GitHub
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <div className="card connect-card">
        <img className="logo" src={logo} alt="SBS Linear Progression" style={{ alignSelf: 'center' }} />
        {denied ? (
          <>
            <p>
              Signed in as <strong>{user?.user_metadata?.user_name || user?.email || 'unknown'}</strong>,
              but this GitHub account doesn't have access to this workout log.
            </p>
            <button
              className="secondary"
              onClick={async () => {
                await signOut();
                onSignedOut();
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <p className="muted">Sign in to see your program and log workouts.</p>
            <button className="github-btn" onClick={go} disabled={busy}>
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
                />
              </svg>
              {busy ? 'Opening GitHub…' : 'Sign in with GitHub'}
            </button>
            <div className="login-or">or</div>
            {sent ? (
              <form className="login-email" onSubmit={submitCode}>
                <p className="muted small">Enter the code from the email sent to <strong>{email}</strong>.</p>
                <input type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="Code"
                  className="login-code" maxLength={10} value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
                <button disabled={busy || code.length < 6}>{busy ? 'Signing in…' : 'Sign in'}</button>
                <button type="button" className="link-btn" onClick={() => { setSent(false); setCode(''); setError(null); }}>
                  Use a different email or send a new code
                </button>
              </form>
            ) : (
              <form className="login-email" onSubmit={sendCode}>
                <input type="email" required placeholder="Email" value={email} autoComplete="email"
                  onChange={(e) => setEmail(e.target.value)} />
                <button className="secondary" disabled={busy || !email.trim()}>Email me a code</button>
                <button type="button" className="link-btn" disabled={!email.trim()}
                  onClick={() => { setSent(true); setError(null); }}>
                  I already have a code
                </button>
              </form>
            )}
          </>
        )}
        {error && <p className="error">Sign-in failed: {error}</p>}
      </div>
    </div>
  );
}
