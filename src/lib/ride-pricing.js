// Prices for each km. These are the starting ones: admins change min, initial and max in Manage, Prices.
function table(car, bike, step = 0.25) {
  const limits = (maxSeats, [min, initial, max]) => ({maxSeats,min,initial,max,step});
  return {Car:limits(6,car), Bike:limits(1,bike)};
}
export const CATEGORIES = {
  Metro: table([3.5,4.5,5.5],[2,3,4]),
  Regional: table([2,2.75,3.5],[1.25,1.75,2.25]),
  Intercity: table([1.5,2.3,3],[1,1.5,2],0.1),
};
export const RATES = CATEGORIES.Metro;
const onStep = (n,step) => Math.abs(n/step - Math.round(n/step)) < 1e-9;
const VEHICLES = Object.keys(RATES);

// The saved prices on top of the fixed seat limits and steps.
export const withRates = (saved, category="Metro") => Object.fromEntries(VEHICLES.map((v) => [v, { ...CATEGORIES[category][v], ...saved?.[v], step:CATEGORIES[category][v].step, maxSeats:RATES[v].maxSeats }]));

// Says what is wrong with new prices, or nothing when they're fine.
export function ratesProblem(rates, category="Metro") {
  const step = CATEGORIES[category].Car.step;
  const all = VEHICLES.flatMap((v) => [rates[v].min, rates[v].initial, rates[v].max]);
  if (!all.every((n) => Number.isFinite(n) && n > 0 && onStep(n,step))) return 'Use steps of ' + step*100 + ' paise.';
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
  return Number.isFinite(rate) && rate >= limits.min && rate <= limits.max && onStep(rate, limits.step);
}

export function pricingFields(distanceKm, rate, seats, vehicle, rates = RATES) {
  const limits = rates[vehicle];
  if (!validRate(rate, vehicle, rates) || !Number.isFinite(distanceKm) || distanceKm <= 0 ||
      !Number.isInteger(seats) || seats < 1 || seats > limits.maxSeats) return null;
  const amount = value => Math.round(Math.round(distanceKm * 1000) * Math.round(value * 100) / 100000);
  const price = amount(rate);
  return { rate_per_km: rate, price_per_seat: price, ride_total: price * seats,
    minimum_fare: amount(limits.min), maximum_fare: amount(limits.max) };
}

// Use whole rupees for host choices. Preserve exact rounded bounds and recommendation.
export function seatOptions(km, seats, vehicle, rates) {
  const suggested = pricingFields(km, rates[vehicle]?.initial, seats, vehicle, rates);
  if (!suggested) return null;
  const { minimum_fare: min, maximum_fare: max, price_per_seat: recommended } = suggested;
  const step = recommended < 50 ? 1 : recommended <= 200 ? 5 : 10;
  const choices = new Set([min, recommended, max]);
  for (let n = Math.ceil(min / step) * step; n < max; n += step) choices.add(n);
  return { suggested, amounts: [...choices].sort((a,b) => a-b) };
}

export function seatQuote(options, amount, km, seats) {
  if (!options?.amounts.includes(amount)) return null;
  return { ...options.suggested, price_per_seat: amount, ride_total: amount * seats,
    rate_per_km: amount === options.suggested.price_per_seat ? options.suggested.rate_per_km : amount / km };
}

export function repeatPrice(km, previousRate, seats, vehicle, rates) {
  const options = seatOptions(km, seats, vehicle, rates);
  if (!options) return null;
  const target = Math.round(previousRate * km);
  const amount = options.amounts.includes(target) ? target : options.suggested.price_per_seat;
  return seatQuote(options, amount, km, seats);
}

export function reductionFloor(ride) {
  return Math.max(ride.minimum_fare ?? 0, Math.round(ride.price_per_seat * 0.72));
}
