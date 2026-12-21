const express = require('express');
const db = require('../db/db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

router.get('/', authRequired, (req, res) => {
  const totals = db
    .prepare(
      `SELECT COUNT(*) as count, COALESCE(SUM(co2_kg), 0) as total_co2, MIN(created_at) as first_at
       FROM activities WHERE user_id = ?`
    )
    .get(req.userId);

  const earnedCount = db
    .prepare('SELECT COUNT(*) as c FROM user_achievements WHERE user_id = ?')
    .get(req.userId).c;

  const achievementsTotal = db.prepare('SELECT COUNT(*) as c FROM achievements').get().c;

  // Разбивка по неделям за последние 6 недель (для мини-графика)
  const weeklyTrend = db
    .prepare(
      `SELECT
         strftime('%Y-%W', created_at) as week_key,
         MIN(date(created_at)) as week_start,
         SUM(co2_kg) as total
       FROM activities
       WHERE user_id = ? AND created_at >= datetime('now', '-42 days')
       GROUP BY week_key
       ORDER BY week_key ASC`
    )
    .all(req.userId);

  const avgPerWeek = weeklyTrend.length
    ? Math.round((weeklyTrend.reduce((s, w) => s + w.total, 0) / weeklyTrend.length) * 10) / 10
    : 0;

  res.json({
    total_activities: totals.count,
    total_co2_kg: Math.round(totals.total_co2 * 10) / 10,
    first_activity_at: totals.first_at,
    achievements_earned: earnedCount,
    achievements_total: achievementsTotal,
    avg_co2_per_week: avgPerWeek,
    weekly_trend: weeklyTrend.map((w) => ({
      week_start: w.week_start,
      total_kg: Math.round(w.total * 10) / 10
    }))
  });
});

module.exports = router;
