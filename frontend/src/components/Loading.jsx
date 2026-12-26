import React from 'react';

export function Loading({ label = 'Loading live telemetry...', fullHeight = false }) {
  return (
    <div
      className="loading-state"
      style={fullHeight ? { minHeight: '280px' } : undefined}
      role="status"
      aria-live="polite"
    >
      <div className="loading-spinner" />
      <span>{label}</span>
    </div>
  );
}

export default Loading;
