import React, { useMemo, useState } from 'react';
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
import { CloudSun, Droplets, Thermometer, Wind } from 'lucide-react';
import { formatNumber } from '../utils/analytics';
import Loading from './Loading';
import ErrorMessage from './ErrorMessage';

function formatAxisTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function WeatherTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="custom-tooltip">
      <div className="custom-tooltip-label">{label}</div>
      {payload.map((item) => (
        <div key={item.dataKey || item.name} className="custom-tooltip-row">
          <span style={{ color: item.color || '#94a3b8' }}>{item.name}</span>
          <strong>
            {formatNumber(item.value, 2)} {item.payload?.unit || item.unit || ''}
          </strong>
        </div>
      ))}
    </div>
  );
}

export function WeatherCard({ summary, history, loading, error, onRetry }) {
  const [chartMode, setChartMode] = useState('trends');

  const minTemp = summary?.minTemperature;
  const maxTemp = summary?.maxTemperature;
  const avgTemp = summary?.avgTemperature;

  const avgPercent =
    minTemp !== null && maxTemp !== null && avgTemp !== null && maxTemp > minTemp
      ? Math.min(100, Math.max(0, ((avgTemp - minTemp) / (maxTemp - minTemp)) * 100))
      : 50;

  const tempChartData =
    summary && !summary.isEmpty
      ? [
          { name: 'Min Temp', value: minTemp, unit: '°C', color: '#38bdf8' },
          { name: 'Avg Temp', value: avgTemp, unit: '°C', color: '#22d3ee' },
          { name: 'Max Temp', value: maxTemp, unit: '°C', color: '#f59e0b' },
        ]
      : [];

  const trendData = useMemo(() => {
    const rows = history?.data || [];
    return rows.map((r) => ({
      time: formatAxisTime(r.weather_timestamp),
      temperature: Number(r.temperature),
      humidity: Number(r.humidity),
      wind_speed: Number(r.wind_speed),
    }));
  }, [history]);

  const hasTrends = trendData.length >= 2;

  return (
    <section className="panel animate-in">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">
            <CloudSun size={18} />
            Weather Monitoring
          </h2>
          <p className="panel-subtitle">
            {summary?.city || 'Hyderabad'} live Gold summary & Silver historical trends
          </p>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Weather chart mode">
          <button
            type="button"
            className={`segment-btn ${chartMode === 'trends' ? 'active' : ''}`}
            onClick={() => setChartMode('trends')}
          >
            Trends
          </button>
          <button
            type="button"
            className={`segment-btn ${chartMode === 'range' ? 'active' : ''}`}
            onClick={() => setChartMode('range')}
          >
            Temp Range
          </button>
        </div>
      </div>

      {loading ? (
        <Loading label="Loading live weather observations..." />
      ) : error ? (
        <ErrorMessage
          title="Weather data unavailable"
          message={error}
          onRetry={onRetry}
        />
      ) : summary.isEmpty ? (
        <div className="empty-state">
          No weather records returned from <code>GET /weather-live</code>.
        </div>
      ) : (
        <>
          <div className="metric-tile-grid">
            <div className="metric-tile">
              <span className="metric-tile-label">
                <Thermometer size={14} style={{ color: '#22d3ee' }} />
                Avg Temperature
              </span>
              <span className="metric-tile-value">
                {formatNumber(avgTemp, 2)}°C
              </span>
              <span className="metric-tile-sub">
                Range {formatNumber(minTemp, 1)}° – {formatNumber(maxTemp, 1)}°C
              </span>
            </div>

            <div className="metric-tile">
              <span className="metric-tile-label">
                <Droplets size={14} style={{ color: '#60a5fa' }} />
                Avg Humidity
              </span>
              <span className="metric-tile-value">
                {formatNumber(summary.avgHumidity, 2)}%
              </span>
              <span className="metric-tile-sub">Relative humidity</span>
            </div>

            <div className="metric-tile">
              <span className="metric-tile-label">
                <Wind size={14} style={{ color: '#34d399' }} />
                Avg Wind Speed
              </span>
              <span className="metric-tile-value">
                {formatNumber(summary.avgWindSpeed, 2)}
              </span>
              <span className="metric-tile-sub">
                {formatNumber(summary.totalObservations)} observations
              </span>
            </div>
          </div>

          <div className="range-block">
            <div className="range-header">
              <span>Temperature Spread (Min → Avg → Max)</span>
              <span className="mono">{summary.city}</span>
            </div>
            <div className="range-track">
              <div className="range-fill" />
              <div
                className="range-marker"
                style={{ left: `${avgPercent}%` }}
                title={`Avg: ${formatNumber(avgTemp, 2)}°C`}
              />
            </div>
            <div className="range-labels">
              <span>Min: {formatNumber(minTemp, 1)}°C</span>
              <span style={{ color: '#67e8f9' }}>Avg: {formatNumber(avgTemp, 2)}°C</span>
              <span>Max: {formatNumber(maxTemp, 1)}°C</span>
            </div>
          </div>

          <div className="chart-container-sm" style={{ marginTop: 18 }}>
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'trends' && hasTrends ? (
                <LineChart
                  data={trendData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis
                    dataKey="time"
                    stroke="#64748b"
                    tick={{ fill: '#cbd5e1', fontSize: 12 }}
                  />
                  <YAxis stroke="#64748b" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip content={<WeatherTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11.5, color: '#94a3b8' }} />
                  <Line
                    type="monotone"
                    dataKey="temperature"
                    name="Temperature"
                    unit="°C"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    dot={{ r: 5, fill: '#040914', stroke: '#f59e0b', strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="humidity"
                    name="Humidity"
                    unit="%"
                    stroke="#60a5fa"
                    strokeWidth={2.5}
                    dot={{ r: 5, fill: '#040914', stroke: '#60a5fa', strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="wind_speed"
                    name="Wind Speed"
                    unit="km/h"
                    stroke="#34d399"
                    strokeWidth={2.5}
                    dot={{ r: 5, fill: '#040914', stroke: '#34d399', strokeWidth: 2 }}
                  />
                </LineChart>
              ) : (
                <BarChart
                  data={tempChartData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    tick={{ fill: '#cbd5e1', fontSize: 12 }}
                  />
                  <YAxis
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    unit="°C"
                  />
                  <Tooltip content={<WeatherTooltip />} cursor={{ fill: 'rgba(34,211,238,0.06)' }} />
                  <Bar dataKey="value" name="Temperature" radius={[8, 8, 0, 0]} maxBarSize={54}>
                    {tempChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
}

export default WeatherCard;
