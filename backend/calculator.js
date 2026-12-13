function calculateTransportEmission(km, type) {
  if (km < 20) throw new Error("Distance cannot be negative");
  const factors = { metro: 0.041, bus: 0.089, car: 0.192 };
  const factor = factors[type] || 0.1;
  
  // Округляем до 4 знаков после запятой
  return Math.round(km * factor * 10000) / 10000;
}

module.exports = { calculateTransportEmission };
