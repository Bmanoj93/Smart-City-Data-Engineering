import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  approveUser,
  createUser,
  fetchUsers,
  rejectUser,
  resetUserPassword,
  updatePipelineAccess,
  updateUserStatus,
} from '../services/api';
import Loading from './Loading';
import ErrorMessage from './ErrorMessage';

function generateTempPassword(length = 16) {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const values = new Uint32Array(length);
  window.crypto.getRandomValues(values);
  return Array.from(values, (v) => charset[v % charset.length]).join('');
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function getApprovalBadge(user) {
  const status = String(user.approval_status || (user.is_approved ? 'APPROVED' : 'DISABLED')).toUpperCase();
  if (status === 'PENDING') return { label: 'PENDING', cls: 'badge-medium' };
  if (status === 'APPROVED') return { label: 'APPROVED', cls: 'badge-low' };
  if (status === 'REJECTED') return { label: 'REJECTED', cls: 'badge-high' };
  return { label: 'REVOKED', cls: 'badge-high' };
}

function getRoleBadge(user) {
  if (user.is_owner) return { label: 'PROJECT OWNER', cls: 'badge-low' };
  if (user.can_trigger_pipeline && user.is_approved) {
    return { label: 'PIPELINE OPERATOR', cls: 'badge-medium' };
  }
  return { label: 'REGULAR USER', cls: 'badge-unknown' };
}

const FILTER_TABS = [
  { id: 'ALL', label: 'All' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'DISABLED', label: 'Revoked' },
];

export function UserManagement() {
  const { isAuthenticated, isOwner, openAuthModal } = useAuth();

  const [users, setUsers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [busyUserId, setBusyUserId] = useState(null);

  // Add User Modal state
  const [addOpen, setAddOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newTempPassword, setNewTempPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [addError, setAddError] = useState(null);

  // Reset Password Modal state
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState(null);

  const loadUsers = useCallback(async () => {
    if (!isOwner) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchUsers();
      setUsers(list);
    } catch (err) {
      setError(err?.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    if (isAuthenticated && isOwner) {
      loadUsers();
    }
  }, [isAuthenticated, isOwner, loadUsers]);

  const counts = useMemo(() => {
    const map = { ALL: users.length, PENDING: 0, APPROVED: 0, REJECTED: 0, DISABLED: 0 };
    users.forEach((u) => {
      const s = String(u.approval_status || (u.is_approved ? 'APPROVED' : 'DISABLED')).toUpperCase();
      if (s in map) map[s] += 1;
    });
    return map;
  }, [users]);

  const filteredUsers = useMemo(() => {
    if (statusFilter === 'ALL') return users;
    return users.filter((u) => {
      const s = String(u.approval_status || (u.is_approved ? 'APPROVED' : 'DISABLED')).toUpperCase();
      return s === statusFilter;
    });
  }, [users, statusFilter]);

  const handleOpenAdd = () => {
    setAddError(null);
    setNewFullName('');
    setNewEmail('');
    setNewTempPassword('');
    setAddOpen(true);
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setAddError(null);
    setCreating(true);
    try {
      const res = await createUser(newEmail.trim(), newTempPassword, newFullName.trim());
      setFeedback({
        type: 'success',
        text: `Created approved Regular User account for ${res.user?.email || newEmail.trim()} (no pipeline-trigger permission).`,
      });
      setAddOpen(false);
      setNewFullName('');
      setNewEmail('');
      setNewTempPassword('');
      await loadUsers();
    } catch (err) {
      setAddError(err?.message || 'Failed to create user.');
    } finally {
      setCreating(false);
    }
  };

  const handleApprove = async (targetUser) => {
    setFeedback(null);
    setBusyUserId(targetUser.id);
    try {
      await approveUser(targetUser.id);
      setFeedback({
        type: 'success',
        text: `Approved ${targetUser.email} as Regular User. Approval email notification queued.`,
      });
      await loadUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to approve user.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleReject = async (targetUser) => {
    setFeedback(null);
    setBusyUserId(targetUser.id);
    try {
      await rejectUser(targetUser.id);
      setFeedback({
        type: 'success',
        text: `Rejected registration request for ${targetUser.email}. Rejection email notification queued.`,
      });
      await loadUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to reject user.' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleStatus = async (targetUser) => {
    setFeedback(null);
    setBusyUserId(targetUser.id);
    const nextApproved = !targetUser.is_approved;
    try {
      await updateUserStatus(targetUser.id, nextApproved);
      setFeedback({
        type: 'success',
        text: nextApproved
          ? `Restored access for ${targetUser.email}. Notification email queued.`
          : `Revoked access for ${targetUser.email}. Existing sessions invalidated and notification queued.`,
      });
      await loadUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Failed to update user status.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleTogglePipelineAccess = async (targetUser) => {
    setFeedback(null);
    setBusyUserId(targetUser.id);
    const nextEnabled = !targetUser.can_trigger_pipeline;
    try {
      await updatePipelineAccess(targetUser.id, nextEnabled);
      setFeedback({
        type: 'success',
        text: nextEnabled
          ? `Granted Authorized Pipeline Operator permission to ${targetUser.email}.`
          : `Removed Pipeline Operator permission from ${targetUser.email} (reverted to Regular User).`,
      });
      await loadUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Failed to update pipeline-trigger access.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleOpenReset = (targetUser) => {
    setResetError(null);
    setResetPasswordVal('');
    setResetTarget(targetUser);
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    setResetting(true);
    try {
      await resetUserPassword(resetTarget.id, resetPasswordVal);
      setFeedback({
        type: 'success',
        text: `Password reset for ${resetTarget.email}. All previous sessions for this user were invalidated.`,
      });
      setResetTarget(null);
      setResetPasswordVal('');
      await loadUsers();
    } catch (err) {
      setResetError(err?.message || 'Failed to reset password.');
    } finally {
      setResetting(false);
    }
  };

  if (!isAuthenticated || !isOwner) {
    return (
      <section className="panel animate-in">
        <div className="empty-state" style={{ padding: '48px 24px' }}>
          <Lock size={28} style={{ color: '#22d3ee', marginBottom: 12 }} />
          <h2 style={{ fontSize: 16, fontWeight: 600, color: '#f1f5f9', marginBottom: 6 }}>
            Project Owner Access Required
          </h2>
          <p style={{ marginBottom: 16, color: '#94a3b8' }}>
            Only the project owner account can view and manage user accounts.
          </p>
          {!isAuthenticated && (
            <button type="button" className="refresh-btn" onClick={openAuthModal}>
              <ShieldCheck size={14} />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="panel animate-in">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">
            <Users size={18} />
            User Management
          </h2>
          <p className="panel-subtitle">
            Approve or reject requests, revoke or restore access, and assign the single
            authorized non-owner Pipeline Operator.
          </p>
        </div>

        <div className="pipeline-actions">
          {counts.PENDING > 0 && (
            <span className="badge badge-medium">
              {counts.PENDING} Pending Request{counts.PENDING === 1 ? '' : 's'}
            </span>
          )}
          <button
            type="button"
            className="auth-btn"
            onClick={loadUsers}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
            <span>Reload</span>
          </button>
          <button
            type="button"
            className="run-pipeline-btn"
            onClick={handleOpenAdd}
          >
            <UserPlus size={14} />
            <span>Add User</span>
          </button>
        </div>
      </div>

      <div
        className="segmented-control"
        role="tablist"
        aria-label="Filter users by status"
        style={{ marginBottom: 16, flexWrap: 'wrap' }}
      >
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`segment-btn ${statusFilter === tab.id ? 'active' : ''}`}
            onClick={() => setStatusFilter(tab.id)}
          >
            {tab.label} ({counts[tab.id] || 0})
          </button>
        ))}
      </div>

      {feedback && (
        <div className={`pipeline-feedback ${feedback.type}`} role="status">
          {feedback.text}
        </div>
      )}

      {loading && users.length === 0 ? (
        <Loading label="Loading user accounts..." />
      ) : error ? (
        <ErrorMessage
          title="Unable to load users"
          message={error}
          onRetry={loadUsers}
        />
      ) : filteredUsers.length === 0 ? (
        <div className="empty-state">
          No accounts match the <strong>{statusFilter}</strong> filter.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email / Account</th>
                <th>Role</th>
                <th>Status</th>
                <th>Pipeline Trigger</th>
                <th>Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => {
                const isBusy = busyUserId === u.id;
                const statusBadge = getApprovalBadge(u);
                const roleBadge = getRoleBadge(u);
                const isPending = u.approval_status === 'PENDING';
                const isRejected = u.approval_status === 'REJECTED';

                return (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 500 }}>{u.full_name || '—'}</td>
                    <td style={{ fontWeight: 600 }}>{u.email || u.username}</td>
                    <td>
                      <span className={`badge ${roleBadge.cls}`}>{roleBadge.label}</span>
                    </td>
                    <td>
                      <span className={`badge ${statusBadge.cls}`}>{statusBadge.label}</span>
                    </td>
                    <td>
                      {u.is_owner ? (
                        <span className="badge badge-low">ALWAYS</span>
                      ) : u.can_trigger_pipeline && u.is_approved ? (
                        <span className="badge badge-low">ALLOWED</span>
                      ) : (
                        <span className="badge badge-unknown">NONE</span>
                      )}
                    </td>
                    <td className="mono" style={{ color: '#94a3b8' }}>
                      {formatDate(u.updated_at)}
                    </td>
                    <td>
                      <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                        {isPending ? (
                          <>
                            <button
                              type="button"
                              className="auth-btn"
                              style={{
                                padding: '5px 10px',
                                fontSize: 11.5,
                                borderColor: 'rgba(16, 185, 129, 0.35)',
                                color: '#6ee7b7',
                              }}
                              onClick={() => handleApprove(u)}
                              disabled={isBusy}
                            >
                              <CheckCircle2 size={12} />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              className="auth-btn"
                              style={{
                                padding: '5px 10px',
                                fontSize: 11.5,
                                borderColor: 'rgba(239, 68, 68, 0.35)',
                                color: '#fca5a5',
                              }}
                              onClick={() => handleReject(u)}
                              disabled={isBusy}
                            >
                              <XCircle size={12} />
                              <span>Reject</span>
                            </button>
                          </>
                        ) : (
                          <>
                            {!u.is_owner && u.is_approved && (
                              <button
                                type="button"
                                className="auth-btn"
                                style={{
                                  padding: '5px 10px',
                                  fontSize: 11.5,
                                  borderColor: u.can_trigger_pipeline
                                    ? 'rgba(245, 158, 11, 0.4)'
                                    : 'rgba(34, 211, 238, 0.35)',
                                  color: u.can_trigger_pipeline ? '#fcd34d' : '#67e8f9',
                                }}
                                onClick={() => handleTogglePipelineAccess(u)}
                                disabled={isBusy}
                              >
                                <Play size={11} />
                                <span>
                                  {u.can_trigger_pipeline
                                    ? 'Revoke Trigger'
                                    : 'Grant Trigger'}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="auth-btn"
                              style={{ padding: '5px 10px', fontSize: 11.5 }}
                              onClick={() => handleOpenReset(u)}
                              disabled={isBusy}
                            >
                              <KeyRound size={12} />
                              <span>Reset Password</span>
                            </button>
                            {!u.is_owner && !isRejected && (
                              <button
                                type="button"
                                className="auth-btn"
                                style={{
                                  padding: '5px 10px',
                                  fontSize: 11.5,
                                  borderColor: u.is_approved
                                    ? 'rgba(239, 68, 68, 0.35)'
                                    : 'rgba(16, 185, 129, 0.35)',
                                  color: u.is_approved ? '#fca5a5' : '#6ee7b7',
                                }}
                                onClick={() => handleToggleStatus(u)}
                                disabled={isBusy}
                              >
                                {u.is_approved ? <UserX size={12} /> : <UserCheck size={12} />}
                                <span>{u.is_approved ? 'Revoke' : 'Restore'}</span>
                              </button>
                            )}
                            {!u.is_owner && isRejected && (
                              <button
                                type="button"
                                className="auth-btn"
                                style={{
                                  padding: '5px 10px',
                                  fontSize: 11.5,
                                  borderColor: 'rgba(16, 185, 129, 0.35)',
                                  color: '#6ee7b7',
                                }}
                                onClick={() => handleApprove(u)}
                                disabled={isBusy}
                              >
                                <CheckCircle2 size={12} />
                                <span>Approve</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add User Modal */}
      {addOpen &&
        createPortal(
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setAddOpen(false)}
          >
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div className="modal-title-group">
                  <div className="brand-mark" style={{ width: 36, height: 36 }}>
                    <UserPlus size={18} />
                  </div>
                  <div>
                    <h2 className="modal-title">Add Approved User</h2>
                    <p className="modal-subtitle">
                      Starts as <strong>Regular User</strong> (no trigger access by default)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setAddOpen(false)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              <form className="modal-form" onSubmit={handleCreateUser}>
                {addError && (
                  <div className="pipeline-feedback error" style={{ marginBottom: 0 }}>
                    {addError}
                  </div>
                )}

                <label className="form-field">
                  <span>Full Name</span>
                  <input
                    type="text"
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="Enter user's full name"
                    autoFocus
                  />
                </label>

                <label className="form-field">
                  <span>Email Address</span>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="user@company.com"
                    required
                  />
                </label>

                <label className="form-field">
                  <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Temporary Password (min 10 chars)</span>
                    <button
                      type="button"
                      style={{ color: '#67e8f9', fontSize: 11, fontWeight: 600 }}
                      onClick={() => setNewTempPassword(generateTempPassword())}
                    >
                      Generate
                    </button>
                  </span>
                  <input
                    type="text"
                    value={newTempPassword}
                    onChange={(e) => setNewTempPassword(e.target.value)}
                    placeholder="Enter or generate temporary password"
                    minLength={10}
                    required
                  />
                </label>

                <button
                  type="submit"
                  className="refresh-btn"
                  style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
                  disabled={creating}
                >
                  {creating ? <Loader2 size={15} className="spin" /> : <UserPlus size={15} />}
                  <span>{creating ? 'Creating...' : 'Create User Account'}</span>
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Reset Password Modal */}
      {resetTarget &&
        createPortal(
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setResetTarget(null)}
          >
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div className="modal-title-group">
                  <div className="brand-mark" style={{ width: 36, height: 36 }}>
                    <KeyRound size={18} />
                  </div>
                  <div>
                    <h2 className="modal-title">Reset Password</h2>
                    <p className="modal-subtitle">{resetTarget.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setResetTarget(null)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              <form className="modal-form" onSubmit={handleConfirmReset}>
                {resetError && (
                  <div className="pipeline-feedback error" style={{ marginBottom: 0 }}>
                    {resetError}
                  </div>
                )}

                <label className="form-field">
                  <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>New Temporary Password (min 10 chars)</span>
                    <button
                      type="button"
                      style={{ color: '#67e8f9', fontSize: 11, fontWeight: 600 }}
                      onClick={() => setResetPasswordVal(generateTempPassword())}
                    >
                      Generate
                    </button>
                  </span>
                  <input
                    type="text"
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder="Enter or generate new password"
                    minLength={10}
                    required
                    autoFocus
                  />
                </label>

                <button
                  type="submit"
                  className="refresh-btn"
                  style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
                  disabled={resetting}
                >
                  {resetting ? <Loader2 size={15} className="spin" /> : <KeyRound size={15} />}
                  <span>{resetting ? 'Updating...' : 'Save New Password'}</span>
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}

export default UserManagement;
