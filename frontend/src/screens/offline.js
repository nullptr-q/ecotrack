export function renderOffline(container, navigate) {
  container.innerHTML = `
    <div class="offline-box">
      <h1>Нет связи с сервером</h1>
      <p>Похоже, пропало подключение к интернету или сервер временно недоступен.
         Ваши данные не потеряны — можно продолжить вводить активности вручную,
         они синхронизируются, как только связь восстановится.</p>
      <button class="btn" id="retry">Попробовать снова</button>
      <button class="btn secondary" id="manual" style="margin-top:10px">Ввести вручную</button>
    </div>
  `;

  document.getElementById('retry').onclick = () => navigate('dashboard');
  document.getElementById('manual').onclick = () => navigate('add');
}
