export const RATES = {
  Car: { maxSeats: 6, min: 3.5, max: 6.5, step: 0.5, initial: 5 },
  Bike: { maxSeats: 1, min: 3, max: 5, step: 0.5, initial: 4 },
};

export function validRate(rate, vehicle) {
  const limits = RATES[vehicle];
  if (!limits) return false;
  return Number.isFinite(rate) && rate >= limits.min && rate <= limits.max && Number.isInteger(rate / limits.step);
}

export function pricingFields(distanceKm, rate, seats, vehicle) {
  const limits = RATES[vehicle];
  if (!validRate(rate, vehicle) || !Number.isFinite(distanceKm) || distanceKm <= 0 ||
      !Number.isInteger(seats) || seats < 1 || seats > limits.maxSeats) return null;
  const amount = value => Math.round(Math.round(distanceKm * 1000) * value / 1000);
  const price = amount(rate);
  return { rate_per_km: rate, price_per_seat: price, ride_total: price * seats,
    minimum_fare: amount(limits.min), maximum_fare: amount(limits.max) };
}

export function reductionFloor(ride) {
  return Math.max(ride.minimum_fare ?? 0, Math.round(ride.price_per_seat * 0.72));
}
