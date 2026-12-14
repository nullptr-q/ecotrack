CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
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

-- ===== Аналитика (лаб. №8) =====

-- Поведенческие события (те же, что уходят в Amplitude)
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),  -- NULL, если пользователь ещё не вошёл
  device_id TEXT,
  event_type TEXT NOT NULL,
  props TEXT NOT NULL DEFAULT '{}',      -- JSON с параметрами события
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_events_type_time ON events(event_type, created_at);
CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, created_at);

-- Ответы на опросы NPS / CSAT / CES
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,          -- nps (0–10) | csat (1–5) | ces (1–7)
  score INTEGER NOT NULL,
  context TEXT NOT NULL,       -- где задан вопрос: onboarding, manual_input, first_footprint, recommendation, day14
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
