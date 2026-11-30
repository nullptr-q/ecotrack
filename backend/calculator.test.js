const { calculateTransportEmission } = require('./calculator');

test('calculates metro emissions correctly', () => {
  expect(calculateTransportEmission(10, 'metro')).toBeCloseTo(0.41);
});

test('throws error on negative distance', () => {
  expect(() => calculateTransportEmission(-5, 'metro')).toThrow();
});
