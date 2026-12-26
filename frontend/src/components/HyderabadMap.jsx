import React, { useMemo } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { MapPin } from 'lucide-react';
import {
  CONGESTION_COLORS,
  HYDERABAD_CENTER,
  HYDERABAD_COORDINATES,
  formatNumber,
} from '../utils/analytics';
import Loading from './Loading';
import ErrorMessage from './ErrorMessage';

function createPinIcon(color) {
  return L.divIcon({
    className: 'custom-city-marker',
    html: `<div class="city-pin" style="--pin-color: ${color};"><div class="city-pin-inner"></div></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -14],
  });
}

function getBadgeClass(level) {
  const upper = String(level || '').toUpperCase();
  if (upper === 'LOW') return 'badge-low';
  if (upper === 'MEDIUM') return 'badge-medium';
  if (upper === 'HIGH') return 'badge-high';
  return 'badge-unknown';
}

export function HyderabadMap({ summary, loading, error, onRetry }) {
  // Always ensure the three Hyderabad monitoring zones appear on the map,
  // hydrated with live API metrics when available.
  const markers = useMemo(() => {
    const byName = new Map(
      (summary?.byLocation || []).map((loc) => [loc.location, loc])
    );

    return Object.entries(HYDERABAD_COORDINATES).map(([name, coords]) => {
      const stats = byName.get(name) || null;
      const level = stats?.dominantCongestion || 'UNKNOWN';
      return {
        name,
        coords,
        stats,
        level,
        color: CONGESTION_COLORS[level] || CONGESTION_COLORS.UNKNOWN,
      };
    });
  }, [summary]);

  return (
    <section className="panel animate-in">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">
            <MapPin size={18} />
            Hyderabad Monitoring Map
          </h2>
          <p className="panel-subtitle">
            Click Kukatpally, Ameerpet, or Gachibowli markers to inspect live congestion stats
          </p>
        </div>
      </div>

      {loading ? (
        <Loading label="Initializing Hyderabad map..." fullHeight />
      ) : error ? (
        <ErrorMessage
          title="Traffic markers unavailable"
          message={error}
          onRetry={onRetry}
        />
      ) : (
        <>
          <div className="map-wrapper">
            <MapContainer
              center={HYDERABAD_CENTER}
              zoom={12}
              scrollWheelZoom={true}
              style={{ width: '100%', height: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
              />

              {markers.map((marker) => (
                <Marker
                  key={marker.name}
                  position={marker.coords}
                  icon={createPinIcon(marker.color)}
                >
                  <Popup>
                    <div className="map-popup">
                      <div className="map-popup-header">
                        <span className="map-popup-title">{marker.name}</span>
                        <span className={`badge ${getBadgeClass(marker.level)}`}>
                          {marker.level}
                        </span>
                      </div>

                      {marker.stats ? (
                        <div className="map-popup-grid">
                          <div className="map-popup-stat">
                            <span>Vehicles</span>
                            <strong>{formatNumber(marker.stats.totalVehicles)}</strong>
                          </div>
                          <div className="map-popup-stat">
                            <span>Avg Speed</span>
                            <strong>
                              {marker.stats.avgSpeed !== null
                                ? `${formatNumber(marker.stats.avgSpeed, 1)} km/h`
                                : '—'}
                            </strong>
                          </div>
                          <div className="map-popup-stat">
                            <span>Events</span>
                            <strong>{formatNumber(marker.stats.totalEvents)}</strong>
                          </div>
                          <div className="map-popup-stat">
                            <span>Peak Level</span>
                            <strong>{marker.stats.highestCongestion}</strong>
                          </div>
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: '#94a3b8' }}>
                          No live traffic records returned for this zone.
                        </div>
                      )}
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>

          <div className="map-legend">
            <span className="legend-item">
              <span className="legend-dot" style={{ background: CONGESTION_COLORS.LOW }} />
              Low Congestion
            </span>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: CONGESTION_COLORS.MEDIUM }} />
              Medium Congestion
            </span>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: CONGESTION_COLORS.HIGH }} />
              High Congestion
            </span>
            <span className="legend-item">
              <span className="legend-dot" style={{ background: CONGESTION_COLORS.UNKNOWN }} />
              No Data
            </span>
          </div>
        </>
      )}
    </section>
  );
}

export default HyderabadMap;
