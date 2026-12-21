const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

router.post('/register', (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Укажите email, password и name' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'Пользователь с таким email уже есть' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)')
    .run(email, hash, name);

  const token = jwt.sign({ userId: info.lastInsertRowid }, process.env.JWT_SECRET || 'dev_secret', {
    expiresIn: '30d'
  });

  res.status(201).json({
    token,
    user: { id: info.lastInsertRowid, email, name, avatar: '🌱', gamification_enabled: true }
  });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Неверный email или пароль' });
  }

  const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET || 'dev_secret', {
    expiresIn: '30d'
  });

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar || '🌱',
      gamification_enabled: !!user.gamification_enabled
    }
  });
});

router.get('/me', authRequired, (req, res) => {
  const user = db
    .prepare('SELECT id, email, name, avatar, gamification_enabled FROM users WHERE id = ?')
    .get(req.userId);
  if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
  res.json({ user: { ...user, gamification_enabled: !!user.gamification_enabled } });
});

const ALLOWED_AVATARS = ['🌱', '🌳', '🌍', '🦋', '🌻', '🚲', '♻️', '🐝'];

router.patch('/settings', authRequired, (req, res) => {
  const { gamification_enabled, name, avatar } = req.body;

  if (gamification_enabled !== undefined) {
    db.prepare('UPDATE users SET gamification_enabled = ? WHERE id = ?').run(
      gamification_enabled ? 1 : 0,
      req.userId
    );
  }

  if (typeof name === 'string' && name.trim()) {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim(), req.userId);
  }

  if (typeof avatar === 'string' && ALLOWED_AVATARS.includes(avatar)) {
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatar, req.userId);
  }

  res.json({ ok: true });
});

module.exports = router;
