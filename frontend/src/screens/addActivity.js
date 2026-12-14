import { api } from '../api.js';
import { queueSurvey } from '../survey.js';

const SUBTYPES = {
  transport: [
    { value: 'car', label: 'Машина (км)' },
    { value: 'bus', label: 'Автобус (км)' },
    { value: 'train', label: 'Электричка/метро (км)' },
    { value: 'bike', label: 'Велосипед (км)' },
    { value: 'walk', label: 'Пешком (км)' }
  ],
  food: [
    { value: 'meat_meal', label: 'Приём пищи с мясом' },
    { value: 'vegetarian_meal', label: 'Вегетарианский приём пищи' },
    { value: 'vegan_meal', label: 'Веганский приём пищи' }
  ],
  energy: [{ value: 'electricity', label: 'Электричество (кВт·ч)' }]
};

export function renderAddActivity(container, navigate) {
  let category = 'transport';

  function draw() {
    container.innerHTML = `
      <h1>Добавить активность</h1>

      <div class="stat-row section" style="align-items:center">
        <span>Статус синхронизации</span>
        <span class="badge warn">Ручной ввод</span>
      </div>
      <p style="font-size:13px;margin-top:-10px;color:var(--forest-700)">
        Автосинхронизация с Google Fit и умными счётчиками подключается в настройках профиля.
        Пока недоступна — вводите вручную, это тоже учитывается в вашем следе.
      </p>

      <hr class="divider" />

      <form id="activity-form">
        <label for="category">Категория</label>
        <select id="category">
          <option value="transport" ${category === 'transport' ? 'selected' : ''}>Транспорт</option>
          <option value="food" ${category === 'food' ? 'selected' : ''}>Питание</option>
          <option value="energy" ${category === 'energy' ? 'selected' : ''}>Энергия</option>
        </select>

        <label for="subtype">Вид</label>
        <select id="subtype">
          ${SUBTYPES[category].map((s) => `<option value="${s.value}">${s.label}</option>`).join('')}
        </select>

        <label for="amount">Количество</label>
        <input id="amount" type="number" min="0" step="0.1" placeholder="Например, 5" required />

        <div id="add-error" class="error-text" style="display:none"></div>
        <button class="btn" type="submit">Сохранить</button>
      </form>
    `;

    document.getElementById('category').onchange = (e) => {
      category = e.target.value;
      draw();
    };

    document.getElementById('activity-form').onsubmit = async (e) => {
      e.preventDefault();
      const errorBox = document.getElementById('add-error');
      errorBox.style.display = 'none';

      const subtype = document.getElementById('subtype').value;
      const amount = parseFloat(document.getElementById('amount').value);

      if (!amount || amount <= 0) {
        errorBox.textContent = 'Введите количество больше нуля.';
        errorBox.style.display = 'block';
        return;
      }

      try {
        await api.addActivity({ category, subtype, amount, synced_manually: true });
        // Первая запись -> CSAT про первый расчёт следа, дальше -> CES про ручной ввод
        const { activities } = await api.listActivities().catch(() => ({ activities: [] }));
        queueSurvey(activities.length === 1 ? 'csat' : 'ces', activities.length === 1 ? 'first_footprint' : 'manual_input');
        navigate('dashboard');
      } catch (err) {
        if (err.isNetworkError) return navigate('offline');
        errorBox.textContent = err.message;
        errorBox.style.display = 'block';
      }
    };
  }

  draw();
}
