import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { CONGESTION_COLORS, formatNumber } from '../utils/analytics';
import Loading from './Loading';
import ErrorMessage from './ErrorMessage';

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="custom-tooltip">
      <div className="custom-tooltip-label">{label}</div>
      {payload.map((item) => (
        <div key={item.dataKey || item.name} className="custom-tooltip-row">
          <span style={{ color: item.color || '#94a3b8' }}>{item.name}</span>
          <strong>
            {formatNumber(item.value, item.dataKey === 'avgSpeed' ? 1 : 0)}
            {item.dataKey === 'avgSpeed' ? ' km/h' : ''}
          </strong>
        </div>
      ))}
    </div>
  );
}

function CongestionBadge({ level }) {
  const upper = String(level || 'UNKNOWN').toUpperCase();
  const cls =
    upper === 'LOW'
      ? 'badge-low'
      : upper === 'MEDIUM'
        ? 'badge-medium'
        : upper === 'HIGH'
          ? 'badge-high'
          : 'badge-unknown';
  return <span className={`badge ${cls}`}>{upper}</span>;
}

export function TrafficChart({
  summary,
  loading,
  error,
  onRetry,
  showTable = true,
}) {
  const [view, setView] = useState('vehicles');

  return (
    <section className="panel animate-in">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">
            <BarChart3 size={18} />
            Traffic Congestion & Corridor Analytics
          </h2>
          <p className="panel-subtitle">
            Live vehicle counts, average speeds, and congestion breakdown by Hyderabad zone
          </p>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Chart view">
          <button
            type="button"
            className={`segment-btn ${view === 'vehicles' ? 'active' : ''}`}
            onClick={() => setView('vehicles')}
          >
            Vehicles
          </button>
          <button
            type="button"
            className={`segment-btn ${view === 'speed' ? 'active' : ''}`}
            onClick={() => setView('speed')}
          >
            Avg Speed
          </button>
          <button
            type="button"
            className={`segment-btn ${view === 'congestion' ? 'active' : ''}`}
            onClick={() => setView('congestion')}
          >
            By Level
          </button>
        </div>
      </div>

      {loading ? (
        <Loading label="Fetching live traffic records..." fullHeight />
      ) : error ? (
        <ErrorMessage
          title="Traffic data unavailable"
          message={error}
          onRetry={onRetry}
        />
      ) : summary.isEmpty ? (
        <div className="empty-state">
          No traffic records returned from <code>GET /traffic-live</code>.
        </div>
      ) : (
        <>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              {view === 'vehicles' ? (
                <BarChart
                  data={summary.byLocation}
                  margin={{ top: 8, right: 16, left: -6, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis
                    dataKey="location"
                    stroke="#64748b"
                    tick={{ fill: '#cbd5e1', fontSize: 12 }}
                    axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                  />
                  <YAxis
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(34,211,238,0.06)' }} />
                  <Legend wrapperStyle={{ fontSize: 12, color: '#94a3b8' }} />
                  <Bar
                    dataKey="lowVehicles"
                    name="LOW Congestion"
                    stackId="a"
                    fill={CONGESTION_COLORS.LOW}
                    radius={[0, 0, 0, 0]}
                    maxBarSize={56}
                  />
                  <Bar
                    dataKey="mediumVehicles"
                    name="MEDIUM Congestion"
                    stackId="a"
                    fill={CONGESTION_COLORS.MEDIUM}
                    maxBarSize={56}
                  />
                  <Bar
                    dataKey="highVehicles"
                    name="HIGH Congestion"
                    stackId="a"
                    fill={CONGESTION_COLORS.HIGH}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={56}
                  />
                </BarChart>
              ) : view === 'speed' ? (
                <LineChart
                  data={summary.byLocation}
                  margin={{ top: 12, right: 20, left: -6, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis
                    dataKey="location"
                    stroke="#64748b"
                    tick={{ fill: '#cbd5e1', fontSize: 12 }}
                  />
                  <YAxis
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    unit=" km/h"
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12, color: '#94a3b8' }} />
                  <Line
                    type="monotone"
                    dataKey="avgSpeed"
                    name="Weighted Avg Speed"
                    stroke="#22d3ee"
                    strokeWidth={3}
                    dot={{ r: 6, fill: '#040914', stroke: '#22d3ee', strokeWidth: 3 }}
                    activeDot={{ r: 8, fill: '#22d3ee' }}
                  />
                </LineChart>
              ) : (
                <BarChart
                  data={summary.byCongestion}
                  margin={{ top: 8, right: 16, left: -6, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis
                    dataKey="level"
                    stroke="#64748b"
                    tick={{ fill: '#cbd5e1', fontSize: 12 }}
                  />
                  <YAxis
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(34,211,238,0.06)' }} />
                  <Bar
                    dataKey="vehicles"
                    name="Total Vehicles"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={68}
                  >
                    {summary.byCongestion.map((entry) => (
                      <Cell
                        key={entry.level}
                        fill={CONGESTION_COLORS[entry.level] || CONGESTION_COLORS.UNKNOWN}
                      />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          <div className="congestion-strip">
            {summary.byCongestion.map((item) => (
              <div key={item.level} className="congestion-pill">
                <div className="congestion-pill-top">
                  <CongestionBadge level={item.level} />
                  <span className="mono">{item.events} events</span>
                </div>
                <div className="congestion-pill-val">
                  {formatNumber(item.vehicles)} vehicles
                </div>
                <div className="congestion-pill-sub">
                  Avg speed: {item.avgSpeed !== null ? `${formatNumber(item.avgSpeed, 1)} km/h` : '—'}
                </div>
              </div>
            ))}
          </div>

          {showTable && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Location</th>
                    <th>Congestion</th>
                    <th>Events</th>
                    <th>Total Vehicles</th>
                    <th>Avg Vehicles / Event</th>
                    <th>Avg Speed</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.rawRows.map((row, idx) => (
                    <tr key={`${row.location}-${row.congestion_level}-${idx}`}>
                      <td style={{ fontWeight: 600 }}>{row.location || 'Unknown'}</td>
                      <td>
                        <CongestionBadge level={row.congestion_level} />
                      </td>
                      <td className="mono">{formatNumber(row.total_events)}</td>
                      <td className="mono">{formatNumber(row.total_vehicles)}</td>
                      <td className="mono">{formatNumber(row.avg_vehicles, 1)}</td>
                      <td className="mono">
                        {row.avg_speed !== null && row.avg_speed !== undefined
                          ? `${formatNumber(row.avg_speed, 1)} km/h`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default TrafficChart;
