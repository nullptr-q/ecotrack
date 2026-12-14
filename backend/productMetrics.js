// Продуктовые метрики из лаб. №8: вовлечённость, монетизация, качество, воронка, A/B-тест.
// Всё считается по таблицам events, feedback, users, activities.

const db = require('./db/db');
const { EXPERIMENT, assignGroup, sampleSizePerGroup, twoProportionZTest, meanDiffTest } = require('./abtest');

const ratio = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 1000 : null);
const round = (x, k = 1) => (x === null || x === undefined ? null : Math.round(x * 10 ** k) / 10 ** k);
const DAY_MS = 24 * 3600 * 1000;
const toMs = (sqlTime) => Date.parse(sqlTime.replace(' ', 'T') + 'Z');

// Любое действие пользователя считается «открытием приложения» в этот день:
// события (app_open и серверные) + записи активностей (в т. ч. созданные до появления трекинга)
const USER_ACTIVITY_SQL = `
  SELECT user_id, created_at FROM events WHERE user_id IS NOT NULL
  UNION ALL
  SELECT user_id, created_at FROM activities`;

// ---------- 1.1 Вовлечённость ----------

function activeUsers(days) {
  return db
    .prepare(
      `SELECT COUNT(DISTINCT user_id) AS n FROM (${USER_ACTIVITY_SQL})
       WHERE created_at >= datetime('now', ?)`
    )
    .get(`-${days} days`).n;
}

/** Номера дней (0 = день регистрации), в которые пользователь был активен */
function userActiveDays() {
  const rows = db
    .prepare(
      `SELECT u.id AS user_id, u.created_at AS reg,
              CAST(julianday(date(a.created_at)) - julianday(date(u.created_at)) AS INTEGER) AS d
       FROM users u JOIN (${USER_ACTIVITY_SQL}) a ON a.user_id = u.id
       GROUP BY u.id, d`
    )
    .all();
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.user_id)) map.set(r.user_id, new Set());
    map.get(r.user_id).add(r.d);
  }
  return map;
}

function daysSince(sqlTime, nowMs = Date.now()) {
  const d0 = new Date(toMs(sqlTime));
  const start = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate());
  const n = new Date(nowMs);
  const today = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
  return Math.round((today - start) / DAY_MS);
}

/** Retention Dn: из пользователей, зарегистрированных ≥ n дней назад, доля активных ровно на n-й день */
function retention(users, activeDays, n) {
  const cohort = users.filter((u) => daysSince(u.created_at) >= n);
  const returned = cohort.filter((u) => activeDays.get(u.id)?.has(n)).length;
  return { cohort: cohort.length, returned, rate: ratio(returned, cohort.length) };
}

function getRetention() {
  const users = db.prepare('SELECT id, created_at FROM users').all();
  const activeDays = userActiveDays();

  // Когортная таблица по неделям регистрации (последние 12 недель)
  const byWeek = new Map();
  for (const u of users) {
    if (daysSince(u.created_at) > 12 * 7) continue;
    const d = new Date(toMs(u.created_at));
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
    const key = monday.toISOString().slice(0, 10);
    if (!byWeek.has(key)) byWeek.set(key, []);
    byWeek.get(key).push(u);
  }
  const cohorts = [...byWeek.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([week, list]) => ({
      week_start: week,
      users: list.length,
      d1: retention(list, activeDays, 1).rate,
      d7: retention(list, activeDays, 7).rate,
      d30: retention(list, activeDays, 30).rate
    }));

  return {
    d1: retention(users, activeDays, 1),
    d7: retention(users, activeDays, 7),
    d30: retention(users, activeDays, 30),
    targets: { d1: 0.4, d7: 0.3, d30: 0.25 },
    cohorts_by_week: cohorts
  };
}

function getEngagement() {
  const dau = activeUsers(1);
  const wau = activeUsers(7);
  const mau = activeUsers(30);
  const stickiness = ratio(dau, mau);

  // Тренд DAU за 90 дней (для дашборда)
  const trend = db
    .prepare(
      `SELECT date(created_at) AS day, COUNT(DISTINCT user_id) AS dau
       FROM (${USER_ACTIVITY_SQL}) WHERE created_at >= datetime('now', '-90 days')
       GROUP BY day ORDER BY day`
    )
    .all();

  return {
    dau,
    wau,
    mau,
    stickiness_dau_mau: stickiness,
    targets: { mau: 5000, stickiness_min: 0.15 },
    dau_trend_90d: trend
  };
}

// ---------- 1.2 Монетизация ----------
// Доход = параметр revenue_rub события partner_offer_redeemed (появится вместе с партнёрской витриной).
// Затраты на привлечение задаются в .env: ACQUISITION_SPEND_RUB_30D.

function getMonetization(retentionD30) {
  const mau = activeUsers(30);
  const rev = db
    .prepare(
      `SELECT COALESCE(SUM(json_extract(props, '$.revenue_rub')), 0) AS revenue,
              COUNT(DISTINCT user_id) AS payers
       FROM events
       WHERE event_type = 'partner_offer_redeemed' AND created_at >= datetime('now', '-30 days')`
    )
    .get();
  const newUsers = db
    .prepare(`SELECT COUNT(*) AS n FROM users WHERE created_at >= datetime('now', '-30 days')`)
    .get().n;

  const arpu = mau > 0 ? rev.revenue / mau : null;
  const arppu = rev.payers > 0 ? rev.revenue / rev.payers : null;
  // Средняя «жизнь» пользователя в месяцах ≈ 1 / (1 − месячное удержание)
  const lifetimeMonths = retentionD30 !== null && retentionD30 < 1 ? 1 / (1 - retentionD30) : null;
  const ltv = arpu !== null && lifetimeMonths !== null ? arpu * lifetimeMonths : null;
  const spend = process.env.ACQUISITION_SPEND_RUB_30D ? Number(process.env.ACQUISITION_SPEND_RUB_30D) : null;
  const cac = spend !== null && newUsers > 0 ? spend / newUsers : null;
  const ltvCac = ltv !== null && cac ? ltv / cac : null;

  return {
    period: '30d',
    revenue_rub: round(rev.revenue, 2),
    paying_users: rev.payers,
    arpu_rub: round(arpu, 2),
    arppu_rub: round(arppu, 2),
    avg_lifetime_months: round(lifetimeMonths, 1),
    ltv_rub: round(ltv, 2),
    acquisition_spend_rub: spend,
    new_users: newUsers,
    cac_rub: round(cac, 2),
    ltv_to_cac: round(ltvCac, 2),
    break_even_condition_met: ltvCac === null ? null : ltvCac >= 3,
    redeemed_by_brand: db
      .prepare(
        `SELECT json_extract(props, '$.brand_id') AS brand_id, COUNT(*) AS redeemed,
                COALESCE(SUM(json_extract(props, '$.revenue_rub')), 0) AS revenue_rub
         FROM events WHERE event_type = 'partner_offer_redeemed'
         GROUP BY brand_id ORDER BY redeemed DESC`
      )
      .all()
  };
}

// ---------- 1.3 Качество: NPS / CSAT / CES ----------

// Сегмент «автосинхронизация vs ручной ввод»: auto — если есть хотя бы одна авто-синхронизированная активность
const SEGMENT_SQL = `
  CASE WHEN EXISTS (SELECT 1 FROM activities a WHERE a.user_id = f.user_id AND a.synced_manually = 0)
       THEN 'auto' ELSE 'manual' END`;

function npsFromScores(scores) {
  if (!scores.length) return null;
  const promoters = scores.filter((s) => s >= 9).length;
  const detractors = scores.filter((s) => s <= 6).length;
  return Math.round(((promoters - detractors) / scores.length) * 100);
}

function getQuality() {
  const rows = db
    .prepare(`SELECT f.kind, f.score, f.context, ${SEGMENT_SQL} AS segment FROM feedback f`)
    .all();

  const avg = (list) => (list.length ? round(list.reduce((s, v) => s + v, 0) / list.length, 2) : null);
  const pick = (kind, filter = () => true) => rows.filter((r) => r.kind === kind && filter(r)).map((r) => r.score);

  const summarize = (filter) => ({
    nps: npsFromScores(pick('nps', filter)),
    nps_responses: pick('nps', filter).length,
    csat_avg: avg(pick('csat', filter)),
    csat_responses: pick('csat', filter).length,
    ces_avg: avg(pick('ces', filter)),
    ces_responses: pick('ces', filter).length
  });

  const byContext = {};
  for (const r of rows) {
    const key = `${r.kind}:${r.context}`;
    byContext[key] = byContext[key] || [];
    byContext[key].push(r.score);
  }

  return {
    ...summarize(),
    by_context: Object.fromEntries(
      Object.entries(byContext).map(([k, v]) => [k, { avg: avg(v), responses: v.length }])
    ),
    by_segment: {
      auto: summarize((r) => r.segment === 'auto'),
      manual: summarize((r) => r.segment === 'manual')
    }
  };
}

// ---------- 2.2 Воронка конверсии ----------

function usersWithEvent(type, sinceDays) {
  return new Set(
    db
      .prepare(
        `SELECT DISTINCT user_id FROM events
         WHERE event_type = ? AND user_id IS NOT NULL AND created_at >= datetime('now', ?)`
      )
      .all(type, `-${sinceDays} days`)
      .map((r) => r.user_id)
  );
}

function getFunnel(days = 90) {
  const since = `-${days} days`;
  // Шаг 1 (установка / первый запуск): в веб-версии установки нет, считаем устройства с первым app_open
  const firstRun = new Set(
    db
      .prepare(
        `SELECT DISTINCT device_id FROM events
         WHERE event_type = 'app_open' AND device_id IS NOT NULL AND created_at >= datetime('now', ?)`
      )
      .all(since)
      .map((r) => r.device_id)
  );
  // Тот, кто зарегистрировался, точно открывал приложение — даже если app_open не дошёл (блокировщик, API-клиент)
  db.prepare(
    `SELECT user_id, device_id FROM events
     WHERE event_type = 'onboarding_completed' AND created_at >= datetime('now', ?)`
  )
    .all(since)
    .forEach((r) => {
      if (!r.device_id || !firstRun.has(r.device_id)) firstRun.add(`user:${r.user_id}`);
    });
  const devices = firstRun.size;

  const onboarded = usersWithEvent('onboarding_completed', days);
  const intersect = (a, b) => new Set([...a].filter((x) => b.has(x)));
  const calculated = intersect(onboarded, usersWithEvent('footprint_calculated', days));
  const viewed = intersect(calculated, usersWithEvent('recommendation_viewed', days));
  const activatedAny = new Set([
    ...usersWithEvent('recommendation_completed', days),
    ...usersWithEvent('challenge_joined', days)
  ]);
  const activated = intersect(viewed, activatedAny);

  const activeDays = userActiveDays();
  const returnedD7 = new Set([...activated].filter((id) => [...(activeDays.get(id) || [])].some((d) => d >= 7)));

  const steps = [
    { step: 1, name: 'Установка / первый запуск (app_open)', count: devices },
    { step: 2, name: 'Завершение онбординга (onboarding_completed)', count: onboarded.size },
    { step: 3, name: 'Первый расчёт следа (footprint_calculated)', count: calculated.size, critical: true },
    { step: 4, name: 'Просмотр рекомендации (recommendation_viewed)', count: viewed.size },
    { step: 5, name: 'Выполнение рекомендации / челлендж — активированный пользователь', count: activated.size, critical: true },
    { step: 6, name: 'Возврат на 7-й день и позже (retention D7)', count: returnedD7.size }
  ];
  steps.forEach((s, i) => {
    const prev = i === 0 ? null : steps[i - 1].count;
    s.conversion_from_prev = prev === null ? null : ratio(s.count, prev);
    s.drop_off_from_prev = s.conversion_from_prev === null ? null : round(1 - s.conversion_from_prev, 3);
    s.conversion_from_start = ratio(s.count, steps[0].count);
  });

  return {
    period_days: days,
    steps,
    critical_points: [
      'Онбординг → первый расчёт следа (боль «нет времени вводить данные вручную»)',
      'Просмотр → выполнение рекомендации (боль «не доверяю цифрам без объяснения»)'
    ]
  };
}

// ---------- 3. A/B-тест ----------

function getAbTest() {
  const now = Date.now();
  const windowMs = EXPERIMENT.conversion_window_days * DAY_MS;

  // Первый показ карточки каждому пользователю
  const exposures = db
    .prepare(
      `SELECT e.user_id, MIN(e.created_at) AS first_view, u.created_at AS registered
       FROM events e JOIN users u ON u.id = e.user_id
       WHERE e.event_type = 'recommendation_viewed'
         AND json_extract(e.props, '$.experiment_id') = ?
       GROUP BY e.user_id`
    )
    .all(EXPERIMENT.id);

  const eventsOf = (type) =>
    db.prepare('SELECT user_id, created_at FROM events WHERE event_type = ? AND user_id IS NOT NULL').all(type);
  const completions = eventsOf('recommendation_completed');
  const clicks = new Set(eventsOf('recommendation_clicked').map((r) => r.user_id));
  const unsubscribes = new Set(eventsOf('push_unsubscribed').map((r) => r.user_id));
  const autoUsers = new Set(
    db.prepare('SELECT DISTINCT user_id FROM activities WHERE synced_manually = 0').all().map((r) => r.user_id)
  );
  const activeDays = userActiveDays();

  const users = exposures.map((x) => {
    const first = toMs(x.first_view);
    const mine = completions.filter((c) => c.user_id === x.user_id).map((c) => toMs(c.created_at));
    return {
      id: x.user_id,
      group: assignGroup(x.user_id),
      mature: now - first >= windowMs, // окно 7 дней уже закрылось — пользователя можно учитывать
      converted: mine.some((t) => t >= first && t - first <= windowMs),
      completions: mine.length,
      clicked: clicks.has(x.user_id),
      unsubscribed: unsubscribes.has(x.user_id),
      segment_source: autoUsers.has(x.user_id) ? 'auto' : 'manual',
      segment_age: first - toMs(x.registered) < 7 * DAY_MS ? 'new' : 'returning',
      registered: x.registered
    };
  });

  const csatRows = db
    .prepare(`SELECT user_id, score FROM feedback WHERE kind = 'csat' AND context = 'recommendation'`)
    .all();

  function groupStats(list, g) {
    const all = list.filter((u) => u.group === g);
    const mature = all.filter((u) => u.mature);
    const conv = mature.filter((u) => u.converted).length;
    const d7 = retention(
      all.map((u) => ({ id: u.id, created_at: u.registered })),
      activeDays,
      7
    );
    return {
      exposed: all.length,
      in_analysis: mature.length,
      converted: conv,
      completion_rate: ratio(conv, mature.length),
      ctr: ratio(all.filter((u) => u.clicked).length, all.length),
      retention_d7: d7.rate,
      recommendations_per_user: all.length ? round(all.reduce((s, u) => s + u.completions, 0) / all.length, 2) : null,
      csat_scores: csatRows.filter((r) => all.some((u) => u.id === r.user_id)).map((r) => r.score),
      push_unsubscribe_rate: ratio(all.filter((u) => u.unsubscribed).length, all.length)
    };
  }

  const A = groupStats(users, 'A');
  const B = groupStats(users, 'B');
  const test = twoProportionZTest(A.converted, A.in_analysis, B.converted, B.in_analysis, EXPERIMENT.alpha);
  const csatTest = meanDiffTest(A.csat_scores, B.csat_scores);
  const required = sampleSizePerGroup(EXPERIMENT.baseline_rate, EXPERIMENT.expected_rate, EXPERIMENT.alpha, EXPERIMENT.power);

  const guardrailBroken =
    (csatTest && csatTest.diff < 0 && csatTest.p_value < EXPERIMENT.alpha) ||
    (B.push_unsubscribe_rate !== null && A.push_unsubscribe_rate !== null &&
      B.push_unsubscribe_rate - A.push_unsubscribe_rate > 0.02);

  const firstExposure = exposures.length ? Math.min(...exposures.map((x) => toMs(x.first_view))) : null;
  const daysRunning = firstExposure ? Math.floor((now - firstExposure) / DAY_MS) : 0;
  const enoughSample = Math.min(A.in_analysis, B.in_analysis) >= required;

  let decision;
  if (guardrailBroken) decision = 'stop_guardrail_violated';
  else if (!enoughSample) decision = 'collecting_data'; // без подглядывания: решение только после набора выборки
  else if (test.p_value < EXPERIMENT.alpha && test.ci95[0] > 0) decision = 'implement_B';
  else if (test.p_value < EXPERIMENT.alpha && test.ci95[1] < 0) decision = 'keep_A';
  else decision = 'no_significant_difference';

  const segmentTest = (filter) => {
    const a = users.filter((u) => u.group === 'A' && u.mature && filter(u));
    const b = users.filter((u) => u.group === 'B' && u.mature && filter(u));
    const ca = a.filter((u) => u.converted).length;
    const cb = b.filter((u) => u.converted).length;
    const t = twoProportionZTest(ca, a.length, cb, b.length);
    return {
      a: { n: a.length, rate: ratio(ca, a.length) },
      b: { n: b.length, rate: ratio(cb, b.length) },
      p_value: t ? round(t.p_value, 4) : null
    };
  };

  const strip = ({ csat_scores, ...rest }) => ({
    ...rest,
    csat_avg: csat_scores.length ? round(csat_scores.reduce((s, v) => s + v, 0) / csat_scores.length, 2) : null,
    csat_responses: csat_scores.length
  });

  return {
    experiment: EXPERIMENT,
    variants: {
      A: 'Карточка рекомендации показывает только снижение CO₂ (кг)',
      B: 'Карточка рекомендации показывает снижение CO₂ (кг) + сэкономленные деньги (₽/мес.)'
    },
    required_sample_per_group: required,
    progress: round(Math.min(A.in_analysis, B.in_analysis) / required, 3),
    days_running: daysRunning,
    groups: { A: strip(A), B: strip(B) },
    primary_metric: test && {
      name: 'recommendation completion rate (7 дней)',
      diff_pp: round(test.diff * 100, 2),
      z: round(test.z, 3),
      p_value: round(test.p_value, 4),
      ci95_pp: test.ci95.map((v) => round(v * 100, 2))
    },
    guardrails: {
      csat: csatTest && {
        diff: round(csatTest.diff, 2),
        p_value: round(csatTest.p_value, 4)
      },
      push_unsubscribe_rate: { A: A.push_unsubscribe_rate, B: B.push_unsubscribe_rate },
      violated: !!guardrailBroken
    },
    segments: {
      auto_sync: segmentTest((u) => u.segment_source === 'auto'),
      manual_input: segmentTest((u) => u.segment_source === 'manual'),
      new_users: segmentTest((u) => u.segment_age === 'new'),
      returning_users: segmentTest((u) => u.segment_age === 'returning')
    },
    decision
  };
}

// ---------- Сводка для дашборда ----------

function getProductSummary() {
  const ret = getRetention();
  return {
    generated_at: new Date().toISOString(),
    users: {
      total: db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
      new_last_7d: db
        .prepare(`SELECT COUNT(*) AS n FROM users WHERE created_at >= datetime('now', '-7 days')`)
        .get().n,
      target_registrations_3m: 5000
    },
    engagement: getEngagement(),
    retention: { d1: ret.d1, d7: ret.d7, d30: ret.d30, targets: ret.targets },
    monetization: getMonetization(ret.d30.rate),
    quality: getQuality()
  };
}

module.exports = {
  activeUsers,
  getProductSummary,
  getEngagement,
  getRetention,
  getMonetization,
  getQuality,
  getFunnel,
  getAbTest,
  npsFromScores
};
