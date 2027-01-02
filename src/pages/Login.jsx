import React, { useState } from 'react';
import { signInWithGitHub, signInWithEmail, signInWithPassword, signOut } from '../lib/supabase.js';
import logo from '../assets/logo.png';

// denied: signed in, but this GitHub account isn't the owner.
export default function Login({ denied, user, onSignedOut }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [email, setEmail] = useState(() => {
    try { return localStorage.getItem('sbs-login-email') || ''; } catch { return ''; }
  });
  const [password, setPasswordInput] = useState('');
  const [linkSent, setLinkSent] = useState(false);

  function friendly(msg) {
    if (/rate limit|security purposes|too many/i.test(msg)) return 'Too many emails sent for now. Wait a bit and try again.';
    if (/invalid login credentials/i.test(msg)) return 'Wrong email or password.';
    if (/signups not allowed|not found|otp_disabled/i.test(msg)) return "That email doesn't have access.";
    return msg;
  }

  async function passwordSignIn(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      try { localStorage.setItem('sbs-login-email', email.trim()); } catch {}
      await signInWithPassword(email.trim(), password);
      // the app picks up the new session and loads
    } catch (err) {
      setError(friendly(err.message));
      setBusy(false);
    }
  }

  async function sendLink() {
    setBusy(true);
    setError(null);
    try {
      await signInWithEmail(email.trim());
      setLinkSent(true);
    } catch (err) {
      setError(friendly(err.message));
    }
    setBusy(false);
  }

  const [ghBusy, setGhBusy] = useState(false);
  async function go() {
    setGhBusy(true);
    setBusy(true);
    setError(null);
    try {
      await signInWithGitHub(); // navigates away to GitHub
    } catch (e) {
      setError(e.message);
      setBusy(false);
      setGhBusy(false);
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
              {ghBusy ? 'Opening GitHub…' : 'Sign in with GitHub'}
            </button>
            <div className="login-or">or</div>
            <form className="login-email" onSubmit={passwordSignIn}>
              <input type="email" required placeholder="Email" value={email} autoComplete="username"
                onChange={(e) => setEmail(e.target.value)} />
              <input type="password" required placeholder="Password" value={password} autoComplete="current-password"
                onChange={(e) => setPasswordInput(e.target.value)} />
              <button className="secondary" disabled={busy || !email.trim() || !password}>Sign in</button>
            </form>
            {linkSent ? (
              <p className="muted small">Sign-in link sent to <strong>{email}</strong>. Open it, then set a password in Setup.</p>
            ) : (
              <button type="button" className="link-btn" disabled={busy || !email.trim()} onClick={sendLink}>
                No password yet? Email me a sign-in link
              </button>
            )}
          </>
        )}
        {error && <p className="error">Sign-in failed: {error}</p>}
      </div>
    </div>
  );
}
