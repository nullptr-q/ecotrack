import { api, setToken } from '../api.js';

export async function renderProfile(container, navigate) {
  container.innerHTML = `<p>Загрузка...</p>`;

  let me, achievementsData;
  try {
    [me, achievementsData] = await Promise.all([api.me(), api.getAchievements()]);
  } catch (err) {
    if (err.isNetworkError) return navigate('offline');
    container.innerHTML = `<p class="error-text">${err.message}</p>`;
    return;
  }

  const user = me.user;
  const achievements = achievementsData.achievements;

  container.innerHTML = `
    <h1>${user.name}</h1>
    <p class="lede">${user.email}</p>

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

    <button class="btn secondary" id="logout" style="margin-top:24px">Выйти</button>
  `;

  document.getElementById('gami-toggle').onchange = async (e) => {
    try {
      await api.updateSettings({ gamification_enabled: e.target.checked });
      renderProfile(container, navigate);
    } catch (err) {
      if (err.isNetworkError) return navigate('offline');
    }
  };

  document.getElementById('logout').onclick = () => {
    setToken(null);
    navigate('onboarding');
  };
}
