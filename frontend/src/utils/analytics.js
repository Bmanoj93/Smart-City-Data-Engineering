/**
 * Analytics aggregation utilities for Smart City live API payloads.
 * All metrics are derived strictly from records returned by FastAPI.
 */

export const HYDERABAD_CENTER = [17.456, 78.405];

/**
 * Geographic coordinates for Hyderabad traffic monitoring zones.
 * Used only for map marker placement.
 */
export const HYDERABAD_COORDINATES = {
  Kukatpally: [17.4948, 78.3996],
  Ameerpet: [17.4375, 78.4482],
  Gachibowli: [17.4401, 78.3489],
};

const CONGESTION_ORDER = { LOW: 1, MEDIUM: 2, HIGH: 3 };

export const CONGESTION_COLORS = {
  LOW: '#10b981',
  MEDIUM: '#f59e0b',
  HIGH: '#ef4444',
  UNKNOWN: '#64748b',
};

export function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function round(value, decimals = 2) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function formatNumber(value, decimals = 0) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '—';
  }
  return Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatTimestamp(date) {
  if (!date) return 'Not yet synced';
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

/**
 * Aggregates rows returned by GET /traffic-live into KPIs, per-location
 * summaries, and congestion-level distributions.
 */
export function computeTrafficSummary(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      isEmpty: true,
      totalVehicles: 0,
      totalEvents: 0,
      avgSpeed: null,
      locationsCount: 0,
      byLocation: [],
      byCongestion: [
        { level: 'LOW', events: 0, vehicles: 0, avgSpeed: null },
        { level: 'MEDIUM', events: 0, vehicles: 0, avgSpeed: null },
        { level: 'HIGH', events: 0, vehicles: 0, avgSpeed: null },
      ],
      dominantCongestion: 'UNKNOWN',
      rawRows: [],
    };
  }

  let totalVehicles = 0;
  let totalEvents = 0;
  let weightedSpeedSum = 0;
  let speedWeight = 0;

  const locationMap = new Map();
  const congestionMap = new Map([
    ['LOW', { level: 'LOW', events: 0, vehicles: 0, speedWeightedSum: 0, speedWeight: 0 }],
    ['MEDIUM', { level: 'MEDIUM', events: 0, vehicles: 0, speedWeightedSum: 0, speedWeight: 0 }],
    ['HIGH', { level: 'HIGH', events: 0, vehicles: 0, speedWeightedSum: 0, speedWeight: 0 }],
  ]);

  rows.forEach((row) => {
    const location = row.location || 'Unknown';
    const city = row.city || 'Hyderabad';
    const level = String(row.congestion_level || 'UNKNOWN').toUpperCase();
    const events = toNumber(row.total_events, 0);
    const vehicles = toNumber(row.total_vehicles, 0);
    const speed = row.avg_speed !== null && row.avg_speed !== undefined ? Number(row.avg_speed) : null;
    const weight = events > 0 ? events : 1;

    totalVehicles += vehicles;
    totalEvents += events;

    if (Number.isFinite(speed)) {
      weightedSpeedSum += speed * weight;
      speedWeight += weight;
    }

    // Aggregate per location
    if (!locationMap.has(location)) {
      locationMap.set(location, {
        location,
        city,
        totalVehicles: 0,
        totalEvents: 0,
        speedWeightedSum: 0,
        speedWeight: 0,
        congestionEvents: { LOW: 0, MEDIUM: 0, HIGH: 0 },
        congestionVehicles: { LOW: 0, MEDIUM: 0, HIGH: 0 },
        highestRank: 0,
        highestCongestion: 'LOW',
        coordinates: HYDERABAD_COORDINATES[location] || null,
      });
    }

    const locEntry = locationMap.get(location);
    locEntry.totalVehicles += vehicles;
    locEntry.totalEvents += events;
    if (Number.isFinite(speed)) {
      locEntry.speedWeightedSum += speed * weight;
      locEntry.speedWeight += weight;
    }
    if (level in locEntry.congestionEvents) {
      locEntry.congestionEvents[level] += events;
      locEntry.congestionVehicles[level] += vehicles;
    }
    const rank = CONGESTION_ORDER[level] || 0;
    if (rank > locEntry.highestRank) {
      locEntry.highestRank = rank;
      locEntry.highestCongestion = level;
    }

    // Aggregate per congestion level
    if (!congestionMap.has(level)) {
      congestionMap.set(level, {
        level,
        events: 0,
        vehicles: 0,
        speedWeightedSum: 0,
        speedWeight: 0,
      });
    }
    const cEntry = congestionMap.get(level);
    cEntry.events += events;
    cEntry.vehicles += vehicles;
    if (Number.isFinite(speed)) {
      cEntry.speedWeightedSum += speed * weight;
      cEntry.speedWeight += weight;
    }
  });

  const byLocation = Array.from(locationMap.values())
    .map((entry) => {
      // Determine dominant congestion level by vehicle volume
      const dominantCongestion = ['HIGH', 'MEDIUM', 'LOW'].reduce((best, curr) => {
        if (entry.congestionVehicles[curr] > entry.congestionVehicles[best]) {
          return curr;
        }
        return best;
      }, 'LOW');

      const avgVehicles = entry.totalEvents > 0 ? round(entry.totalVehicles / entry.totalEvents, 1) : 0;
      const avgSpeed = entry.speedWeight > 0 ? round(entry.speedWeightedSum / entry.speedWeight, 1) : null;

      return {
        location: entry.location,
        city: entry.city,
        totalVehicles: entry.totalVehicles,
        totalEvents: entry.totalEvents,
        avgVehicles,
        avgSpeed,
        lowEvents: entry.congestionEvents.LOW,
        mediumEvents: entry.congestionEvents.MEDIUM,
        highEvents: entry.congestionEvents.HIGH,
        lowVehicles: entry.congestionVehicles.LOW,
        mediumVehicles: entry.congestionVehicles.MEDIUM,
        highVehicles: entry.congestionVehicles.HIGH,
        dominantCongestion,
        highestCongestion: entry.highestCongestion,
        coordinates: entry.coordinates,
      };
    })
    .sort((a, b) => b.totalVehicles - a.totalVehicles);

  const byCongestion = ['LOW', 'MEDIUM', 'HIGH']
    .map((level) => congestionMap.get(level))
    .filter(Boolean)
    .map((entry) => ({
      level: entry.level,
      events: entry.events,
      vehicles: entry.vehicles,
      avgSpeed: entry.speedWeight > 0 ? round(entry.speedWeightedSum / entry.speedWeight, 1) : null,
    }));

  const dominantCongestion = byCongestion.reduce(
    (best, curr) => (curr.vehicles > best.vehicles ? curr : best),
    byCongestion[0]
  )?.level || 'UNKNOWN';

  return {
    isEmpty: false,
    totalVehicles,
    totalEvents,
    avgSpeed: speedWeight > 0 ? round(weightedSpeedSum / speedWeight, 1) : null,
    locationsCount: byLocation.length,
    byLocation,
    byCongestion,
    dominantCongestion,
    rawRows: rows,
  };
}

/**
 * Aggregates rows returned by GET /weather-live.
 */
export function computeWeatherSummary(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      isEmpty: true,
      city: 'Hyderabad',
      totalObservations: 0,
      avgTemperature: null,
      maxTemperature: null,
      minTemperature: null,
      avgHumidity: null,
      avgWindSpeed: null,
      rawRows: [],
    };
  }

  let totalObs = 0;
  let tempWeighted = 0;
  let humidityWeighted = 0;
  let windWeighted = 0;
  let maxTemp = -Infinity;
  let minTemp = Infinity;
  let weightSum = 0;

  rows.forEach((row) => {
    const obs = toNumber(row.total_observations, 0);
    const weight = obs > 0 ? obs : 1;
    totalObs += obs;
    weightSum += weight;

    if (Number.isFinite(Number(row.avg_temperature))) {
      tempWeighted += Number(row.avg_temperature) * weight;
    }
    if (Number.isFinite(Number(row.avg_humidity))) {
      humidityWeighted += Number(row.avg_humidity) * weight;
    }
    if (Number.isFinite(Number(row.avg_wind_speed))) {
      windWeighted += Number(row.avg_wind_speed) * weight;
    }
    if (Number.isFinite(Number(row.max_temperature))) {
      maxTemp = Math.max(maxTemp, Number(row.max_temperature));
    }
    if (Number.isFinite(Number(row.min_temperature))) {
      minTemp = Math.min(minTemp, Number(row.min_temperature));
    }
  });

  return {
    isEmpty: false,
    city: rows[0]?.city || 'Hyderabad',
    totalObservations: totalObs,
    avgTemperature: weightSum > 0 ? round(tempWeighted / weightSum, 2) : null,
    maxTemperature: Number.isFinite(maxTemp) ? round(maxTemp, 2) : null,
    minTemperature: Number.isFinite(minTemp) ? round(minTemp, 2) : null,
    avgHumidity: weightSum > 0 ? round(humidityWeighted / weightSum, 2) : null,
    avgWindSpeed: weightSum > 0 ? round(windWeighted / weightSum, 2) : null,
    rawRows: rows,
  };
}

/**
 * Aggregates rows returned by GET /air-quality-live.
 * Values are reported strictly as sensor measurements (not AQI).
 */
export function computeAirQualitySummary(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      isEmpty: true,
      totalMeasurements: 0,
      sensorCount: 0,
      avgValue: null,
      maxValue: null,
      minValue: null,
      sensors: [],
      rawRows: [],
    };
  }

  let totalMeasurements = 0;
  let valueWeighted = 0;
  let weightSum = 0;
  let maxValue = -Infinity;
  let minValue = Infinity;

  rows.forEach((row) => {
    const count = toNumber(row.total_measurements, 0);
    const weight = count > 0 ? count : 1;
    totalMeasurements += count;
    weightSum += weight;

    if (Number.isFinite(Number(row.avg_value))) {
      valueWeighted += Number(row.avg_value) * weight;
    }
    if (Number.isFinite(Number(row.max_value))) {
      maxValue = Math.max(maxValue, Number(row.max_value));
    }
    if (Number.isFinite(Number(row.min_value))) {
      minValue = Math.min(minValue, Number(row.min_value));
    }
  });

  const sensors = rows.map((row) => ({
    locationId: row.location_id,
    sensorId: row.sensor_id,
    totalMeasurements: toNumber(row.total_measurements, 0),
    avgValue: Number.isFinite(Number(row.avg_value)) ? round(Number(row.avg_value), 2) : null,
    maxValue: Number.isFinite(Number(row.max_value)) ? round(Number(row.max_value), 2) : null,
    minValue: Number.isFinite(Number(row.min_value)) ? round(Number(row.min_value), 2) : null,
  }));

  return {
    isEmpty: false,
    totalMeasurements,
    sensorCount: rows.length,
    avgValue: weightSum > 0 ? round(valueWeighted / weightSum, 2) : null,
    maxValue: Number.isFinite(maxValue) ? round(maxValue, 2) : null,
    minValue: Number.isFinite(minValue) ? round(minValue, 2) : null,
    sensors,
    rawRows: rows,
  };
}
