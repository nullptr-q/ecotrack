// Приём событий с фронтенда (то, что видно только в интерфейсе: открытие приложения, показ карточки и т. п.)
const express = require('express');
const { authOptional } = require('../middleware/auth');
const { track, CLIENT_EVENTS } = require('../analytics');

const router = express.Router();

router.post('/', authOptional, (req, res) => {
  const { event, props = {} } = req.body || {};
  if (!CLIENT_EVENTS.includes(event)) {
    return res.status(400).json({ error: 'Неизвестное событие', allowed: CLIENT_EVENTS });
  }
  if (typeof props !== 'object' || Array.isArray(props) || JSON.stringify(props).length > 2000) {
    return res.status(400).json({ error: 'props должен быть объектом не длиннее 2000 символов' });
  }
  const deviceId = String(req.get('X-Device-Id') || '').slice(0, 64) || null;
  if (!req.userId && !deviceId) {
    return res.status(400).json({ error: 'Нужен токен или заголовок X-Device-Id' });
  }
  track(event, { userId: req.userId, deviceId, props });
  res.status(202).json({ ok: true });
});

module.exports = router;
