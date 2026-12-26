import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

export function ErrorMessage({
  title = 'Unable to load live data',
  message = 'An unexpected error occurred while fetching from the API.',
  onRetry,
}) {
  return (
    <div className="error-banner" role="alert">
      <div className="error-banner-left">
        <AlertTriangle size={18} />
        <div>
          <div className="error-title">{title}</div>
          <div className="error-detail">{message}</div>
        </div>
      </div>
      {onRetry && (
        <button type="button" className="retry-btn" onClick={onRetry}>
          <RotateCw size={12} style={{ marginRight: 5, verticalAlign: '-1px' }} />
          Retry
        </button>
      )}
    </div>
  );
}

export default ErrorMessage;
