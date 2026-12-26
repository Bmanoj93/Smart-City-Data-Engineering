import React from 'react';
import {
  Activity,
  Building2,
  CloudSun,
  GitBranch,
  LayoutDashboard,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const BASE_NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'traffic', label: 'Traffic Analytics', icon: Activity },
  { id: 'weather', label: 'Weather Monitoring', icon: CloudSun },
  { id: 'air-quality', label: 'Air Quality', icon: Wind },
  { id: 'pipeline', label: 'Data Pipeline Status', icon: GitBranch },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  isOpen,
  onClose,
  backendOnline,
  trafficLocationsCount,
}) {
  const { isOwner } = useAuth();
  const navItems = isOwner
    ? [...BASE_NAV_ITEMS, { id: 'users', label: 'User Management', icon: Users }]
    : BASE_NAV_ITEMS;
  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Building2 size={20} />
          </div>
          <div className="brand-text">
            <span className="brand-title">Smart City</span>
            <span className="brand-subtitle">Control Center</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-section-label">Command Modules</div>

        <nav className="sidebar-nav">
          {navItems.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  onSelectTab(id);
                  onClose();
                }}
              >
                <Icon size={18} />
                <span>{label}</span>
                {id === 'traffic' && trafficLocationsCount > 0 && (
                  <span className="nav-badge">{trafficLocationsCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-row">
            <span>City</span>
            <span className="sidebar-footer-value">Hyderabad, IN</span>
          </div>
          <div className="sidebar-footer-row">
            <span>Backend API</span>
            <span
              className="sidebar-footer-value"
              style={{ color: backendOnline ? '#6ee7b7' : '#fca5a5' }}
            >
              <span
                className={`status-dot ${backendOnline ? 'online' : 'offline'}`}
                style={{ width: 6, height: 6 }}
              />
              {backendOnline ? 'Connected' : 'Unreachable'}
            </span>
          </div>
          <div className="sidebar-footer-row">
            <span>Refresh Cycle</span>
            <span className="sidebar-footer-value mono">60s</span>
          </div>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
