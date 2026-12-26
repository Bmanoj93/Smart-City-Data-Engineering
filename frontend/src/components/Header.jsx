import React from 'react';
import { LogIn, LogOut, MapPin, Menu, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatTimestamp } from '../utils/analytics';

const TAB_TITLES = {
  overview: {
    title: 'Smart City Command Center',
    subtitle: 'Real-time urban mobility, weather, and environmental telemetry',
  },
  traffic: {
    title: 'Traffic Analytics',
    subtitle: 'Congestion distribution, vehicle counts, and average speeds by corridor',
  },
  weather: {
    title: 'Weather Monitoring',
    subtitle: 'Live atmospheric observations across Hyderabad',
  },
  'air-quality': {
    title: 'Air Quality Monitoring',
    subtitle: 'Sensor measurement values reported from the Gold analytics layer',
  },
  pipeline: {
    title: 'Data Pipeline Status',
    subtitle: 'Platform architecture visibility and API health checks',
  },
  users: {
    title: 'User Management',
    subtitle: 'Project owner controls for approved admin accounts',
  },
};

export function Header({
  activeTab,
  backendOnline,
  healthLoading,
  lastUpdated,
  secondsToNextRefresh,
  isRefreshing,
  onRefresh,
  onOpenMenu,
}) {
  const { isAuthenticated, user, openAuthModal, logout } = useAuth();
  const meta = TAB_TITLES[activeTab] || TAB_TITLES.overview;

  const statusClass = healthLoading ? 'checking' : backendOnline ? 'online' : 'offline';
  const statusLabel = healthLoading
    ? 'Checking API...'
    : backendOnline
      ? 'Live API Connected'
      : 'API Offline';

  return (
    <header className="top-header">
      <div className="header-left">
        <button
          type="button"
          className="menu-toggle-btn"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={18} />
        </button>

        <div className="header-titles">
          <div className="header-title-row">
            <h1 className="header-title">{meta.title}</h1>
            <span className="location-pill">
              <MapPin size={12} />
              Hyderabad
            </span>
          </div>
          <p className="header-subtitle">{meta.subtitle}</p>
        </div>
      </div>

      <div className="header-right">
        <div className={`status-chip ${statusClass}`}>
          <span className={`status-dot ${statusClass}`} />
          <span>{statusLabel}</span>
        </div>

        <div className="sync-meta">
          <span>
            Last sync: <strong>{formatTimestamp(lastUpdated)}</strong>
          </span>
          <span>
            Next auto-refresh: <strong>{secondsToNextRefresh}s</strong>
          </span>
        </div>

        <button
          type="button"
          className="refresh-btn"
          onClick={onRefresh}
          disabled={isRefreshing}
        >
          <RefreshCw size={14} className={isRefreshing ? 'spin' : ''} />
          <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
        </button>

        {isAuthenticated ? (
          <div className="auth-chip" title={`Signed in as ${user.username} (${user.role})`}>
            <ShieldCheck size={14} style={{ color: '#6ee7b7' }} />
            <span>{user.email || user.username}</span>
            <span className="auth-role-pill">
              {user.is_owner ? 'OWNER' : user.role}
            </span>
            <button
              type="button"
              className="auth-icon-btn"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={13} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="auth-btn"
            onClick={openAuthModal}
          >
            <LogIn size={14} />
            <span>Sign In</span>
          </button>
        )}
      </div>
    </header>
  );
}

export default Header;
