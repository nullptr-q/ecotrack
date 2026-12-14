// Опросы качества (лаб. №8, раздел 1.3): NPS (0–10), CSAT (1–5), CES (1–7).
// Не больше одного опроса за сессию; отвеченные и пропущенные опросы повторно не показываются.
import { api } from './api.js';

const QUESTIONS = {
  nps: { min: 0, max: 10, text: 'Насколько вероятно, что вы порекомендуете EcoTrack друзьям?', low: 'Точно нет', high: 'Обязательно' },
  csat: { min: 1, max: 5, text: 'Насколько вы довольны?', low: 'Совсем нет', high: 'Очень доволен' },
  ces: { min: 1, max: 7, text: 'Насколько легко было это сделать?', low: 'Очень сложно', high: 'Очень легко' }
};

const CONTEXT_TEXT = {
  onboarding: 'Как прошла регистрация?',
  manual_input: 'Вы только что ввели данные вручную.',
  first_footprint: 'Мы посчитали ваш первый углеродный след.',
  recommendation: 'Вы выполнили рекомендацию.',
  day14: 'Вы с нами уже две недели!'
};

const QUEUE_KEY = 'ecotrack_survey_queue';
const SKIPPED_KEY = 'ecotrack_survey_skipped';
const SHOWN_KEY = 'ecotrack_survey_shown_this_session';

const readJson = (storage, key) => JSON.parse(storage.getItem(key) || '[]');

/** Запомнить, что после действия стоит задать вопрос (покажем на следующем экране) */
export function queueSurvey(kind, context) {
  const queue = readJson(sessionStorage, QUEUE_KEY);
  const key = `${kind}:${context}`;
  if (!queue.includes(key)) queue.push(key);
  sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

/** Показать первый неотвеченный опрос из очереди (если в этой сессии ещё не спрашивали) */
export async function showQueuedSurvey() {
  if (sessionStorage.getItem(SHOWN_KEY)) return;
  const queue = readJson(sessionStorage, QUEUE_KEY);
  if (!queue.length) return;

  let answered = [];
  try {
    answered = (await api.answeredSurveys()).answered;
  } catch {
    return;
  }
  const skipped = readJson(localStorage, SKIPPED_KEY);
  const next = queue.find((k) => !answered.includes(k) && !skipped.includes(k));
  sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queue.filter((k) => k !== next && !answered.includes(k))));
  if (!next) return;

  const [kind, context] = next.split(':');
  sessionStorage.setItem(SHOWN_KEY, '1');
  openSurvey(kind, context);
}

function openSurvey(kind, context) {
  const q = QUESTIONS[kind];
  const overlay = document.createElement('div');
  overlay.className = 'guide-overlay';
  const scores = [];
  for (let s = q.min; s <= q.max; s++) scores.push(s);

  overlay.innerHTML = `
    <div class="guide-modal survey-modal" role="dialog" aria-label="Короткий опрос">
      <p style="margin-top:0;font-size:13px">${CONTEXT_TEXT[context] || ''}</p>
      <h2>${q.text}</h2>
      <div class="survey-scale">
        ${scores.map((s) => `<button class="survey-score" data-score="${s}">${s}</button>`).join('')}
      </div>
      <div class="survey-legend"><span>${q.low}</span><span>${q.high}</span></div>
      <button class="btn ghost" id="survey-skip" style="margin-top:12px">Пропустить</button>
    </div>`;
  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector('#survey-skip').onclick = () => {
    const skipped = readJson(localStorage, SKIPPED_KEY);
    skipped.push(`${kind}:${context}`);
    localStorage.setItem(SKIPPED_KEY, JSON.stringify(skipped));
    close();
  };
  overlay.querySelectorAll('.survey-score').forEach((btn) => {
    btn.onclick = async () => {
      overlay.querySelector('.survey-modal').innerHTML = '<h2>Спасибо за ответ!</h2>';
      setTimeout(close, 1200);
      try {
        await api.sendFeedback({ kind, score: Number(btn.dataset.score), context });
      } catch {
        /* не мешаем пользователю, если отправить не удалось */
      }
    };
  });
}
