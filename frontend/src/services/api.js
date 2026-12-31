import axios from 'axios';

/**
 * Reusable Axios client configured solely from public Vite environment variables.
 * No tokens, credentials, or Databricks secrets are ever stored in the frontend.
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://smart-city-data-engineering.onrender.com';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    Accept: 'application/json',
  },
});

/**
 * Converts Axios or backend-shaped errors into concise, user-facing messages.
 */
export function normalizeApiError(error, endpointLabel = 'API') {
  if (!error) return `${endpointLabel} request failed.`;

  if (error.code === 'ECONNABORTED') {
    return `${endpointLabel} request timed out. The Databricks SQL Warehouse may be waking up.`;
  }

  if (error.response) {
    const status = error.response.status;
    const detail =
      error.response.data?.error ||
      error.response.data?.detail ||
      error.response.statusText;
    return `${endpointLabel} returned HTTP ${status}${detail ? `: ${detail}` : ''}`;
  }

  if (error.request) {
    return `Cannot reach ${endpointLabel}. Verify that FastAPI is running at http://127.0.0.1:8000.`;
  }

  return error.message || `${endpointLabel} returned an unexpected error.`;
}

/**
 * FastAPI returns HTTP 200 with `{ status: "failed", error: "..." }` when a
 * Databricks query fails. Detect and surface that as a proper Error.
 */
function assertArrayPayload(data, endpointLabel) {
  if (data && !Array.isArray(data) && data.status === 'failed') {
    throw new Error(
      `${endpointLabel} query failed: ${data.error || 'Unknown backend error.'}`
    );
  }

  if (!Array.isArray(data)) {
    throw new Error(
      `${endpointLabel} returned an unexpected response format (expected a JSON array).`
    );
  }

  return data;
}

export async function fetchHealth(signal) {
  try {
    const { data } = await apiClient.get('/health', { signal });
    return data;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Health check'));
  }
}

export async function fetchTrafficLive(signal) {
  try {
    const { data } = await apiClient.get('/traffic-live', { signal });
    return assertArrayPayload(data, 'Traffic Live');
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Traffic Live'));
  }
}

export async function fetchWeatherLive(signal) {
  try {
    const { data } = await apiClient.get('/weather-live', { signal });
    return assertArrayPayload(data, 'Weather Live');
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Weather Live'));
  }
}

export async function fetchAirQualityLive(signal) {
  try {
    const { data } = await apiClient.get('/air-quality-live', { signal });
    return assertArrayPayload(data, 'Air Quality Live');
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Air Quality Live'));
  }
}

export async function fetchWeatherHistory(signal) {
  try {
    const { data } = await apiClient.get('/weather-history', { signal });
    return assertArrayPayload(data, 'Weather History');
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Weather History'));
  }
}

export async function fetchAirQualityHistory(signal) {
  try {
    const { data } = await apiClient.get('/air-quality-history', { signal });
    return assertArrayPayload(data, 'Air Quality History');
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Air Quality History'));
  }
}

export async function fetchSensorMetadata(sensorId, signal) {
  try {
    const { data } = await apiClient.get(`/sensor-metadata/${sensorId}`, { signal });
    return data;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Sensor Metadata'));
  }
}

export async function fetchPipelineStatus(signal) {
  try {
    const { data } = await apiClient.get('/pipeline-status', { signal });
    if (!data || typeof data !== 'object' || !data.services) {
      throw new Error('Pipeline Status returned an unexpected response format.');
    }
    return data;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Pipeline Status'));
  }
}

export async function fetchLatestPipelineRun(signal) {
  try {
    const { data } = await apiClient.get('/pipeline/runs/latest', { signal });
    return data;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Latest Pipeline Run'));
  }
}

export async function fetchPipelineRuns(limit = 10, signal) {
  try {
    const { data } = await apiClient.get('/pipeline/runs', {
      params: { limit },
      signal,
    });
    return data;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw new Error(normalizeApiError(error, 'Pipeline Run History'));
  }
}

let authToken = null;

export function setAuthToken(token) {
  authToken = token || null;
}

function getAuthHeaders() {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

export async function registerRequest(fullName, email, password) {
  try {
    const { data } = await apiClient.post('/auth/register', {
      full_name: fullName,
      email,
      password,
    });
    return data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(detail || normalizeApiError(error, 'Request Access'));
  }
}

export async function loginRequest(username, password) {
  try {
    const { data } = await apiClient.post('/auth/login', { username, password });
    return data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    if (error.response?.status === 401) {
      throw new Error(detail || 'Invalid username or password.');
    }
    if (error.response?.status === 403) {
      throw new Error(detail || 'Account is pending approval or has been revoked.');
    }
    throw new Error(normalizeApiError(error, 'Sign In'));
  }
}

export async function fetchCurrentUser(signal) {
  try {
    const { data } = await apiClient.get('/auth/me', {
      signal,
      headers: getAuthHeaders(),
    });
    return data?.user || null;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    const err = new Error(error.response?.data?.detail || 'Session expired.');
    err.status = error.response?.status;
    throw err;
  }
}

export async function triggerPipeline() {
  try {
    const { data } = await apiClient.post(
      '/pipeline/trigger',
      {},
      { headers: getAuthHeaders() }
    );
    return data;
  } catch (error) {
    if (error.response?.status === 401) {
      const err = new Error('Please sign in with an approved account to run the pipeline.');
      err.status = 401;
      throw err;
    }
    if (error.response?.status === 403) {
      const err = new Error(
        'Only the project owner and the explicitly authorized pipeline operator can trigger the pipeline.'
      );
      err.status = 403;
      throw err;
    }
    if (error.response?.status === 409) {
      const msg =
        error.response.data?.detail?.message ||
        'A pipeline run is already in progress.';
      throw new Error(msg);
    }
    throw new Error(normalizeApiError(error, 'Run Pipeline'));
  }
}

export async function fetchUsers() {
  try {
    const { data } = await apiClient.get('/admin/users', { headers: getAuthHeaders() });
    return data?.users || [];
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(detail || normalizeApiError(error, 'Load Users'));
  }
}

export async function createUser(email, temporaryPassword, fullName = '') {
  try {
    const { data } = await apiClient.post(
      '/admin/users',
      { email, temporary_password: temporaryPassword, full_name: fullName },
      { headers: getAuthHeaders() }
    );
    return data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(detail || normalizeApiError(error, 'Create User'));
  }
}

export async function approveUser(userId) {
  try {
    const { data } = await apiClient.post(
      `/admin/users/${userId}/approve`,
      {},
      { headers: getAuthHeaders() }
    );
    return data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(detail || normalizeApiError(error, 'Approve User'));
  }
}

export async function rejectUser(userId) {
  try {
    const { data } = await apiClient.post(
      `/admin/users/${userId}/reject`,
      {},
      { headers: getAuthHeaders() }
    );
    return data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(detail || normalizeApiError(error, 'Reject User'));
  }
}

export async function updatePipelineAccess(userId, enabled) {
  try {
    const { data } = await apiClient.patch(
      `/admin/users/${userId}/pipeline-access`,
      { can_trigger_pipeline: enabled },
      { headers: getAuthHeaders() }
    );
    return data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(detail || normalizeApiError(error, 'Update Pipeline Access'));
  }
}

export async function updateUserStatus(userId, isApproved) {
  try {
    const { data } = await apiClient.patch(
      `/admin/users/${userId}/status`,
      { is_approved: isApproved },
      { headers: getAuthHeaders() }
    );
    return data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(detail || normalizeApiError(error, 'Update User Status'));
  }
}

export async function resetUserPassword(userId, temporaryPassword) {
  try {
    const { data } = await apiClient.post(
      `/admin/users/${userId}/reset-password`,
      { temporary_password: temporaryPassword },
      { headers: getAuthHeaders() }
    );
    return data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(detail || normalizeApiError(error, 'Reset Password'));
  }
}

export { API_BASE_URL };
