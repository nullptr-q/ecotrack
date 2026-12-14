import './style.css';
import { renderOnboarding } from './screens/onboarding.js';
import { renderDashboard } from './screens/dashboard.js';
import { renderAddActivity } from './screens/addActivity.js';
import { renderOffline } from './screens/offline.js';
import { renderProfile } from './screens/profile.js';
import { initGuide } from './guide.js';
import { track } from './analytics.js';

const app = document.getElementById('app');
const bottomNav = document.getElementById('bottom-nav');
const navIndicator = document.getElementById('nav-indicator');

const PROTECTED_ROUTES = ['dashboard', 'add', 'profile'];
const NAV_ROUTES = ['dashboard', 'add', 'profile'];

function hasToken() {
  return !!localStorage.getItem('ecotrack_token');
}

function navigate(route) {
  window.location.hash = `#${route}`;
}

function moveIndicatorTo(btn) {
  if (!btn) {
    navIndicator.style.width = '0px';
    return;
  }
  const navRect = bottomNav.getBoundingClientRect();
  const btnRect = btn.getBoundingClientRect();
  navIndicator.style.width = `${btnRect.width - 8}px`;
  navIndicator.style.transform = `translateX(${btnRect.left - navRect.left + 4}px)`;
}

function updateNav(route) {
  const show = NAV_ROUTES.includes(route);
  bottomNav.classList.toggle('hidden', !show);

  let activeBtn = null;
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const isActive = btn.dataset.route === route;
    btn.classList.toggle('active', isActive);
    if (isActive) activeBtn = btn;
  });

  if (show) {
    // ждём кадр, чтобы getBoundingClientRect взял актуальные размеры после показа nav
    requestAnimationFrame(() => moveIndicatorTo(activeBtn));
  }
}

function renderRoute() {
  let route = (window.location.hash || '#onboarding').replace('#', '');

  if (PROTECTED_ROUTES.includes(route) && !hasToken()) {
    route = 'onboarding';
    window.location.hash = '#onboarding';
  }
  if (route === 'onboarding' && hasToken()) {
    route = 'dashboard';
    window.location.hash = '#dashboard';
  }

  updateNav(route);

  switch (route) {
    case 'dashboard':
      renderDashboard(app, navigate);
      break;
    case 'add':
      renderAddActivity(app, navigate);
      break;
    case 'offline':
      renderOffline(app, navigate);
      break;
    case 'profile':
      renderProfile(app, navigate);
      break;
    case 'onboarding':
    default:
      renderOnboarding(app, navigate);
  }
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.onclick = () => navigate(btn.dataset.route);
});

window.addEventListener('hashchange', renderRoute);
window.addEventListener('resize', () => {
  const activeBtn = document.querySelector('.nav-btn.active');
  if (activeBtn) moveIndicatorTo(activeBtn);
});

initGuide();
track('app_open', { screen: (window.location.hash || '#onboarding').slice(1) });
renderRoute();
