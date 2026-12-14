// Трекинг поведенческих событий (лаб. №8, раздел 2.1).
// Каждое событие пишется в таблицу events (по ней считаются метрики в /api/metrics/*)
// и, если задан AMPLITUDE_API_KEY, дублируется в Amplitude через HTTP API v2.

const db = require('./db/db');

// Каталог событий: имя -> откуда отправляется
const EVENT_CATALOG = {
  app_open: 'client',
  onboarding_completed: 'server',
  footprint_calculated: 'server',
  recommendation_viewed: 'client',
  recommendation_clicked: 'client',
  recommendation_completed: 'server',
  challenge_joined: 'client', // челленджей пока нет в продукте
  badge_earned: 'server',
  partner_offer_viewed: 'client', // партнёрской витрины пока нет
  partner_offer_redeemed: 'server', // параметр revenue_rub — доход EcoTrack (для ARPU/ARPPU/LTV)
  push_opened: 'client', // push-уведомлений пока нет
  push_unsubscribed: 'client',
  survey_answered: 'server'
};

const CLIENT_EVENTS = Object.keys(EVENT_CATALOG).filter((e) => EVENT_CATALOG[e] === 'client');

const insertEvent = db.prepare(
  'INSERT INTO events (user_id, device_id, event_type, props) VALUES (?, ?, ?, ?)'
);

function sendToAmplitude(event) {
  const apiKey = process.env.AMPLITUDE_API_KEY;
  if (!apiKey || process.env.NODE_ENV === 'test') return;
  const body = {
    api_key: apiKey,
    events: [
      {
        // Amplitude требует user_id длиной от 5 символов
        user_id: event.userId ? `ecotrack-user-${event.userId}` : undefined,
        device_id: event.deviceId || undefined,
        event_type: event.type,
        event_properties: event.props,
        time: Date.now(),
        platform: event.props.platform || 'web'
      }
    ]
  };
  fetch(process.env.AMPLITUDE_ENDPOINT || 'https://api2.amplitude.com/2/httpapi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).catch((e) => console.warn('Amplitude недоступен:', e.message));
}

/**
 * Записать событие.
 * @param {string} type имя из EVENT_CATALOG
 * @param {{userId?: number, deviceId?: string, props?: object}} opts
 */
function track(type, { userId = null, deviceId = null, props = {} } = {}) {
  if (!EVENT_CATALOG[type]) throw new Error('Неизвестное событие: ' + type);
  insertEvent.run(userId, deviceId, type, JSON.stringify(props));
  sendToAmplitude({ type, userId, deviceId, props });
}

module.exports = { track, EVENT_CATALOG, CLIENT_EVENTS };
