import { api, setToken } from '../api.js';
import { queueSurvey } from '../survey.js';

export function renderOnboarding(container, navigate) {
  let mode = 'register';

  function draw() {
    container.innerHTML = `
      <h1>EcoTrack</h1>
      <p class="lede">Узнайте свой углеродный след за 2 минуты и получайте простые шаги, чтобы его снизить.</p>

      <hr class="divider" />

      <h2>${mode === 'register' ? 'Создать аккаунт' : 'Войти'}</h2>
      <form id="auth-form">
        ${mode === 'register' ? `
          <label for="name">Имя</label>
          <input id="name" type="text" placeholder="Как вас зовут" required />
        ` : ''}
        <label for="email">Email</label>
        <input id="email" type="email" placeholder="you@example.com" required />
        <label for="password">Пароль</label>
        <input id="password" type="password" placeholder="Минимум 6 символов" minlength="6" required />
        <div id="auth-error" class="error-text" style="display:none"></div>
        <button class="btn" type="submit">${mode === 'register' ? 'Начать' : 'Войти'}</button>
      </form>
      <p style="text-align:center;margin-top:14px">
        <button class="btn ghost" id="switch-mode">
          ${mode === 'register' ? 'У меня уже есть аккаунт' : 'Создать новый аккаунт'}
        </button>
      </p>
    `;

    document.getElementById('switch-mode').onclick = () => {
      mode = mode === 'register' ? 'login' : 'register';
      draw();
    };

    document.getElementById('auth-form').onsubmit = async (e) => {
      e.preventDefault();
      const errorBox = document.getElementById('auth-error');
      errorBox.style.display = 'none';

      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const name = mode === 'register' ? document.getElementById('name').value.trim() : undefined;

      try {
        const data = mode === 'register'
          ? await api.register({ email, password, name })
          : await api.login({ email, password });
        setToken(data.token);
        if (mode === 'register') queueSurvey('ces', 'onboarding');
        navigate('dashboard');
      } catch (err) {
        errorBox.textContent = err.isNetworkError
          ? 'Нет связи с сервером. Проверьте подключение и попробуйте снова.'
          : err.message;
        errorBox.style.display = 'block';
      }
    };
  }

  draw();
}
