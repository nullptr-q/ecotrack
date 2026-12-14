function renderBottomNav(active) {
  const items = [
    { id: 'dashboard', href: 'dashboard.html', icon: '📊', label: 'След' },
    { id: 'add', href: 'add-activity.html', icon: '➕', label: 'Добавить' },
    { id: 'profile', href: 'profile.html', icon: '🏆', label: 'Профиль' },
  ];
  const nav = document.createElement('nav');
  nav.className = 'bottom-nav';
  nav.innerHTML = items
    .map(
      (i) =>
        `<a href="${i.href}" class="${i.id === active ? 'active' : ''}"><span class="icon">${i.icon}</span>${i.label}</a>`
    )
    .join('');
  document.querySelector('.app').appendChild(nav);
}
