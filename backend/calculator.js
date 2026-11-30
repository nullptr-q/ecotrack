function calculateTransportEmission(km, type) {
  if (km < 0) throw new Error("Distance cannot be negative");
  const factors = { metro: 0.041, bus: 0.089, car: 0.192 };
  return km * (factors[type] || 0.1);
}

module.exports = { calculateTransportEmission };
