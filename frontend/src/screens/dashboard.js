import { api } from '../api.js';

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
      <p>${data.recommendation}</p>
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
}
