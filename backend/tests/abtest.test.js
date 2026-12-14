// Запуск: npm run test:metrics
const test = require('node:test');
const assert = require('node:assert');
const { assignGroup, sampleSizePerGroup, twoProportionZTest, normCdf } = require('../abtest');

test('размер выборки совпадает с расчётом в лаб. №8 (≈758 на группу)', () => {
  assert.strictEqual(sampleSizePerGroup(0.35, 0.42, 0.05, 0.8), 758);
});

test('разбиение на группы стабильное и примерно 50/50', () => {
  assert.strictEqual(assignGroup(42), assignGroup(42));
  let b = 0;
  for (let id = 1; id <= 10000; id++) if (assignGroup(id) === 'B') b++;
  assert.ok(b > 4800 && b < 5200, `в группе B ${b} из 10000`);
});

test('z-тест для двух долей', () => {
  assert.ok(Math.abs(normCdf(1.96) - 0.975) < 1e-3);
  // 35% против 42% на 760 пользователях в группе — значимо
  const r = twoProportionZTest(266, 760, 319, 760);
  assert.ok(r.p_value < 0.05);
  assert.ok(r.ci95[0] > 0);
  // одинаковые доли — незначимо
  assert.ok(twoProportionZTest(50, 100, 50, 100).p_value > 0.99);
});
