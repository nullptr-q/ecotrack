CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '🌱',
  gamification_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  category TEXT NOT NULL,        -- transport | food | energy
  subtype TEXT NOT NULL,         -- car | bus | bike | meat_meal | vegan_meal | electricity ...
  amount REAL NOT NULL,          -- km, meal count, kWh
  unit TEXT NOT NULL,
  co2_kg REAL NOT NULL,
  synced_manually INTEGER NOT NULL DEFAULT 1, -- 1 = ручной ввод, 0 = авто-синк
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  threshold_co2_saved REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  achievement_id INTEGER NOT NULL REFERENCES achievements(id),
  achieved_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, achievement_id)
);

INSERT OR IGNORE INTO achievements (code, title, description, threshold_co2_saved) VALUES
  ('first_step', 'Первый шаг', 'Добавили первую активность', 0),
  ('green_week', 'Зелёная неделя', 'След ниже нормы 7 дней подряд', 20),
  ('eco_master', 'Эко-мастер', 'Сэкономили 50 кг CO2 с начала использования', 50);
