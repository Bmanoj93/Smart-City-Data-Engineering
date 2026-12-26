import React from 'react';

export function KPICard({
  label,
  value,
  unit,
  icon: Icon,
  footerLeft,
  footerTag,
  accentColor = '#22d3ee',
  iconBg = 'rgba(34, 211, 238, 0.12)',
  iconBorder = 'rgba(34, 211, 238, 0.28)',
  glowColor = 'rgba(34, 211, 238, 0.16)',
  loading = false,
}) {
  return (
    <article
      className="kpi-card animate-in"
      style={{
        '--kpi-accent': accentColor,
        '--kpi-icon-bg': iconBg,
        '--kpi-icon-border': iconBorder,
        '--kpi-glow': glowColor,
      }}
    >
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        {Icon && (
          <div className="kpi-icon-box">
            <Icon size={18} />
          </div>
        )}
      </div>

      <div className="kpi-value-row">
        <span className="kpi-value">{loading ? '···' : value}</span>
        {!loading && unit && <span className="kpi-unit">{unit}</span>}
      </div>

      <div className="kpi-meta">
        <span>{footerLeft}</span>
        {footerTag && <span className="kpi-tag">{footerTag}</span>}
      </div>
    </article>
  );
}

export default KPICard;
