const STEPS = [
  {
    title: 'Как устроен EcoTrack',
    text: 'Приложение считает ваш углеродный след по трём категориям — транспорт, питание и энергия — и сравнивает его со средней недельной нормой. Вот короткий гид по экранам.'
  },
  {
    title: 'Дашборд',
    text: 'Главный экран. Кольцо показывает итог за 7 дней, ниже — разбивка по категориям и рекомендация дня: что изменить, чтобы снизить след быстрее всего.'
  },
  {
    title: 'Добавление активности',
    text: 'Открывается кнопкой «Добавить активность» или нижней вкладкой «Добавить». Выберите категорию, вид активности (например, поездка на машине) и количество — оно пересчитается в кг CO₂ автоматически.'
  },
  {
    title: 'Если нет связи с сервером',
    text: 'Приложение покажет отдельный экран и предложит повторить попытку или продолжить вводить данные вручную — они не потеряются.'
  },
  {
    title: 'Профиль и достижения',
    text: 'Здесь можно включить или выключить игровые элементы (баллы, значки) и выйти из аккаунта. Если геймификация включена — видны ваши достижения.'
  }
];

let current = 0;

function render() {
  const content = document.getElementById('guide-content');
  const dots = document.getElementById('guide-dots');
  const prevBtn = document.getElementById('guide-prev');
  const nextBtn = document.getElementById('guide-next');

  const step = STEPS[current];
  content.innerHTML = `<h2>${step.title}</h2><p>${step.text}</p>`;

  dots.innerHTML = STEPS.map((_, i) => `<span class="${i === current ? 'active' : ''}"></span>`).join('');

  prevBtn.style.visibility = current === 0 ? 'hidden' : 'visible';
  nextBtn.textContent = current === STEPS.length - 1 ? 'Понятно' : 'Далее';
}

export function openGuide() {
  current = 0;
  document.getElementById('guide-overlay').classList.remove('hidden');
  render();
}

function closeGuide() {
  document.getElementById('guide-overlay').classList.add('hidden');
}

export function initGuide() {
  document.getElementById('help-btn').onclick = openGuide;
  document.getElementById('guide-prev').onclick = () => {
    if (current > 0) { current -= 1; render(); }
  };
  document.getElementById('guide-next').onclick = () => {
    if (current === STEPS.length - 1) return closeGuide();
    current += 1;
    render();
  };
  document.getElementById('guide-overlay').onclick = (e) => {
    if (e.target.id === 'guide-overlay') closeGuide();
  };
}
