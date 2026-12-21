import { api } from '../api.js';
import { CATEGORY_LABELS } from '../labels.js';

const RING_RADIUS = 74;
const RING_RADIUS_2 = 58;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const RING_CIRCUMFERENCE_2 = 2 * Math.PI * RING_RADIUS_2;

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

  // Первый круг — прогресс до нормы (0-100%). Если норма превышена,
  // круг остаётся полностью залит, а остаток показывает второй, внутренний круг.
  const ratio = data.total_kg / data.benchmark_kg;
  const pctOuter = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  const overshootRatio = Math.max(0, ratio - 1);
  const pctInner = Math.max(0, Math.min(100, Math.round(overshootRatio * 100)));
  const isOvershooting = overshootRatio > 0;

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
          ${isOvershooting ? `
            <circle class="ring-bg-2" cx="84" cy="84" r="${RING_RADIUS_2}" />
            <circle
              class="ring-fill-2" cx="84" cy="84" r="${RING_RADIUS_2}"
              stroke-dasharray="${RING_CIRCUMFERENCE_2}"
              stroke-dashoffset="${RING_CIRCUMFERENCE_2}"
              id="ring-fill-2"
            />
          ` : ''}
        </svg>
        <div class="ring-center">
          <span class="ring-number">${data.total_kg}</span>
          <span class="ring-label">кг CO₂ за 7 дней</span>
          ${isOvershooting ? `<span class="ring-sublabel">+${Math.round(overshootRatio * 100)}% сверх нормы</span>` : ''}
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
        Если след превышает недельную норму, внешнее кольцо остаётся полностью залитым, а внутреннее
        показывает, насколько именно вы её превысили — это и есть "второй круг".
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

  // Заполнение колец при загрузке: сначала внешний круг, затем (если норма
  // превышена) внутренний — создаёт ощущение "второго круга" после нормы.
  requestAnimationFrame(() => {
    const ring = document.getElementById('ring-fill');
    const offset = RING_CIRCUMFERENCE - (pctOuter / 100) * RING_CIRCUMFERENCE;
    ring.style.strokeDashoffset = String(offset);

    const ring2 = document.getElementById('ring-fill-2');
    if (ring2) {
      const offset2 = RING_CIRCUMFERENCE_2 - (pctInner / 100) * RING_CIRCUMFERENCE_2;
      ring2.style.strokeDashoffset = String(offset2);
    }
  });

  document.getElementById('how-calculated').onclick = () => {
    const box = document.getElementById('calc-explainer');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
  };
  document.getElementById('go-add').onclick = () => navigate('add');
}
