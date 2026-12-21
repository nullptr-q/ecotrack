import { api, setToken } from '../api.js';
import { CATEGORY_LABELS, SUBTYPE_LABELS, AVATAR_OPTIONS } from '../labels.js';

function formatDate(sqliteDate) {
  if (!sqliteDate) return '';
  // SQLite отдаёт 'YYYY-MM-DD HH:MM:SS' — приводим к читаемому виду без хаков с часовыми поясами
  const [datePart] = sqliteDate.split(' ');
  const [y, m, d] = datePart.split('-');
  return `${d}.${m}.${y}`;
}

export async function renderProfile(container, navigate) {
  container.innerHTML = `<p>Загрузка...</p>`;

  let me, achievementsData, stats, activitiesData;
  try {
    [me, achievementsData, stats, activitiesData] = await Promise.all([
      api.me(),
      api.getAchievements(),
      api.getStats(),
      api.listActivities()
    ]);
  } catch (err) {
    if (err.isNetworkError) return navigate('offline');
    container.innerHTML = `<p class="error-text">${err.message}</p>`;
    return;
  }

  const user = me.user;
  const achievements = achievementsData.achievements;
  const activities = activitiesData.activities;
  let editingName = false;

  function draw() {
    const maxWeek = Math.max(1, ...stats.weekly_trend.map((w) => w.total_kg));

    container.innerHTML = `
      <div class="profile-header">
        <div class="avatar-circle">${user.avatar || '🌱'}</div>
        <div class="profile-header-text">
          ${editingName ? `
            <input id="name-input" type="text" value="${user.name}" style="margin-bottom:8px" />
          ` : `<h1 style="padding-right:0">${user.name}</h1>`}
          <p class="lede" style="margin-bottom:0">${user.email}</p>
        </div>
        <button class="icon-btn" id="edit-name-btn" aria-label="Изменить имя">${editingName ? '✓' : '✏️'}</button>
      </div>

      <hr class="divider" />

      <div class="section">
        <h2>Аватар</h2>
        <div class="avatar-grid">
          ${AVATAR_OPTIONS.map((a) => `
            <button class="avatar-option ${a === user.avatar ? 'selected' : ''}" data-avatar="${a}">${a}</button>
          `).join('')}
        </div>
      </div>

      <div class="section">
        <h2>Статистика</h2>
        <div class="stat-row"><span>Всего записей</span><span class="stat-value">${stats.total_activities}</span></div>
        <div class="stat-row"><span>След за всё время</span><span class="stat-value">${stats.total_co2_kg} кг</span></div>
        <div class="stat-row"><span>В среднем за неделю</span><span class="stat-value">${stats.avg_co2_per_week} кг</span></div>
        <div class="stat-row" style="margin-bottom:14px"><span>Достижения</span><span class="stat-value">${stats.achievements_earned} / ${stats.achievements_total}</span></div>

        ${stats.weekly_trend.length ? `
          <p style="font-size:13px;color:var(--forest-700);margin-bottom:8px">Последние недели</p>
          ${stats.weekly_trend.map((w) => `
            <div class="leaf-row">
              <div class="stat-row" style="font-size:12px">
                <span>${formatDate(w.week_start)}</span>
                <span class="stat-value">${w.total_kg} кг</span>
              </div>
              <div class="leaf-track">
                <div class="leaf-fill" style="width:${Math.round((w.total_kg / maxWeek) * 100)}%"></div>
              </div>
            </div>
          `).join('')}
        ` : `<p style="font-size:13px;color:var(--forest-700)">Пока недостаточно данных для графика по неделям.</p>`}
      </div>

      <hr class="divider" />

      <div class="toggle-row">
        <label class="switch">
          <input type="checkbox" id="gami-toggle" ${user.gamification_enabled ? 'checked' : ''} />
          <span class="slider"></span>
        </label>
        <span>Игровые элементы (баллы, значки)</span>
      </div>
      <p style="font-size:13px;margin-top:-6px">
        Можно отключить, если важнее точные цифры, чем геймификация.
      </p>

      ${user.gamification_enabled ? `
        <div class="section" style="margin-top:20px">
          <h2>Достижения</h2>
          <div class="achv-list">
            ${achievements.map((a) => `
              <div class="achv-item ${a.earned ? 'earned' : ''}">
                <div>
                  <strong>${a.title}</strong>
                  <div style="font-size:13px;color:var(--forest-700)">${a.description}</div>
                </div>
                <span class="badge ${a.earned ? 'ok' : 'warn'}">${a.earned ? 'получено' : 'в процессе'}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="section" style="margin-top:20px">
        <h2>История ввода</h2>
        ${activities.length ? `
          <div class="achv-list">
            ${activities.map((a) => `
              <div class="achv-item">
                <div>
                  <strong>${CATEGORY_LABELS[a.category] || a.category} · ${SUBTYPE_LABELS[a.subtype] || a.subtype}</strong>
                  <div style="font-size:13px;color:var(--forest-700)">${formatDate(a.created_at)} · ${a.amount} ${a.unit}</div>
                </div>
                <span class="badge ok">${a.co2_kg} кг</span>
              </div>
            `).join('')}
          </div>
        ` : `<p style="font-size:13px;color:var(--forest-700)">Записей пока нет — добавьте первую активность.</p>`}
      </div>

      <button class="btn secondary" id="logout" style="margin-top:24px">Выйти</button>
    `;

    bindEvents();
  }

  function bindEvents() {
    document.getElementById('edit-name-btn').onclick = async () => {
      if (editingName) {
        const input = document.getElementById('name-input');
        const newName = input.value.trim();
        if (newName && newName !== user.name) {
          try {
            await api.updateSettings({ name: newName });
            user.name = newName;
          } catch (err) {
            if (err.isNetworkError) return navigate('offline');
          }
        }
        editingName = false;
      } else {
        editingName = true;
      }
      draw();
    };

    document.querySelectorAll('.avatar-option').forEach((btn) => {
      btn.onclick = async () => {
        const avatar = btn.dataset.avatar;
        if (avatar === user.avatar) return;
        try {
          await api.updateSettings({ avatar });
          user.avatar = avatar;
          draw();
        } catch (err) {
          if (err.isNetworkError) return navigate('offline');
        }
      };
    });

    document.getElementById('gami-toggle').onchange = async (e) => {
      try {
        await api.updateSettings({ gamification_enabled: e.target.checked });
        user.gamification_enabled = e.target.checked;
        draw();
      } catch (err) {
        if (err.isNetworkError) return navigate('offline');
      }
    };

    document.getElementById('logout').onclick = () => {
      setToken(null);
      navigate('onboarding');
    };
  }

  draw();
}
