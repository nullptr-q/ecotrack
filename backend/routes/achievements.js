const express = require('express');
const db = require('../db/db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

router.get('/', authRequired, (req, res) => {
  const all = db.prepare('SELECT * FROM achievements').all();
  const earned = db
    .prepare('SELECT achievement_id FROM user_achievements WHERE user_id = ?')
    .all(req.userId)
    .map((r) => r.achievement_id);

  const result = all.map((a) => ({ ...a, earned: earned.includes(a.id) }));
  res.json({ achievements: result });
});

module.exports = router;
