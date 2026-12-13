# EcoTrack — MVP (адаптивный сайт)

Структура:
```
ecotrack/
  backend/   — Node.js + Express + SQLite API
  frontend/  — Vite + vanilla JS, mobile-first, зелёно-белая тема
```

## Backend

```bash
cd backend
npm install
cp .env.example .env
npm start
```
Сервер поднимется на http://localhost:4000, API-проверка: GET /api/health.
База данных SQLite (ecotrack.db) создастся автоматически при первом запуске.

## Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Откроется на http://localhost:5173, подключается к backend через VITE_API_URL.

## Экраны (5 штук, по вашему CustDev-исследованию)
1. Онбординг — регистрация/вход
2. Дашборд — след за неделю, разбивка по категориям, рекомендация дня
3. Добавление активности — статус синхронизации + ручной ввод
4. Офлайн / ошибка синхронизации
5. Профиль и достижения — с переключателем геймификации

## Что дальше
- Подключить реальные интеграции Google Fit / умных счётчиков (сейчас — заглушка "ручной ввод")
- Добавить челленджи с друзьями (социальные функции из устава проекта)
- Перейти с SQLite на PostgreSQL при росте базы пользователей
