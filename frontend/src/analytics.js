// Отправка клиентских событий (лаб. №8, раздел 2.1). Сервер сохраняет их и пересылает в Amplitude.
import { api } from './api.js';

function sessionId() {
  let id = sessionStorage.getItem('ecotrack_session_id');
  if (!id) {
    id = `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('ecotrack_session_id', id);
  }
  return id;
}

export function track(event, props = {}) {
  // аналитика не должна ломать интерфейс — ошибки отправки игнорируем
  api.trackEvent(event, { session_id: sessionId(), platform: 'web', ...props }).catch(() => {});
}
