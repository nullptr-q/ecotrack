const API_BASE = 'http://localhost:4000/api';

function getToken() {
  return localStorage.getItem('ecotrack_token');
}
function setToken(token) {
  localStorage.setItem('ecotrack_token', token);
}
function clearToken() {
  localStorage.removeItem('ecotrack_token');
}
function isLoggedIn() {
  return !!getToken();
}

// Единая обёртка над fetch: сама обрабатывает офлайн/ошибку сети (экран 4 из CustDev)
async function apiRequest(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (networkError) {
    // Сервер недоступен / нет интернета — явный статус вместо технической ошибки
    const err = new Error('offline');
    err.offline = true;
    throw err;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || 'Что-то пошло не так');
    err.status = response.status;
    throw err;
  }
  return data;
}

// Показать/спрятать баннер офлайн-режима на любой странице (должен быть элемент #offline-banner)
function showOfflineBanner(message) {
  const el = document.getElementById('offline-banner');
  if (!el) return;
  el.textContent = message || 'Нет связи с сервером. Данные можно ввести вручную — они сохранятся при следующей синхронизации.';
  el.classList.add('show', 'error');
}
function hideOfflineBanner() {
  const el = document.getElementById('offline-banner');
  if (!el) return;
  el.classList.remove('show', 'error');
}

function requireAuthOrRedirect() {
  if (!isLoggedIn()) window.location.href = 'index.html';
}
