import { CATEGORIES, withRates } from './ride-pricing.js';

export const pricesRow = async (db) => (await db.entities.AppConfig.filter({ key: 'prices' }, { limit: 1 }))[0];
// The prices in force. Every new ride is checked against these.
export const currentRates = async (db) => {
  const saved = (await pricesRow(db))?.rates;
  return Object.fromEntries(Object.keys(CATEGORIES).map(key => [key, withRates(saved?.[key] ?? (key === "Metro" ? saved : undefined), key)]));
};
