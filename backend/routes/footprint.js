const express = require('express');
const db = require('../db/db');
const { authRequired } = require('../middleware/auth');
const { WEEKLY_BENCHMARK_KG } = require('../db/factors');
const { track } = require('../analytics');
const { EXPERIMENT, assignGroup } = require('../abtest');

const router = express.Router();

// co2_saved_kg_month и money_saved_rub_month — оценка эффекта за месяц при выполнении рекомендации.
// Деньги показываются только группе B A/B-теста (см. abtest.js и METRICS.md).
const RECOMMENDATIONS = [
  { id: 'transport_switch',
    if: (byCat) => byCat.transport > byCat.food && byCat.transport > byCat.energy,
    text: 'Замените одну поездку на машине в этом месяце на автобус или велосипед — это даст самую быструю экономию.',
    // 4 поездки по 15 км: (0,192 − 0,105) × 60 км ≈ 5 кг; бензин 8 л/100 км × 62 ₽ минус проезд
    co2_saved_kg_month: 5.2,
    money_saved_rub_month: 300 },
  { id: 'food_veg_meals',
    if: (byCat) => byCat.food > byCat.transport && byCat.food > byCat.energy,
    text: 'Попробуйте 2 вегетарианских приёма пищи в неделю вместо мясных — ощутимо снизит след от питания.',
    // 8 приёмов пищи × (3,3 − 1,5) кг; вегетарианское блюдо в среднем на 100 ₽ дешевле
    co2_saved_kg_month: 14.4,
    money_saved_rub_month: 800 },
  { id: 'energy_standby',
    if: (byCat) => byCat.energy > byCat.transport && byCat.energy > byCat.food,
    text: 'Проверьте энергопотребление дома: отключение устройств из режима ожидания экономит заметную долю CO2.',
    // ~30 кВт·ч в месяц × 0,4 кг; тариф ~6 ₽/кВт·ч
    co2_saved_kg_month: 12,
    money_saved_rub_month: 180 }
];

function recommendationCard(rec, userId) {
  const group = assignGroup(userId);
  return {
    id: rec.id,
    text: rec.text,
    co2_saved_kg_month: rec.co2_saved_kg_month,
    money_saved_rub_month: group === 'B' ? rec.money_saved_rub_month : null,
    experiment: { id: EXPERIMENT.id, group }
  };
}

router.get('/', authRequired, (req, res) => {
  const rows = db
    .prepare(
      `SELECT category, SUM(co2_kg) as total
       FROM activities
       WHERE user_id = ? AND created_at >= datetime('now', '-7 days')
       GROUP BY category`
    )
    .all(req.userId);

  const byCat = { transport: 0, food: 0, energy: 0 };
  rows.forEach((r) => (byCat[r.category] = r.total));

  const totalWeek = byCat.transport + byCat.food + byCat.energy;
  const diffFromBenchmark = Math.round((totalWeek - WEEKLY_BENCHMARK_KG) * 10) / 10;

  const rec = RECOMMENDATIONS.find((r) => r.if(byCat));

  res.json({
    period: 'week',
    by_category: byCat,
    total_kg: Math.round(totalWeek * 10) / 10,
    benchmark_kg: WEEKLY_BENCHMARK_KG,
    diff_from_benchmark_kg: diffFromBenchmark,
    below_benchmark: diffFromBenchmark <= 0,
    recommendation: rec ? rec.text : 'Продолжайте в том же духе — ваш след ниже среднего!',
    recommendation_card: rec ? recommendationCard(rec, req.userId) : null
  });
});

// Пользователь отметил рекомендацию выполненной
router.post('/recommendations/:id/complete', authRequired, (req, res) => {
  const rec = RECOMMENDATIONS.find((r) => r.id === req.params.id);
  if (!rec) return res.status(404).json({ error: 'Рекомендация не найдена' });

  const group = assignGroup(req.userId);
  track('recommendation_completed', {
    userId: req.userId,
    deviceId: req.get('X-Device-Id'),
    props: {
      recommendation_id: rec.id,
      money_saved: rec.money_saved_rub_month,
      co2_saved_kg: rec.co2_saved_kg_month,
      experiment_id: EXPERIMENT.id,
      ab_group: group
    }
  });
  res.status(201).json({ ok: true });
});

module.exports = router;
