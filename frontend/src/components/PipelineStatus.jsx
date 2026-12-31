import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Database,
  GitBranch,
  Layers,
  Loader2,
  Lock,
  Play,
  Radio,
  Server,
  Workflow,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchPipelineRuns, triggerPipeline } from '../services/api';
import Loading from './Loading';
import ErrorMessage from './ErrorMessage';

const COMPONENT_DEFS = [
  {
    key: 'fastapi',
    fallbackName: 'FastAPI Backend',
    role: 'REST gateway serving analytics queries to the dashboard.',
    icon: Server,
  },
  {
    key: 'kafka',
    fallbackName: 'Kafka Ingestion',
    role: 'Real-time event streaming broker for traffic, weather, and sensor feeds.',
    icon: Radio,
  },
  {
    key: 'bronze',
    fallbackName: 'Bronze Layer',
    role: 'Raw landing Delta table retaining unaltered source payloads.',
    icon: Database,
  },
  {
    key: 'silver',
    fallbackName: 'Silver Layer',
    role: 'Cleansed, validated, and timestamped analytics records.',
    icon: Layers,
  },
  {
    key: 'gold',
    fallbackName: 'Gold Layer',
    role: 'Curated business aggregates powering live dashboard views.',
    icon: GitBranch,
  },
  {
    key: 'databricks',
    fallbackName: 'Databricks Processing',
    role: 'SQL Warehouse and Spark compute powering medallion layers.',
    icon: Cpu,
  },
  {
    key: 'airflow',
    fallbackName: 'Airflow Orchestration',
    role: 'Scheduled DAG execution and pipeline dependency monitoring.',
    icon: Workflow,
  },
];

function getStatusBadge(status) {
  const s = String(status || 'unavailable').toLowerCase();
  if (s === 'healthy' || s === 'success') return { label: s.toUpperCase(), cls: 'badge-low' };
  if (s === 'degraded' || s === 'empty' || s === 'queued' || s === 'running') {
    return { label: s.toUpperCase(), cls: 'badge-medium' };
  }
  if (s === 'offline' || s === 'failed') return { label: s.toUpperCase(), cls: 'badge-high' };
  if (s === 'checking') return { label: 'CHECKING', cls: 'badge-unknown' };
  return { label: 'UNAVAILABLE', cls: 'badge-unknown' };
}

function formatShortTimestamp(iso) {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDuration(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—';
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function PipelineStatus({
  pipelineStatus,
  backendOnline,
  healthError,
  healthLoading,
  onRetry,
  onPipelineComplete,
}) {
  const { isAuthenticated, canTriggerPipeline, openAuthModal, logout } = useAuth();
  const services = pipelineStatus?.data?.services || {};
  const checkedAt = pipelineStatus?.data?.checked_at;
  const cacheTtl = pipelineStatus?.data?.cache_ttl_seconds;
  const isLoading = pipelineStatus?.loading && !pipelineStatus?.data;

  const [runHistory, setRunHistory] = useState([]);
  const [latestRun, setLatestRun] = useState(null);
  const [runError, setRunError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [isTriggering, setIsTriggering] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const prevStateRef = useRef(null);

  const loadRunHistory = useCallback(async () => {
    try {
      const res = await fetchPipelineRuns(10);
      const runs = res?.runs || [];
      const nextRun = runs[0] || null;
      const prevState = prevStateRef.current;
      const nextState = nextRun?.state || null;

      // Refresh dashboard metrics once an active run finishes successfully
      if (
        (prevState === 'queued' || prevState === 'running') &&
        nextState === 'success'
      ) {
        setFeedback({
          type: 'success',
          text: 'Pipeline run completed successfully. Refreshing dashboard data...',
        });
        onPipelineComplete?.();
      }

      prevStateRef.current = nextState;
      setRunHistory(runs);
      setLatestRun(nextRun);
      setRunError(null);
    } catch (err) {
      setRunError(err?.message || 'Unable to load Airflow DAG run history.');
    }
  }, [onPipelineComplete]);

  // Initial fetch of DAG run history when backend is online
  useEffect(() => {
    if (backendOnline) {
      loadRunHistory();
    }
  }, [backendOnline, loadRunHistory]);

  // Poll every 10 seconds while a DAG run is queued or running
  useEffect(() => {
    const isActive = latestRun?.state === 'queued' || latestRun?.state === 'running';
    if (!isActive || !backendOnline) return;

    const timer = setInterval(loadRunHistory, 10000);
    return () => clearInterval(timer);
  }, [latestRun?.state, backendOnline, loadRunHistory]);

  const handleConfirmTrigger = async () => {
    setIsTriggering(true);
    setConfirming(false);
    setFeedback(null);

    try {
      const res = await triggerPipeline();
      if (res?.run) {
        prevStateRef.current = res.run.state;
        setLatestRun(res.run);
        setRunHistory((prev) => [res.run, ...prev].slice(0, 10));
      }
      setFeedback({
        type: 'success',
        text: `Triggered smartcity_pipeline (${res?.run?.dag_run_id || 'queued'}). Monitoring progress...`,
      });
    } catch (err) {
      if (err?.status === 401) {
        logout();
        openAuthModal();
      }
      setFeedback({
        type: 'error',
        text: err?.message || 'Failed to trigger pipeline.',
      });
    } finally {
      setIsTriggering(false);
    }
  };

  const isRunActive =
    latestRun?.state === 'queued' || latestRun?.state === 'running';
  const disableTrigger = !backendOnline || isTriggering || isRunActive;

  return (
    <section className="panel animate-in">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">
            <GitBranch size={18} />
            Data Platform & Pipeline Status
          </h2>
          <p className="panel-subtitle">
            Live infrastructure & Databricks Medallion table checks via{' '}
            <code>GET /pipeline-status</code>
          </p>
        </div>

        <div className="pipeline-actions">
          {checkedAt && (
            <span className="kpi-tag">
              Checked {formatShortTimestamp(checkedAt)}
              {cacheTtl ? ` • Cache ${cacheTtl}s` : ''}
            </span>
          )}

          {!isAuthenticated ? (
            <button
              type="button"
              className="auth-btn"
              onClick={openAuthModal}
              title="Only the owner and one explicitly authorized member can trigger the Airflow pipeline"
            >
              <Lock size={14} />
              <span>Sign In to Run Pipeline</span>
            </button>
          ) : !canTriggerPipeline ? (
            <span
              className="badge badge-unknown"
              title="Only the Project Owner or the single Authorized Pipeline Operator can trigger the pipeline"
              style={{ padding: '7px 12px', fontSize: 11 }}
            >
              <Lock size={12} />
              Operator Access Required
            </span>
          ) : confirming ? (
            <div className="confirm-bar">
              <span>Trigger Databricks job?</span>
              <button
                type="button"
                className="run-pipeline-btn"
                style={{ padding: '5px 11px', fontSize: 11.5 }}
                onClick={handleConfirmTrigger}
              >
                Confirm
              </button>
              <button
                type="button"
                className="confirm-cancel-btn"
                onClick={() => setConfirming(false)}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="run-pipeline-btn"
              onClick={() => {
                setFeedback(null);
                setConfirming(true);
              }}
              disabled={disableTrigger}
              title={
                !backendOnline
                  ? 'FastAPI backend is offline'
                  : isRunActive
                    ? `Pipeline is currently ${latestRun.state}`
                    : 'Trigger Airflow DAG smartcity_pipeline'
              }
            >
              {isTriggering || isRunActive ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <Play size={14} />
              )}
              <span>
                {isTriggering
                  ? 'Triggering...'
                  : isRunActive
                    ? `Running (${latestRun.state})`
                    : 'Run Pipeline'}
              </span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className={`pipeline-feedback ${feedback.type}`} role="status">
          {feedback.text}
        </div>
      )}

      {(latestRun || runError) && (
        <div className="pipeline-run-banner">
          {latestRun ? (
            <>
              <div className="pipeline-run-meta">
                <span>Latest Airflow Run:</span>
                <strong>{latestRun.dag_run_id}</strong>
                <span className={`badge ${getStatusBadge(latestRun.state).cls}`}>
                  {getStatusBadge(latestRun.state).label}
                </span>
              </div>
              <div className="pipeline-run-meta">
                {latestRun.start_date && (
                  <span>
                    Started: <strong>{formatShortTimestamp(latestRun.start_date)}</strong>
                  </span>
                )}
                {latestRun.end_date && (
                  <span>
                    Ended: <strong>{formatShortTimestamp(latestRun.end_date)}</strong>
                  </span>
                )}
              </div>
            </>
          ) : (
            <span style={{ fontSize: 12, color: '#fca5a5' }}>{runError}</span>
          )}
        </div>
      )}

      {isLoading ? (
        <Loading label="Checking Kafka, Airflow, Databricks & Medallion layers..." />
      ) : pipelineStatus?.error ? (
        <ErrorMessage
          title="Live pipeline check failed"
          message={pipelineStatus.error}
          onRetry={onRetry}
        />
      ) : (
        <div className="pipeline-grid">
          {COMPONENT_DEFS.map(({ key, fallbackName, role, icon: Icon }) => {
            const live = services[key];
            const status =
              live?.status ||
              (key === 'fastapi'
                ? healthLoading
                  ? 'checking'
                  : backendOnline
                    ? 'healthy'
                    : 'offline'
                : 'unavailable');

            const badge = getStatusBadge(status);
            const detail =
              live?.detail ||
              (key === 'fastapi' && healthError ? healthError : role);
            const updatedLabel = formatShortTimestamp(live?.last_updated);

            return (
              <article key={key} className="pipeline-card">
                <div className="pipeline-card-top">
                  <div
                    className={`pipeline-icon ${status === 'healthy' ? '' : 'muted'}`}
                  >
                    <Icon size={17} />
                  </div>
                  <span className={`badge ${badge.cls}`}>{badge.label}</span>
                </div>

                <div className="pipeline-name">{live?.name || fallbackName}</div>
                <p className="pipeline-role">{detail}</p>

                <div className="pipeline-source">
                  {live?.source || 'No status reported'}
                  {updatedLabel ? ` • ${updatedLabel}` : ''}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {runHistory.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <div className="section-header" style={{ marginBottom: 8 }}>
            <div>
              <h3 className="section-title" style={{ fontSize: 14 }}>
                Recent Pipeline Runs (Last {runHistory.length})
              </h3>
              <p className="section-desc">
                Airflow DAG history for <code>smartcity_pipeline</code>
              </p>
            </div>
          </div>

          <div className="table-wrap" style={{ marginTop: 6 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Run ID</th>
                  <th>State</th>
                  <th>Triggered By</th>
                  <th>Started</th>
                  <th>Ended</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {runHistory.map((run) => {
                  const badge = getStatusBadge(run.state);
                  return (
                    <tr key={run.dag_run_id}>
                      <td className="mono" style={{ fontSize: 11.5 }}>
                        {run.dag_run_id}
                      </td>
                      <td>
                        <span className={`badge ${badge.cls}`}>{badge.label}</span>
                      </td>
                      <td>{run.triggered_by || '—'}</td>
                      <td className="mono" style={{ color: '#94a3b8' }}>
                        {formatShortTimestamp(run.start_date) || '—'}
                      </td>
                      <td className="mono" style={{ color: '#94a3b8' }}>
                        {formatShortTimestamp(run.end_date) || '—'}
                      </td>
                      <td className="mono">{formatDuration(run.duration_seconds)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

export default PipelineStatus;
