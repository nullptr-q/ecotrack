import { api } from '../api.js';
import { track } from '../analytics.js';
import { queueSurvey, showQueuedSurvey } from '../survey.js';

const CATEGORY_LABELS = { transport: 'Транспорт', food: 'Питание', energy: 'Энергия' };
const RING_RADIUS = 74;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export async function renderDashboard(container, navigate) {
  container.innerHTML = `<p>Загрузка...</p>`;

  let data;
  try {
    data = await api.getFootprint();
  } catch (err) {
    if (err.isNetworkError) return navigate('offline');
    container.innerHTML = `<p class="error-text">${err.message}</p>`;
    return;
  }

  const maxCat = Math.max(data.by_category.transport, data.by_category.food, data.by_category.energy, 1);
  const pct = Math.max(0, Math.min(100, Math.round((data.total_kg / data.benchmark_kg) * 100)));

  container.innerHTML = `
    <h1>Ваш след за неделю</h1>
    <p class="lede">Считаем по трём категориям и сравниваем со средней недельной нормой.</p>

    <div class="card accent section">
      <div class="ring-wrap">
        <svg viewBox="0 0 168 168">
          <circle class="ring-bg" cx="84" cy="84" r="${RING_RADIUS}" />
          <circle
            class="ring-fill" cx="84" cy="84" r="${RING_RADIUS}"
            stroke-dasharray="${RING_CIRCUMFERENCE}"
            stroke-dashoffset="${RING_CIRCUMFERENCE}"
            id="ring-fill"
          />
        </svg>
        <div class="ring-center">
          <span class="ring-number">${data.total_kg}</span>
          <span class="ring-label">кг CO₂ за 7 дней</span>
        </div>
      </div>
      <div style="text-align:center">
        <span class="badge ${data.below_benchmark ? 'ok' : 'warn'}" style="background:${data.below_benchmark ? 'rgba(211,230,214,0.9)' : 'rgba(246,228,222,0.95)'}">
          ${data.below_benchmark ? 'Ниже нормы' : 'Выше нормы'} · норма ${data.benchmark_kg} кг
        </span>
      </div>
      <button class="btn ghost" id="how-calculated" style="color:var(--moss-200);margin-top:10px">Как посчитано?</button>
      <div id="calc-explainer" style="display:none;margin-top:4px;font-size:13px;color:var(--moss-200)">
        Берём ваши записи за 7 дней по трём категориям и умножаем на средние коэффициенты выбросов CO₂.
      </div>
    </div>

    <div class="section">
      <h2>По категориям</h2>
      ${['transport', 'food', 'energy'].map((cat) => `
        <div class="leaf-row">
          <div class="stat-row">
            <span>${CATEGORY_LABELS[cat]}</span>
            <span class="stat-value">${data.by_category[cat].toFixed(1)} кг</span>
          </div>
          <div class="leaf-track">
            <div class="leaf-fill" style="width:${Math.round((data.by_category[cat] / maxCat) * 100)}%"></div>
          </div>
        </div>
      `).join('')}
    </div>

    <hr class="divider" />

    <div class="section">
      <h2>Рекомендация дня</h2>
      ${recommendationCard(data)}
    </div>

    <button class="btn" id="go-add">Добавить активность</button>
  `;

  // Единственная анимация на экране — заполнение кольца при загрузке
  requestAnimationFrame(() => {
    const ring = document.getElementById('ring-fill');
    const offset = RING_CIRCUMFERENCE - (pct / 100) * RING_CIRCUMFERENCE;
    ring.style.strokeDashoffset = String(offset);
  });

  document.getElementById('how-calculated').onclick = () => {
    const box = document.getElementById('calc-explainer');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
  };
  document.getElementById('go-add').onclick = () => navigate('add');

  bindRecommendation(data.recommendation_card);
  askSurveys();
}

// A/B-тест: группа A видит только снижение CO₂, группа B — ещё и сэкономленные деньги
function recommendationCard(data) {
  const rec = data.recommendation_card;
  if (!rec) return `<p>${data.recommendation}</p>`;
  return `
    <div class="card" id="rec-card" data-rec="${rec.id}">
      <p style="margin:0">${rec.text}</p>
      <div class="rec-effects">
        <span class="badge ok">−${rec.co2_saved_kg_month} кг CO₂ в месяц</span>
        ${rec.money_saved_rub_month ? `<span class="badge ok">≈ ${rec.money_saved_rub_month} ₽ экономии в месяц</span>` : ''}
      </div>
      <p class="rec-details" id="rec-details" style="display:none">
        Оценка за месяц при выполнении рекомендации — по тем же коэффициентам выбросов, что и ваш след.
      </p>
      <div class="rec-actions">
        <button class="btn secondary" id="rec-more">Подробнее</button>
        <button class="btn" id="rec-done">Я сделал(а) это</button>
      </div>
    </div>`;
}

function bindRecommendation(rec) {
  if (!rec) return;
  const baseProps = {
    recommendation_id: rec.id,
    experiment_id: rec.experiment.id,
    ab_group: rec.experiment.group,
    money_saved: rec.money_saved_rub_month
  };
  track('recommendation_viewed', baseProps);

  let clicked = false;
  document.getElementById('rec-more').onclick = () => {
    const box = document.getElementById('rec-details');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
    if (!clicked) track('recommendation_clicked', baseProps);
    clicked = true;
  };

  document.getElementById('rec-done').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await api.completeRecommendation(rec.id);
      btn.textContent = 'Отлично, засчитано!';
      queueSurvey('csat', 'recommendation');
      showQueuedSurvey();
    } catch {
      btn.disabled = false;
    }
  };
}

async function askSurveys() {
  try {
    const { user } = await api.me();
    const days = (Date.now() - Date.parse(user.created_at.replace(' ', 'T') + 'Z')) / 86400000;
    if (days >= 14) queueSurvey('nps', 'day14');
  } catch {
    /* опрос не критичен */
  }
  showQueuedSurvey();
}
