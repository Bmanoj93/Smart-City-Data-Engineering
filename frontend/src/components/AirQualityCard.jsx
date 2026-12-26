import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Gauge, Info, Radio, Wind } from 'lucide-react';
import { formatNumber } from '../utils/analytics';
import Loading from './Loading';
import ErrorMessage from './ErrorMessage';

function formatMeasurementDate(iso) {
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

function SensorTooltip({ active, payload, label, unit }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="custom-tooltip">
      <div className="custom-tooltip-label">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="custom-tooltip-row">
          <span style={{ color: entry.color }}>{entry.name}</span>
          <strong>
            {formatNumber(entry.value, 2)} {unit || ''}
          </strong>
        </div>
      ))}
    </div>
  );
}

export function AirQualityCard({
  summary,
  history,
  sensorMetadata,
  loading,
  error,
  onRetry,
}) {
  const verified = sensorMetadata?.data?.status === 'verified';
  const paramLabel = verified
    ? sensorMetadata.data.display_name || sensorMetadata.data.parameter
    : null;
  const unit = verified ? sensorMetadata.data.units : '';

  const barChartData =
    summary && !summary.isEmpty
      ? summary.sensors.map((s) => ({
          name: `Sensor ${s.sensorId}`,
          minValue: s.minValue,
          avgValue: s.avgValue,
          maxValue: s.maxValue,
        }))
      : [];

  const historyData = useMemo(() => {
    const rows = history?.data || [];
    return rows.map((r) => ({
      time: formatMeasurementDate(r.measurement_time),
      value: Number(r.value),
    }));
  }, [history]);

  const showHistoryLine = historyData.length >= 2;
  const latestMeasurementTime = history?.data?.[history.data.length - 1]?.measurement_time;

  return (
    <section className="panel animate-in">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">
            <Wind size={18} />
            Air Quality Sensor Monitoring
          </h2>
          <p className="panel-subtitle">
            {verified
              ? `Verified ${paramLabel} (${unit}) measurements via ${sensorMetadata.data.source}`
              : 'Sensor measurement values from GET /air-quality-live'}
          </p>
        </div>

        {!loading && !error && !summary.isEmpty && (
          <span className={`badge ${verified ? 'badge-low' : 'badge-unknown'}`}>
            {verified ? `${paramLabel} • ${unit}` : 'Scale Unspecified'}
          </span>
        )}
      </div>

      {loading ? (
        <Loading label="Loading air quality sensor data..." />
      ) : error ? (
        <ErrorMessage
          title="Air quality data unavailable"
          message={error}
          onRetry={onRetry}
        />
      ) : summary.isEmpty ? (
        <div className="empty-state">
          No air quality sensor records returned from <code>GET /air-quality-live</code>.
        </div>
      ) : (
        <>
          <div className="metric-tile-grid">
            <div className="metric-tile">
              <span className="metric-tile-label">
                <Gauge size={14} style={{ color: '#22d3ee' }} />
                {verified ? `Avg ${paramLabel}` : 'Avg Sensor Value'}
              </span>
              <span className="metric-tile-value">
                {formatNumber(summary.avgValue, 2)}
                {unit ? (
                  <span style={{ fontSize: 13, fontWeight: 500, color: '#94a3b8', marginLeft: 5 }}>
                    {unit}
                  </span>
                ) : null}
              </span>
              <span className="metric-tile-sub">Concentration (not AQI)</span>
            </div>

            <div className="metric-tile">
              <span className="metric-tile-label">
                <Radio size={14} style={{ color: '#a78bfa' }} />
                Measurements
              </span>
              <span className="metric-tile-value">
                {formatNumber(summary.totalMeasurements)}
              </span>
              <span className="metric-tile-sub">
                {formatNumber(summary.sensorCount)} active sensor row
                {summary.sensorCount === 1 ? '' : 's'}
              </span>
            </div>

            <div className="metric-tile">
              <span className="metric-tile-label">
                <Wind size={14} style={{ color: '#60a5fa' }} />
                Min / Max
              </span>
              <span className="metric-tile-value">
                {formatNumber(summary.minValue, 1)} / {formatNumber(summary.maxValue, 1)}
              </span>
              <span className="metric-tile-sub">
                {latestMeasurementTime
                  ? `Last: ${formatMeasurementDate(latestMeasurementTime)}`
                  : 'Observed sensor bounds'}
              </span>
            </div>
          </div>

          <div className="chart-container-sm">
            <ResponsiveContainer width="100%" height="100%">
              {showHistoryLine ? (
                <LineChart
                  data={historyData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis
                    dataKey="time"
                    stroke="#64748b"
                    tick={{ fill: '#cbd5e1', fontSize: 11 }}
                  />
                  <YAxis stroke="#64748b" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip content={<SensorTooltip unit={unit} />} />
                  <Line
                    type="monotone"
                    dataKey="value"
                    name={paramLabel || 'Sensor Value'}
                    stroke="#a78bfa"
                    strokeWidth={2.5}
                    dot={{ r: 5, fill: '#040914', stroke: '#a78bfa', strokeWidth: 2 }}
                  />
                </LineChart>
              ) : (
                <BarChart
                  data={barChartData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    tick={{ fill: '#cbd5e1', fontSize: 12 }}
                  />
                  <YAxis stroke="#64748b" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip
                    content={<SensorTooltip unit={unit} />}
                    cursor={{ fill: 'rgba(34,211,238,0.06)' }}
                  />
                  <Bar
                    dataKey="minValue"
                    name="Min"
                    fill="#38bdf8"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="avgValue"
                    name="Avg"
                    fill="#22d3ee"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="maxValue"
                    name="Max"
                    fill="#6366f1"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Location ID</th>
                  <th>Sensor ID</th>
                  <th>Parameter</th>
                  <th>Measurements</th>
                  <th>Avg Value</th>
                  <th>Min / Max</th>
                </tr>
              </thead>
              <tbody>
                {summary.sensors.map((sensor, idx) => (
                  <tr key={`${sensor.locationId}-${sensor.sensorId}-${idx}`}>
                    <td className="mono">{sensor.locationId ?? '—'}</td>
                    <td className="mono">{sensor.sensorId ?? '—'}</td>
                    <td>{verified ? `${paramLabel} (${unit})` : 'Unspecified'}</td>
                    <td className="mono">{formatNumber(sensor.totalMeasurements)}</td>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {formatNumber(sensor.avgValue, 2)}
                    </td>
                    <td className="mono">
                      {formatNumber(sensor.minValue, 1)} / {formatNumber(sensor.maxValue, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="info-callout">
            <Info size={15} />
            <span>
              {verified
                ? `OpenAQ v3 confirms sensor ${sensorMetadata.data.sensor_id} measures ${paramLabel} concentration in ${unit} (not an AQI index score).`
                : 'Displayed as a raw sensor reading because OpenAQ metadata could not be verified.'}
              {!showHistoryLine &&
                ' Only 1 historical record currently exists in silver_air_quality; a trend line renders automatically once 2+ records arrive.'}
            </span>
          </div>
        </>
      )}
    </section>
  );
}

export default AirQualityCard;
