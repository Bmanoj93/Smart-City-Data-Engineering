import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchAirQualityHistory,
  fetchAirQualityLive,
  fetchHealth,
  fetchPipelineStatus,
  fetchSensorMetadata,
  fetchTrafficLive,
  fetchWeatherHistory,
  fetchWeatherLive,
} from '../services/api';
import {
  computeAirQualitySummary,
  computeTrafficSummary,
  computeWeatherSummary,
} from '../utils/analytics';

const DEFAULT_INTERVAL_MS = Number(import.meta.env.VITE_REFRESH_INTERVAL_MS) || 60000;

/**
 * Fetches live Smart City endpoints, historical Silver trends, verified sensor
 * metadata, and live pipeline health independently with 60s auto-refresh.
 */
export function useSmartCityData(refreshIntervalMs = DEFAULT_INTERVAL_MS) {
  const [health, setHealth] = useState({ data: null, error: null, loading: true });
  const [traffic, setTraffic] = useState({ data: [], error: null, loading: true });
  const [weather, setWeather] = useState({ data: [], error: null, loading: true });
  const [airQuality, setAirQuality] = useState({ data: [], error: null, loading: true });
  const [weatherHistory, setWeatherHistory] = useState({ data: [], error: null, loading: true });
  const [airQualityHistory, setAirQualityHistory] = useState({ data: [], error: null, loading: true });
  const [pipelineStatus, setPipelineStatus] = useState({ data: null, error: null, loading: true });
  const [sensorMetadata, setSensorMetadata] = useState({ data: null, error: null, loading: false });

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [secondsToNextRefresh, setSecondsToNextRefresh] = useState(
    Math.round(refreshIntervalMs / 1000)
  );

  const abortRef = useRef(null);
  const isMountedRef = useRef(true);
  const loadedSensorIdRef = useRef(null);

  const loadAll = useCallback(async (isManualOrBackground = false) => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    if (isManualOrBackground) {
      setIsRefreshing(true);
    }

    const [
      healthRes,
      trafficRes,
      weatherRes,
      aqRes,
      weatherHistRes,
      aqHistRes,
      pipelineRes,
    ] = await Promise.allSettled([
      fetchHealth(controller.signal),
      fetchTrafficLive(controller.signal),
      fetchWeatherLive(controller.signal),
      fetchAirQualityLive(controller.signal),
      fetchWeatherHistory(controller.signal),
      fetchAirQualityHistory(controller.signal),
      fetchPipelineStatus(controller.signal),
    ]);

    if (!isMountedRef.current || controller.signal.aborted) return;

    setHealth(
      healthRes.status === 'fulfilled'
        ? { data: healthRes.value, error: null, loading: false }
        : { data: null, error: healthRes.reason?.message || 'Health check failed.', loading: false }
    );

    setTraffic(
      trafficRes.status === 'fulfilled'
        ? { data: trafficRes.value, error: null, loading: false }
        : { data: [], error: trafficRes.reason?.message || 'Traffic fetch failed.', loading: false }
    );

    setWeather(
      weatherRes.status === 'fulfilled'
        ? { data: weatherRes.value, error: null, loading: false }
        : { data: [], error: weatherRes.reason?.message || 'Weather fetch failed.', loading: false }
    );

    setAirQuality(
      aqRes.status === 'fulfilled'
        ? { data: aqRes.value, error: null, loading: false }
        : { data: [], error: aqRes.reason?.message || 'Air quality fetch failed.', loading: false }
    );

    setWeatherHistory(
      weatherHistRes.status === 'fulfilled'
        ? { data: weatherHistRes.value, error: null, loading: false }
        : {
            data: [],
            error: weatherHistRes.reason?.message || 'Weather history fetch failed.',
            loading: false,
          }
    );

    setAirQualityHistory(
      aqHistRes.status === 'fulfilled'
        ? { data: aqHistRes.value, error: null, loading: false }
        : {
            data: [],
            error: aqHistRes.reason?.message || 'Air quality history fetch failed.',
            loading: false,
          }
    );

    setPipelineStatus(
      pipelineRes.status === 'fulfilled'
        ? { data: pipelineRes.value, error: null, loading: false }
        : {
            data: null,
            error: pipelineRes.reason?.message || 'Pipeline status fetch failed.',
            loading: false,
          }
    );

    // Fetch verified OpenAQ sensor parameter/unit metadata once per sensor ID
    const firstSensorId =
      aqRes.status === 'fulfilled' ? aqRes.value?.[0]?.sensor_id : null;
    if (firstSensorId && loadedSensorIdRef.current !== firstSensorId) {
      setSensorMetadata({ data: null, error: null, loading: true });
      try {
        const meta = await fetchSensorMetadata(firstSensorId, controller.signal);
        if (isMountedRef.current && !controller.signal.aborted) {
          loadedSensorIdRef.current = firstSensorId;
          setSensorMetadata({ data: meta, error: null, loading: false });
        }
      } catch (err) {
        if (isMountedRef.current && !controller.signal.aborted) {
          setSensorMetadata({ data: null, error: err?.message, loading: false });
        }
      }
    }

    setLastUpdated(new Date());
    setIsRefreshing(false);
    setSecondsToNextRefresh(Math.round(refreshIntervalMs / 1000));
  }, [refreshIntervalMs]);

  useEffect(() => {
    isMountedRef.current = true;
    loadAll(false);

    const pollTimer = setInterval(() => {
      loadAll(true);
    }, refreshIntervalMs);

    const countdownTimer = setInterval(() => {
      setSecondsToNextRefresh((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => {
      isMountedRef.current = false;
      clearInterval(pollTimer);
      clearInterval(countdownTimer);
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [loadAll, refreshIntervalMs]);

  const refresh = useCallback(() => {
    loadAll(true);
  }, [loadAll]);

  const trafficSummary = useMemo(() => computeTrafficSummary(traffic.data), [traffic.data]);
  const weatherSummary = useMemo(() => computeWeatherSummary(weather.data), [weather.data]);
  const airQualitySummary = useMemo(
    () => computeAirQualitySummary(airQuality.data),
    [airQuality.data]
  );

  const backendOnline =
    health.data?.status?.toLowerCase() === 'healthy' && !health.error;

  return {
    health,
    traffic,
    weather,
    airQuality,
    weatherHistory,
    airQualityHistory,
    pipelineStatus,
    sensorMetadata,
    trafficSummary,
    weatherSummary,
    airQualitySummary,
    isRefreshing,
    backendOnline,
    lastUpdated,
    secondsToNextRefresh,
    refresh,
  };
}
