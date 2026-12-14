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

## Метрики и A/B-тест (лаб. №8)
- `GET /api/metrics` — технические метрики в формате Prometheus (запросы, ошибки, время ответа, память/CPU) + DAU/WAU/MAU и retention.
- `GET /api/metrics/summary` — DAU/WAU/MAU, stickiness, retention D1/D7/D30, ARPU/ARPPU/LTV/CAC, NPS/CSAT/CES.
- `GET /api/metrics/retention` — когортная таблица retention по неделям регистрации.
- `GET /api/metrics/funnel?days=90` — воронка «установка → активированный пользователь → D7».
- `GET /api/metrics/quality` — NPS/CSAT/CES по точкам опроса и сегментам (автосинк / ручной ввод).
- `GET /api/metrics/ab-test` — результаты A/B-теста карточки рекомендации и решение.

События отправляются в `POST /api/events` (с фронтенда) и дублируются в Amplitude, если задан `AMPLITUDE_API_KEY`.
Если в `.env` задан `METRICS_TOKEN`, адреса `/api/metrics/*` требуют заголовок `Authorization: Bearer <токен>`.
Тесты статистики A/B: `cd backend && npm run test:metrics`.
Подробности — в [METRICS.md](METRICS.md).
