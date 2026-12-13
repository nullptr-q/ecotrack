const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'ecotrack.db'));
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id INTEGER PRIMARY KEY,
  gamification_enabled INTEGER DEFAULT 1,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  category TEXT NOT NULL,      -- transport | food | energy
  subtype TEXT NOT NULL,       -- e.g. car, bus, walk, meat, veg, electricity
  value REAL NOT NULL,         -- e.g. km, meals, kWh
  unit TEXT NOT NULL,
  co2_kg REAL NOT NULL,
  money_saved REAL DEFAULT 0,
  source TEXT DEFAULT 'manual', -- manual | google_fit | smart_meter
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  unlocked_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
`);

// Эмиссионные коэффициенты (кг CO2 на единицу) — упрощённо для MVP.
// И условная экономия денег (руб.) там, где это уместно (пример: альтернатива такси/мясу).
const COEFFICIENTS = {
  transport: {
    car:    { co2_per_unit: 0.192, unit: 'km', money_saved_per_unit: 15 }, // замена на пешком/вело
    bus:    { co2_per_unit: 0.089, unit: 'km', money_saved_per_unit: 0 },
    taxi:   { co2_per_unit: 0.21,  unit: 'km', money_saved_per_unit: 25 },
    walk:   { co2_per_unit: 0,     unit: 'km', money_saved_per_unit: 0 },
    bike:   { co2_per_unit: 0,     unit: 'km', money_saved_per_unit: 0 },
  },
  food: {
    meat_meal: { co2_per_unit: 3.3, unit: 'meal', money_saved_per_unit: 0 },
    veg_meal:  { co2_per_unit: 0.9, unit: 'meal', money_saved_per_unit: 50 }, // дешевле мясного
    dairy:     { co2_per_unit: 1.1, unit: 'serving', money_saved_per_unit: 0 },
  },
  energy: {
    electricity: { co2_per_unit: 0.4, unit: 'kWh', money_saved_per_unit: 0 },
    heating:     { co2_per_unit: 0.2, unit: 'kWh', money_saved_per_unit: 0 },
  },
};

// Средняя недельная норма по категориям (кг CO2) — для сравнения "было/стало" на дашборде
const WEEKLY_NORM_KG = {
  transport: 15,
  food: 20,
  energy: 10,
};

module.exports = { db, COEFFICIENTS, WEEKLY_NORM_KG };
