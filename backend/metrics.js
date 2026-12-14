// Метрики EcoTrack.
// 1) Технические (Prometheus, GET /api/metrics): запросы, ошибки, время ответа, ресурсы процесса.
// 2) Продуктовые (JSON, GET /api/metrics/summary, /retention, /funnel, /quality, /ab-test) — см. productMetrics.js
// Описание всех метрик и целевых значений — в METRICS.md.

const client = require('prom-client');
const db = require('./db/db');
const product = require('./productMetrics');

const register = new client.Registry();
register.setDefaultLabels({ service: 'ecotrack-backend' });
// CPU, память, event loop lag, GC и т. п.
client.collectDefaultMetrics({ register, prefix: 'ecotrack_' });

// ---------- Технические метрики ----------

const httpRequestsTotal = new client.Counter({
  name: 'ecotrack_http_requests_total',
  help: 'Количество HTTP-запросов',
  labelNames: ['method', 'route', 'status'],
  registers: [register]
});

const httpRequestDuration = new client.Histogram({
  name: 'ecotrack_http_request_duration_seconds',
  help: 'Время обработки HTTP-запроса, сек',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register]
});

const httpErrorsTotal = new client.Counter({
  name: 'ecotrack_http_errors_total',
  help: 'Ответы сервера с кодом 5xx (необработанные ошибки)',
  labelNames: ['route'],
  registers: [register]
});

// ---------- Продуктовые события (считаются в момент события) ----------

const registrationsTotal = new client.Counter({
  name: 'ecotrack_registrations_total',
  help: 'Регистрации пользователей с момента запуска сервера',
  registers: [register]
});

const loginsTotal = new client.Counter({
  name: 'ecotrack_logins_total',
  help: 'Попытки входа',
  labelNames: ['result'], // success | failure
  registers: [register]
});

const activitiesCreatedTotal = new client.Counter({
  name: 'ecotrack_activities_created_total',
  help: 'Добавленные активности',
  labelNames: ['category', 'source'], // source: manual | auto
  registers: [register]
});

const co2LoggedKgTotal = new client.Counter({
  name: 'ecotrack_co2_logged_kg_total',
  help: 'Сумма CO2 (кг) во всех добавленных активностях',
  labelNames: ['category'],
  registers: [register]
});

const achievementsEarnedTotal = new client.Counter({
  name: 'ecotrack_achievements_earned_total',
  help: 'Выданные достижения',
  labelNames: ['code'],
  registers: [register]
});

const gamificationToggles = new client.Counter({
  name: 'ecotrack_gamification_toggles_total',
  help: 'Переключения геймификации в профиле',
  labelNames: ['enabled'], // true | false
  registers: [register]
});

// ---------- Продуктовые метрики из БД (пересчитываются при каждом опросе Prometheus) ----------

new client.Gauge({
  name: 'ecotrack_users',
  help: 'Всего зарегистрированных пользователей',
  registers: [register],
  collect() {
    this.set(db.prepare('SELECT COUNT(*) AS n FROM users').get().n);
  }
});

new client.Gauge({
  name: 'ecotrack_active_users',
  help: 'Уникальные активные пользователи за окно (1d = DAU, 7d = WAU, 30d = MAU)',
  labelNames: ['window'],
  registers: [register],
  collect() {
    for (const [label, days] of [['1d', 1], ['7d', 7], ['30d', 30]]) {
      this.set({ window: label }, product.activeUsers(days));
    }
  }
});

new client.Gauge({
  name: 'ecotrack_retention_ratio',
  help: 'Retention D1 / D7 / D30 (доля когорты, вернувшейся на n-й день)',
  labelNames: ['day'],
  registers: [register],
  collect() {
    const r = product.getRetention();
    for (const d of ['d1', 'd7', 'd30']) {
      if (r[d].rate !== null) this.set({ day: d }, r[d].rate);
    }
  }
});

// ---------- Express middleware и роуты ----------

// Шаблон маршрута вместо реального URL, чтобы не плодить метки (/api/activities/123 -> /api/activities/:id)
function routeLabel(req) {
  if (req.route && req.route.path) return (req.baseUrl || '') + req.route.path;
  return 'unmatched';
}

function metricsMiddleware(req, res, next) {
  if (req.path.startsWith('/api/metrics')) return next();
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    const labels = { method: req.method, route: routeLabel(req), status: String(res.statusCode) };
    end(labels);
    httpRequestsTotal.inc(labels);
    if (res.statusCode >= 500) httpErrorsTotal.inc({ route: labels.route });
  });
  next();
}

// Если задан METRICS_TOKEN, метрики отдаются только с заголовком Authorization: Bearer <token>
function metricsAuth(req, res, next) {
  const token = process.env.METRICS_TOKEN;
  if (!token) return next();
  if (req.headers.authorization === `Bearer ${token}`) return next();
  return res.status(401).json({ error: 'Нет доступа к метрикам' });
}

function metricsRouter() {
  const router = require('express').Router();
  router.use(metricsAuth);
  router.get('/', async (req, res, next) => {
    try {
      res.set('Content-Type', register.contentType);
      res.end(await register.metrics());
    } catch (e) {
      next(e);
    }
  });
  router.get('/summary', (req, res) => res.json(product.getProductSummary()));
  router.get('/retention', (req, res) => res.json(product.getRetention()));
  router.get('/funnel', (req, res) => {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 90, 1), 365);
    res.json(product.getFunnel(days));
  });
  router.get('/quality', (req, res) => res.json(product.getQuality()));
  router.get('/ab-test', (req, res) => res.json(product.getAbTest()));
  return router;
}

module.exports = {
  register,
  metricsMiddleware,
  metricsRouter,
  events: {
    registration: () => registrationsTotal.inc(),
    login: (success) => loginsTotal.inc({ result: success ? 'success' : 'failure' }),
    activityCreated: (category, manual, co2kg) => {
      activitiesCreatedTotal.inc({ category, source: manual ? 'manual' : 'auto' });
      co2LoggedKgTotal.inc({ category }, co2kg);
    },
    achievementEarned: (code) => achievementsEarnedTotal.inc({ code }),
    gamificationToggled: (enabled) => gamificationToggles.inc({ enabled: String(!!enabled) })
  }
};
