const BASE_URL = import.meta.env.VITE_API_URL || 'https://ecotrack-backend-q6b7.onrender.com/api';

// Анонимный идентификатор устройства — связывает события до и после входа (для воронки)
export function getDeviceId() {
  let id = localStorage.getItem('ecotrack_device_id');
  if (!id) {
    id = (crypto.randomUUID && crypto.randomUUID()) || `d-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem('ecotrack_device_id', id);
  }
  return id;
}

function getToken() {
  return localStorage.getItem('ecotrack_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('ecotrack_token', token);
  else localStorage.removeItem('ecotrack_token');
}

async function request(path, { method = 'GET', body, auth = true, keepalive = false } = {}) {
  const headers = { 'Content-Type': 'application/json', 'X-Device-Id': getDeviceId() };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      keepalive
    });
  } catch (networkErr) {
    // Сервер недоступен — сигнал для экрана "офлайн"
    const err = new Error('network');
    err.isNetworkError = true;
    throw err;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Ошибка запроса');
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  register: (payload) => request('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload, auth: false }),
  me: () => request('/auth/me'),
  updateSettings: (payload) => request('/auth/settings', { method: 'PATCH', body: payload }),
  addActivity: (payload) => request('/activities', { method: 'POST', body: payload }),
  listActivities: () => request('/activities'),
  getFootprint: () => request('/footprint'),
  getAchievements: () => request('/achievements'),
  completeRecommendation: (id) => request(`/footprint/recommendations/${encodeURIComponent(id)}/complete`, { method: 'POST' }),
  sendFeedback: (payload) => request('/feedback', { method: 'POST', body: payload }),
  answeredSurveys: () => request('/feedback/answered'),
  trackEvent: (event, props) => request('/events', { method: 'POST', body: { event, props }, keepalive: true })
};
