import React, { useState } from 'react';
import { Loader2, Lock, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { registerRequest } from '../services/api';

export function LoginModal() {
  const { authModalOpen, closeAuthModal, login } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'

  // Sign In fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // Request Access (Sign Up) fields
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  if (!authModalOpen) return null;

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError(null);
    setSuccessMsg(null);
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      setUsername('');
      setPassword('');
    } catch (err) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await registerRequest(fullName.trim(), regEmail.trim(), regPassword);
      setSuccessMsg(
        res?.message ||
          'Request submitted with PENDING status. The project owner has been notified by email.'
      );
      setFullName('');
      setRegEmail('');
      setRegPassword('');
    } catch (err) {
      setError(err?.message || 'Registration request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      onClick={closeAuthModal}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="brand-mark" style={{ width: 36, height: 36 }}>
              {mode === 'login' ? <ShieldCheck size={18} /> : <UserPlus size={18} />}
            </div>
            <div>
              <h2 id="login-modal-title" className="modal-title">
                {mode === 'login' ? 'Approved User Sign In' : 'Request Dashboard Access'}
              </h2>
              <p className="modal-subtitle">
                {mode === 'login'
                  ? 'Sign in with an approved account'
                  : 'New accounts require project owner approval'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={closeAuthModal}
            aria-label="Close sign in dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div
          className="segmented-control"
          role="tablist"
          style={{ width: '100%', marginBottom: 16 }}
        >
          <button
            type="button"
            className={`segment-btn ${mode === 'login' ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => switchMode('login')}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`segment-btn ${mode === 'register' ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => switchMode('register')}
          >
            Sign Up / Request Access
          </button>
        </div>

        {mode === 'login' ? (
          <form className="modal-form" onSubmit={handleLoginSubmit}>
            {error && (
              <div className="pipeline-feedback error" style={{ marginBottom: 0 }}>
                {error}
              </div>
            )}

            <label className="form-field">
              <span>Email or Username</span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter approved email or username"
                autoComplete="username"
                required
                autoFocus
              />
            </label>

            <label className="form-field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
                required
              />
            </label>

            <button
              type="submit"
              className="refresh-btn"
              style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
              disabled={submitting}
            >
              {submitting ? <Loader2 size={15} className="spin" /> : <Lock size={15} />}
              <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
            </button>

            <p className="modal-footnote">
              Only owner-approved accounts can sign in. Public visitors can view all
              dashboard analytics and pipeline run history without logging in.
            </p>
          </form>
        ) : (
          <form className="modal-form" onSubmit={handleRegisterSubmit}>
            {error && (
              <div className="pipeline-feedback error" style={{ marginBottom: 0 }}>
                {error}
              </div>
            )}
            {successMsg && (
              <div className="pipeline-feedback success" style={{ marginBottom: 0 }}>
                {successMsg}
              </div>
            )}

            <label className="form-field">
              <span>Full Name</span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                autoComplete="name"
                minLength={2}
                required
                autoFocus
              />
            </label>

            <label className="form-field">
              <span>Email Address</span>
              <input
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="you@company.com"
                autoComplete="email"
                required
              />
            </label>

            <label className="form-field">
              <span>Password (min 10 characters)</span>
              <input
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Create a strong password"
                autoComplete="new-password"
                minLength={10}
                required
              />
            </label>

            <button
              type="submit"
              className="refresh-btn"
              style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
              disabled={submitting}
            >
              {submitting ? <Loader2 size={15} className="spin" /> : <UserPlus size={15} />}
              <span>{submitting ? 'Submitting...' : 'Submit Access Request'}</span>
            </button>

            <p className="modal-footnote">
              New requests start as <strong>PENDING</strong> with basic{' '}
              <strong>user</strong> role. You cannot sign in until the project owner
              approves your account.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

export default LoginModal;
