import React, { useState } from 'react';
import { Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginModal() {
  const { authModalOpen, closeAuthModal, login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!authModalOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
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
              <ShieldCheck size={18} />
            </div>
            <div>
              <h2 id="login-modal-title" className="modal-title">
                Approved User Sign In
              </h2>
              <p className="modal-subtitle">
                Required only to trigger Airflow pipeline runs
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

        <form className="modal-form" onSubmit={handleSubmit}>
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
            Public self-registration is disabled. Accounts must be created and
            approved by the project owner.
          </p>
        </form>
      </div>
    </div>
  );
}

export default LoginModal;
