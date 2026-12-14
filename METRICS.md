# Метрики EcoTrack

Реализация лабораторной работы №8 «Метрики и A/B-тестирование» плюс технический мониторинг сервера.

| Файл | Что внутри |
| :--- | :--- |
| `backend/analytics.js` | Каталог событий, запись в таблицу `events`, отправка в Amplitude |
| `backend/productMetrics.js` | Расчёт продуктовых метрик, воронки и результатов A/B-теста |
| `backend/abtest.js` | Разбиение на группы A/B, размер выборки, z-тест |
| `backend/metrics.js` | Prometheus-метрики и адреса `/api/metrics/*` |
| `backend/routes/events.js`, `routes/feedback.js` | Приём событий и ответов на опросы |
| `frontend/src/analytics.js`, `src/survey.js` | Отправка событий и опросы NPS/CSAT/CES в интерфейсе |

## Адреса

| Адрес | Что отдаёт |
| :--- | :--- |
| `GET /api/metrics/summary` | Вовлечённость, retention, монетизация, качество |
| `GET /api/metrics/retention` | Retention D1/D7/D30 + когортная таблица по неделям регистрации |
| `GET /api/metrics/funnel?days=90` | Воронка конверсии |
| `GET /api/metrics/quality` | NPS/CSAT/CES по точкам опроса и сегментам |
| `GET /api/metrics/ab-test` | Результаты A/B-теста и решение |
| `GET /api/metrics` | Prometheus: технические метрики + DAU/WAU/MAU и retention |
| `POST /api/events` | Приём клиентских событий `{ event, props }` |
| `POST /api/feedback` | Ответ на опрос `{ kind: nps\|csat\|ces, score, context }` |

Если в `.env` задан `METRICS_TOKEN`, адреса `/api/metrics/*` требуют заголовок `Authorization: Bearer <токен>`.

---

## 1. Ключевые метрики продукта

Цели устава: 5 000 регистраций за 3 месяца, retention D30 ≥ 25 %, окупаемость за 18 месяцев, ≥ 5 партнёрских брендов за год.

**Активный пользователь** — тот, у кого в этот день есть любое событие: `app_open`, расчёт следа, выполнение рекомендации и т. д.

### 1.1 Вовлечённость (`/summary` → `engagement`, `retention`; `/retention`)

| Метрика | Как считается в коде | Цель |
| :--- | :--- | :--- |
| DAU | Уникальные активные пользователи за 24 часа | Тренд (`dau_trend_90d`) |
| WAU / MAU | То же за 7 / 30 дней | MAU ≥ 5 000 к концу 3-го месяца |
| Stickiness | DAU / MAU | ≥ 15–20 % |
| Retention D1 / D7 / D30 | Из пользователей, зарегистрированных ≥ N дней назад, — доля активных ровно на N-й день после регистрации | D1 ≥ 40 %, D7 ≥ 30 %, D30 ≥ 25 % |

### 1.2 Монетизация (`/summary` → `monetization`)

Доход — параметр `revenue_rub` события `partner_offer_redeemed`. Затраты на привлечение задаются в `.env`: `ACQUISITION_SPEND_RUB_30D`.

| Метрика | Формула в коде (за 30 дней) |
| :--- | :--- |
| ARPU | Доход / MAU |
| ARPPU | Доход / пользователи, активировавшие ≥ 1 партнёрское предложение |
| LTV | ARPU × средняя «жизнь» в месяцах, где жизнь = 1 / (1 − retention D30) |
| CAC | `ACQUISITION_SPEND_RUB_30D` / новые пользователи за 30 дней |
| LTV/CAC | Условие самоокупаемости: ≥ 3 (`break_even_condition_met`) |

Отдельно выводится разбивка активаций и дохода по брендам (`redeemed_by_brand`).

> Партнёрской витрины в продукте пока нет. Формулы готовы и начнут показывать значения, когда витрина начнёт отправлять событие `partner_offer_redeemed`.

### 1.3 Качество (`/quality`)

Опросы показываются во всплывающем окне — не больше одного за сессию. Отвеченный или пропущенный опрос повторно не задаётся.

| Метрика | Шкала | Когда спрашиваем (`context`) |
| :--- | :--- | :--- |
| NPS | 0–10, NPS = % промоутеров (9–10) − % критиков (0–6) | Через 14 дней после регистрации (`day14`) |
| CSAT | 1–5, среднее | После первого расчёта следа (`first_footprint`) и после выполнения рекомендации (`recommendation`) |
| CES | 1–7, среднее | После регистрации (`onboarding`) и после ручного ввода данных (`manual_input`) |

Все показатели считаются также по сегментам: автосинхронизация и ручной ввод (`by_segment`).

---

## 2. Система аналитики — Amplitude

Каждое событие записывается в таблицу `events`. Если в `.env` задан `AMPLITUDE_API_KEY`, оно дублируется в Amplitude через HTTP API v2. Для проекта в ЕС нужно указать `AMPLITUDE_ENDPOINT`.

У Amplitude `user_id` = `ecotrack-user-<id>`. `device_id` — анонимный идентификатор браузера: он связывает события до входа в аккаунт и после.

### 2.1 События

| Событие | Откуда | Когда | Параметры |
| :--- | :--- | :--- | :--- |
| `app_open` | клиент | Открытие приложения | `session_id`, `platform`, `screen` |
| `onboarding_completed` | сервер | Регистрация завершена | `data_source` (`manual`, пока автосинка нет) |
| `footprint_calculated` | сервер | Добавлена активность, пересчитан след | `co2_value`, `category`, `data_source` |
| `recommendation_viewed` | клиент | Показ карточки рекомендации | `recommendation_id`, `experiment_id`, `ab_group`, `money_saved` |
| `recommendation_clicked` | клиент | Нажатие «Подробнее» на карточке (для CTR) | то же |
| `recommendation_completed` | сервер | Нажатие «Я сделал(а) это» | `recommendation_id`, `money_saved`, `co2_saved_kg`, `ab_group` |
| `badge_earned` | сервер | Получено достижение | `badge_id` |
| `survey_answered` | сервер | Ответ на опрос | `kind`, `score`, `context`, `ab_group` |
| `challenge_joined` | клиент | *функции пока нет* | `challenge_id`, `friends_count` |
| `partner_offer_viewed` | клиент | *функции пока нет* | `brand_id`, `discount_value` |
| `partner_offer_redeemed` | сервер | *функции пока нет* | `brand_id`, `discount_value`, `revenue_rub` |
| `push_opened`, `push_unsubscribed` | клиент | *функции пока нет* | `push_type` |

Для событий из ещё не сделанных функций уже есть место в каталоге, а адрес `/api/events` их принимает. Когда функция появится, достаточно вызвать `track(...)`.

### 2.2 Воронка (`/funnel`)

| Шаг | Как считается |
| :--- | :--- |
| 1. Установка / первый запуск | Устройства с `app_open`. В веб-версии установки нет. Зарегистрированные пользователи, у которых `app_open` не дошёл, тоже учитываются |
| 2. Завершение онбординга | `onboarding_completed` |
| 3. Первый расчёт следа ⚠ | `footprint_calculated` |
| 4. Просмотр рекомендации | `recommendation_viewed` |
| 5. Активированный пользователь ⚠ | `recommendation_completed` или `challenge_joined` |
| 6. Возврат на 7-й день | Активность на 7-й день после регистрации или позже |

Для каждого шага выводятся конверсия из предыдущего шага, отсев и конверсия от начала. Знаком ⚠ отмечены критические точки из CustDev.

### 2.3 Дашборд

Данные для всех блоков дашборда из задания:

- тренд DAU/WAU/MAU и stickiness — `/summary` → `engagement`;
- когортные таблицы retention — `/retention` → `cohorts_by_week`;
- воронка — `/funnel`;
- ARPU/ARPPU и активации по брендам — `/summary` → `monetization`;
- NPS/CSAT/CES по сегментам — `/quality` → `by_segment`.

Если подключён Amplitude, эти же графики строятся там из событий: Retention Analysis, Funnel Analysis, Segmentation.

---

## 3. A/B-тест карточки рекомендации (`/ab-test`)

**Гипотеза:** если рядом со снижением CO₂ показывать сэкономленные деньги, доля выполнивших рекомендацию за 7 дней вырастет.

| Группа | Что видит пользователь |
| :--- | :--- |
| A (контроль) | Только «−N кг CO₂ в месяц» |
| B (тест) | «−N кг CO₂ в месяц» + «≈ N ₽ экономии в месяц» |

**Разбиение:** `sha256("recommendation_money:" + user_id)`, 50/50. Пользователь всегда остаётся в своей группе.

**Метрики:**

| Тип | Метрика | Поле |
| :--- | :--- | :--- |
| Основная (OEC) | Доля выполнивших ≥ 1 рекомендацию за 7 дней после первого показа | `completion_rate` |
| Вторичные | CTR карточки («Подробнее» / показы), retention D7, рекомендаций на пользователя | `ctr`, `retention_d7`, `recommendations_per_user` |
| Guardrail | CSAT после рекомендации, отписки от push | `guardrails` |

В основную метрику попадают только пользователи, у которых после первого показа уже прошло 7 дней (`in_analysis`).

**Размер выборки:** n = 2 × (1,96 + 0,84)² × 0,2368 / 0,07² ≈ **758 на группу** (считается в коде, проверяется тестом).

**Решение (`decision`):**

| Значение | Условие |
| :--- | :--- |
| `stop_guardrail_violated` | CSAT в группе B значимо ниже (p < 0,05) или отписок больше на > 2 п.п. — тест останавливается досрочно |
| `collecting_data` | В какой-то из групп меньше 758 пользователей. Результат не используется: запрет на подглядывание |
| `implement_B` | p < 0,05 и 95 % доверительный интервал разницы > 0 |
| `keep_A` | p < 0,05 и интервал < 0 |
| `no_significant_difference` | Иначе — повторить тест с уточнённой гипотезой |

Статистика: z-тест для двух долей. Для CSAT — сравнение средних (z-тест Уэлча). Результаты разбиты по срезам: автосинк / ручной ввод, новички (< 7 дней с регистрации) / вернувшиеся.

Проверка расчётов: `cd backend && npm run test:metrics`.

---

## 4. Технические метрики (`/api/metrics`, Prometheus)

| Метрика | Что показывает | Порог тревоги |
| :--- | :--- | :--- |
| `ecotrack_http_requests_total{method,route,status}` | Запросы | — |
| `ecotrack_http_request_duration_seconds` | Время ответа | p95 > 1 с за 5 мин |
| `ecotrack_http_errors_total{route}` | Ответы 5xx | Доля > 0,5 % — повод для отката (RELEASES.md, п. 5) |
| `ecotrack_active_users{window}` | DAU / WAU / MAU | — |
| `ecotrack_retention_ratio{day}` | Retention D1 / D7 / D30 | — |
| `ecotrack_registrations_total`, `ecotrack_logins_total`, `ecotrack_activities_created_total`, … | Счётчики событий с момента запуска | — |
| `ecotrack_process_*`, `ecotrack_nodejs_*` | Память, CPU, event loop | — |

```promql
# Доля ошибок 5xx
sum(rate(ecotrack_http_errors_total[5m])) / sum(rate(ecotrack_http_requests_total[5m]))
# p95 времени ответа
histogram_quantile(0.95, sum by (le) (rate(ecotrack_http_request_duration_seconds_bucket[5m])))
```

```yaml
# prometheus.yml
scrape_configs:
  - job_name: ecotrack-backend
    metrics_path: /api/metrics
    authorization:
      credentials: <METRICS_TOKEN>
    static_configs:
      - targets: ['localhost:4000']
```
