import React, { useState } from 'react';
import { Car, Gauge, Thermometer, Wind } from 'lucide-react';
import { useSmartCityData } from './hooks/useSmartCityData';
import { formatNumber } from './utils/analytics';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import KPICard from './components/KPICard';
import TrafficChart from './components/TrafficChart';
import WeatherCard from './components/WeatherCard';
import AirQualityCard from './components/AirQualityCard';
import HyderabadMap from './components/HyderabadMap';
import PipelineStatus from './components/PipelineStatus';
import UserManagement from './components/UserManagement';
import { AuthProvider } from './context/AuthContext';
import LoginModal from './components/LoginModal';
import ErrorMessage from './components/ErrorMessage';

export function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const {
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
  } = useSmartCityData();

  const aqVerified = sensorMetadata?.data?.status === 'verified';
  const aqUnit = aqVerified ? sensorMetadata.data.units : 'raw';
  const aqLabel = aqVerified
    ? `Air Quality (${sensorMetadata.data.display_name || sensorMetadata.data.parameter})`
    : 'Air Quality Sensor Value';

  const kpiCards = (
    <section className="kpi-grid" aria-label="Key Performance Indicators">
      <KPICard
        label="Total Vehicles"
        value={
          traffic.error || trafficSummary.isEmpty
            ? '—'
            : formatNumber(trafficSummary.totalVehicles)
        }
        unit="vehicles"
        icon={Car}
        footerLeft={
          traffic.error
            ? 'Traffic endpoint error'
            : `${formatNumber(trafficSummary.totalEvents)} events • ${trafficSummary.locationsCount} zones`
        }
        footerTag={
          trafficSummary.dominantCongestion !== 'UNKNOWN'
            ? trafficSummary.dominantCongestion
            : 'N/A'
        }
        accentColor="#22d3ee"
        iconBg="rgba(34, 211, 238, 0.13)"
        iconBorder="rgba(34, 211, 238, 0.3)"
        glowColor="rgba(34, 211, 238, 0.18)"
        loading={traffic.loading}
      />

      <KPICard
        label="Average Traffic Speed"
        value={
          traffic.error || trafficSummary.avgSpeed === null
            ? '—'
            : formatNumber(trafficSummary.avgSpeed, 1)
        }
        unit="km/h"
        icon={Gauge}
        footerLeft={
          traffic.error ? 'Traffic endpoint error' : 'Event-weighted corridor avg'
        }
        footerTag="LIVE"
        accentColor="#60a5fa"
        iconBg="rgba(59, 130, 246, 0.14)"
        iconBorder="rgba(96, 165, 250, 0.32)"
        glowColor="rgba(59, 130, 246, 0.2)"
        loading={traffic.loading}
      />

      <KPICard
        label="Average Temperature"
        value={
          weather.error || weatherSummary.avgTemperature === null
            ? '—'
            : formatNumber(weatherSummary.avgTemperature, 2)
        }
        unit="°C"
        icon={Thermometer}
        footerLeft={
          weather.error
            ? 'Weather endpoint error'
            : `Humidity ${formatNumber(weatherSummary.avgHumidity, 1)}%`
        }
        footerTag={`${formatNumber(weatherSummary.totalObservations)} obs`}
        accentColor="#f59e0b"
        iconBg="rgba(245, 158, 11, 0.13)"
        iconBorder="rgba(245, 158, 11, 0.3)"
        glowColor="rgba(245, 158, 11, 0.16)"
        loading={weather.loading}
      />

      <KPICard
        label={aqLabel}
        value={
          airQuality.error || airQualitySummary.avgValue === null
            ? '—'
            : formatNumber(airQualitySummary.avgValue, 2)
        }
        unit={aqUnit}
        icon={Wind}
        footerLeft={
          airQuality.error
            ? 'Air quality endpoint error'
            : `${formatNumber(airQualitySummary.totalMeasurements)} measurement${airQualitySummary.totalMeasurements === 1 ? '' : 's'} • not AQI`
        }
        footerTag={aqVerified ? 'OPENAQ' : 'SENSOR'}
        accentColor="#a78bfa"
        iconBg="rgba(167, 139, 250, 0.14)"
        iconBorder="rgba(167, 139, 250, 0.32)"
        glowColor="rgba(139, 92, 246, 0.18)"
        loading={airQuality.loading}
      />
    </section>
  );

  return (
    <AuthProvider>
      <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        backendOnline={backendOnline}
        trafficLocationsCount={trafficSummary.locationsCount}
      />

      <div className="main-area">
        <Header
          activeTab={activeTab}
          backendOnline={backendOnline}
          healthLoading={health.loading}
          lastUpdated={lastUpdated}
          secondsToNextRefresh={secondsToNextRefresh}
          isRefreshing={isRefreshing}
          onRefresh={refresh}
          onOpenMenu={() => setSidebarOpen(true)}
        />

        <main className="content-container">
          {!health.loading && health.error && (
            <ErrorMessage
              title="FastAPI backend unreachable"
              message={health.error}
              onRetry={refresh}
            />
          )}

          {activeTab === 'overview' && (
            <>
              {kpiCards}

              <div className="grid-2-uneven">
                <TrafficChart
                  summary={trafficSummary}
                  loading={traffic.loading}
                  error={traffic.error}
                  onRetry={refresh}
                  showTable={true}
                />
                <HyderabadMap
                  summary={trafficSummary}
                  loading={traffic.loading}
                  error={traffic.error}
                  onRetry={refresh}
                />
              </div>

              <div className="grid-2">
                <WeatherCard
                  summary={weatherSummary}
                  history={weatherHistory}
                  loading={weather.loading}
                  error={weather.error}
                  onRetry={refresh}
                />
                <AirQualityCard
                  summary={airQualitySummary}
                  history={airQualityHistory}
                  sensorMetadata={sensorMetadata}
                  loading={airQuality.loading}
                  error={airQuality.error}
                  onRetry={refresh}
                />
              </div>

              <PipelineStatus
                pipelineStatus={pipelineStatus}
                backendOnline={backendOnline}
                healthError={health.error}
                healthLoading={health.loading}
                onRetry={refresh}
                onPipelineComplete={refresh}
              />
            </>
          )}

          {activeTab === 'traffic' && (
            <>
              {kpiCards}
              <TrafficChart
                summary={trafficSummary}
                loading={traffic.loading}
                error={traffic.error}
                onRetry={refresh}
                showTable={true}
              />
              <HyderabadMap
                summary={trafficSummary}
                loading={traffic.loading}
                error={traffic.error}
                onRetry={refresh}
              />
            </>
          )}

          {activeTab === 'weather' && (
            <WeatherCard
              summary={weatherSummary}
              history={weatherHistory}
              loading={weather.loading}
              error={weather.error}
              onRetry={refresh}
            />
          )}

          {activeTab === 'air-quality' && (
            <AirQualityCard
              summary={airQualitySummary}
              history={airQualityHistory}
              sensorMetadata={sensorMetadata}
              loading={airQuality.loading}
              error={airQuality.error}
              onRetry={refresh}
            />
          )}

          {activeTab === 'pipeline' && (
            <PipelineStatus
              pipelineStatus={pipelineStatus}
              backendOnline={backendOnline}
              healthError={health.error}
              healthLoading={health.loading}
              onRetry={refresh}
              onPipelineComplete={refresh}
            />
          )}

          {activeTab === 'users' && <UserManagement />}
        </main>
      </div>
      <LoginModal />
    </div>
    </AuthProvider>
  );
}

export default App;
