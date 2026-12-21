// Упрощённые коэффициенты выбросов CO2 (кг) для MVP.
// В проде — вынести в отдельную таблицу с источниками методологии.

const FACTORS = {
  transport: {
    motorcycle: 0.103,   // кг CO2 на км
    car: 0.192,
    car_diesel: 0.171,
    electric_car: 0.053,
    bus: 0.105,
    train: 0.041,
    bike: 0,
    walk: 0,
    unit: 'км'
  },
  food: {
    meat_meal: 3.3,    // кг CO2 за приём пищи
    vegetarian_meal: 1.5,
    vegan_meal: 0.9,
    unit: 'приём пищи'
  },
  energy: {
    electricity: 0.4,  // кг CO2 на кВт·ч (усреднённый коэффициент сети)
    unit: 'кВт·ч'
  }
};

// Условная недельная норма для сравнения на дашборде (кг CO2 / неделю)
const WEEKLY_BENCHMARK_KG = 95;

function calcCO2(category, subtype, amount) {
  const group = FACTORS[category];
  if (!group) throw new Error('Unknown category: ' + category);
  const factor = group[subtype];
  if (factor === undefined) throw new Error('Unknown subtype: ' + subtype);
  return Math.round(factor * amount * 100) / 100;
}

module.exports = { FACTORS, WEEKLY_BENCHMARK_KG, calcCO2 };
