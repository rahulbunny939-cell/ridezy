// Prices for each km. These are the starting ones: admins change min, initial and max in Manage, Prices.
export const RATES = {
  Car: { maxSeats: 6, min: 3.5, max: 6.5, step: 0.5, initial: 5 },
  Bike: { maxSeats: 1, min: 3, max: 5, step: 0.5, initial: 4 },
};
const VEHICLES = Object.keys(RATES);

// The saved prices on top of the fixed seat limits and steps.
export const withRates = (saved) => Object.fromEntries(VEHICLES.map((v) => [v, { ...RATES[v], ...saved?.[v] }]));

// Says what is wrong with new prices, or nothing when they're fine.
export function ratesProblem(rates) {
  const all = VEHICLES.flatMap((v) => [rates[v].min, rates[v].initial, rates[v].max]);
  if (!all.every((n) => Number.isFinite(n) && n > 0 && Number.isInteger(n * 2))) return 'Use steps of 50 paise, like 5.50.';
  if (all.some((n) => n > 50)) return 'Keep every price at ₹50 or less.';
  if (VEHICLES.some((v) => rates[v].min > rates[v].initial || rates[v].initial > rates[v].max)) return 'Suggested must sit between lowest and highest.';
  return '';
}

const NAMES = { min: 'lowest', initial: 'suggested', max: 'highest' };
const rupees = (n) => `₹${n.toFixed(2)}`;
// What changed between two sets of prices, as [name, change] pairs.
export const ratesDiff = (was, now) => VEHICLES.flatMap((v) => Object.keys(NAMES).filter((k) => was[v][k] !== now[v][k])
  .map((k) => [`${v}, ${NAMES[k]}`, `${rupees(was[v][k])} to ${rupees(now[v][k])}`]));

export function validRate(rate, vehicle, rates = RATES) {
  const limits = rates[vehicle];
  if (!limits) return false;
  return Number.isFinite(rate) && rate >= limits.min && rate <= limits.max && Number.isInteger(rate / limits.step);
}

export function pricingFields(distanceKm, rate, seats, vehicle, rates = RATES) {
  const limits = rates[vehicle];
  if (!validRate(rate, vehicle, rates) || !Number.isFinite(distanceKm) || distanceKm <= 0 ||
      !Number.isInteger(seats) || seats < 1 || seats > limits.maxSeats) return null;
  const amount = value => Math.round(Math.round(distanceKm * 1000) * value / 1000);
  const price = amount(rate);
  return { rate_per_km: rate, price_per_seat: price, ride_total: price * seats,
    minimum_fare: amount(limits.min), maximum_fare: amount(limits.max) };
}

// The old rate while it's still allowed, otherwise the suggested one.
export const rateNow = (rate, vehicle, rates) => (validRate(rate, vehicle, rates) ? rate : rates[vehicle]?.initial);

export function reductionFloor(ride) {
  return Math.max(ride.minimum_fare ?? 0, Math.round(ride.price_per_seat * 0.72));
}
