import { withRates } from './ride-pricing.js';

export const pricesRow = async (db) => (await db.entities.AppConfig.filter({ key: 'prices' }, { limit: 1 }))[0];
// The prices in force. Every new ride is checked against these.
export const currentRates = async (db) => withRates((await pricesRow(db))?.rates);
