// A/B-тест карточки рекомендации (лаб. №8, раздел 3).
// A — только снижение CO2, B — снижение CO2 + сэкономленные деньги (₽/мес).

const crypto = require('crypto');

const EXPERIMENT = {
  id: 'recommendation_money',
  hypothesis:
    'Если показывать сэкономленные деньги рядом со снижением CO2, доля выполнивших рекомендацию за 7 дней вырастет',
  baseline_rate: 0.35, // p1 — ожидаемая конверсия группы A
  expected_rate: 0.42, // p2 — ожидаемая конверсия группы B (MDE = 7 п.п.)
  alpha: 0.05,
  power: 0.8,
  conversion_window_days: 7,
  planned_duration_days: 38 // 31 день набора + 7 дней окна (план — 5–6 недель)
};

// Детерминированное разбиение 50/50: пользователь всегда попадает в одну и ту же группу
function assignGroup(userId, experimentId = EXPERIMENT.id) {
  const hash = crypto.createHash('sha256').update(`${experimentId}:${userId}`).digest();
  return hash[0] % 2 === 0 ? 'A' : 'B';
}

// ---------- Статистика ----------

// Функция распределения стандартного нормального закона (аппроксимация Абрамовица–Стиган, точность ~1e-7)
function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p =
    d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - p : p;
}

// Обратная функция (для z_{α/2} и z_β), метод Акляма
function normInv(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let q, r;
  if (p < pl) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) return -normInv(1 - p);
  q = p - 0.5;
  r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Размер выборки на группу: n = 2 (z_{α/2} + z_β)² p̄(1−p̄) / (p1−p2)² */
function sampleSizePerGroup(p1, p2, alpha = 0.05, power = 0.8, roundZ = true) {
  let zA = normInv(1 - alpha / 2);
  let zB = normInv(power);
  if (roundZ) {
    // как в методичке: 1,96 и 0,84
    zA = Math.round(zA * 100) / 100;
    zB = Math.round(zB * 100) / 100;
  }
  const pBar = (p1 + p2) / 2;
  return Math.ceil((2 * (zA + zB) ** 2 * pBar * (1 - pBar)) / (p1 - p2) ** 2);
}

/** z-тест для двух долей + 95% доверительный интервал разницы (B − A) */
function twoProportionZTest(convA, nA, convB, nB, alpha = 0.05) {
  if (nA === 0 || nB === 0) return null;
  const pA = convA / nA;
  const pB = convB / nB;
  const pPool = (convA + convB) / (nA + nB);
  const sePool = Math.sqrt(pPool * (1 - pPool) * (1 / nA + 1 / nB));
  const z = sePool > 0 ? (pB - pA) / sePool : 0;
  const pValue = 2 * (1 - normCdf(Math.abs(z)));
  const se = Math.sqrt((pA * (1 - pA)) / nA + (pB * (1 - pB)) / nB);
  const zCrit = normInv(1 - alpha / 2);
  return {
    diff: pB - pA,
    z,
    p_value: pValue,
    ci95: [pB - pA - zCrit * se, pB - pA + zCrit * se]
  };
}

/** Сравнение средних (для guardrail CSAT): z-тест Уэлча для больших выборок */
function meanDiffTest(a, b) {
  if (a.length < 2 || b.length < 2) return null;
  const mean = (x) => x.reduce((s, v) => s + v, 0) / x.length;
  const variance = (x, m) => x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1);
  const mA = mean(a);
  const mB = mean(b);
  const se = Math.sqrt(variance(a, mA) / a.length + variance(b, mB) / b.length);
  const z = se > 0 ? (mB - mA) / se : 0;
  return { mean_a: mA, mean_b: mB, diff: mB - mA, z, p_value: 2 * (1 - normCdf(Math.abs(z))) };
}

module.exports = {
  EXPERIMENT,
  assignGroup,
  normCdf,
  normInv,
  sampleSizePerGroup,
  twoProportionZTest,
  meanDiffTest
};
