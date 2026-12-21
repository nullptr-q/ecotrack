const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'ecotrack.db');
const db = new Database(DB_PATH);

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

// Лёгкая миграция: добавляем колонку avatar, если база была создана до этого поля.
try {
  db.exec("ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT '🌱'");
} catch (e) {
  // колонка уже существует — игнорируем
}

module.exports = db;
