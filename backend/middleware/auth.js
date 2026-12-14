const jwt = require('jsonwebtoken');

function readUserId(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return { error: 'Нет токена авторизации' };
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret');
    return { userId: payload.userId };
  } catch (e) {
    return { error: 'Токен недействителен или истёк' };
  }
}

function authRequired(req, res, next) {
  const { userId, error } = readUserId(req);
  if (error) return res.status(401).json({ error });
  req.userId = userId;
  next();
}

// Пускает и без токена (например, события до входа в аккаунт), но если токен есть — заполняет req.userId
function authOptional(req, res, next) {
  const { userId } = readUserId(req);
  req.userId = userId || null;
  next();
}

module.exports = { authRequired, authOptional };
