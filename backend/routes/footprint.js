const express = require('express');
const db = require('../db/db');
const { authRequired } = require('../middleware/auth');
const { WEEKLY_BENCHMARK_KG } = require('../db/factors');

const router = express.Router();

const RECOMMENDATIONS = [
  { if: (byCat) => byCat.transport > byCat.food && byCat.transport > byCat.energy,
    text: 'Замените одну поездку на машине в этом месяце на автобус или велосипед — это даст самую быструю экономию.' },
  { if: (byCat) => byCat.food > byCat.transport && byCat.food > byCat.energy,
    text: 'Попробуйте 2 вегетарианских приёма пищи в неделю вместо мясных — ощутимо снизит след от питания.' },
  { if: (byCat) => byCat.energy > byCat.transport && byCat.energy > byCat.food,
    text: 'Проверьте энергопотребление дома: отключение устройств из режима ожидания экономит заметную долю CO2.' }
];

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
    recommendation: rec ? rec.text : 'Продолжайте в том же духе — ваш след ниже среднего!'
  });
});

module.exports = router;
