// Indian document format validators (zero-cost client-side checks before review).

// Indian Driving Licence number: 2-letter state code + 2-digit RTO + 4-digit year
// of issue + 7-digit serial (e.g. MH-0420110149646). Accept optional hyphen/spaces.
export const validateDL = (v) =>
  /^[A-Z]{2}-?\d{13}$/.test(String(v || "").toUpperCase().replace(/\s+/g, ""));

// Common state/UT registrations, including legacy prefixes still on vehicles.
const prefixes = new Set(
  "AN AP AR AS BR CG CH DD DL DN GA GJ HP HR JH JK KA KL LA LD MH ML MN MP MZ NL OD OR PB PY RJ SK TG TN TR TS UK UP UA WB".split(" ")
);
export const plateHint = "Enter an Indian number plate like TS 09 AB 1234 or 24 BH 1234 AA.";
export const normalizePlate = value => value.toUpperCase().replace(/[\s-]/g, "");

export function validateRC(value) {
  if (typeof value !== "string" || value.length > 20) return false;
  const plate = value.trim().toUpperCase().replace(/\s+/g, " ");
  const bh = /^(\d{2})[ -]?BH[ -]?(?!0000)\d{4}[ -]?[A-HJ-NP-Z]{1,2}$/.exec(plate);
  if (bh) return +bh[1] >= 21 && +bh[1] <= new Date().getFullYear() % 100;

  const state = /^([A-Z]{2})[ -]?(\d{1,2})[ -]?([A-Z]{1,3})[ -]?(\d{1,4})$/.exec(plate);
  if (state) return prefixes.has(state[1]) && +state[2] > 0 && +state[4] > 0;
  // Earlier registrations may have no letter series between RTO and serial.
  const early = /^([A-Z]{2})[ -]?(\d{2})[ -]?(\d{4})$/.exec(plate);
  return !!early && prefixes.has(early[1]) && +early[2] > 0 && +early[3] > 0;
}

// Block expired Driving Licences. Expiry is a date the host enters; an unknown
// (blank) expiry is not blocked here so legacy entries keep working.
export const isLicenceExpired = (dateStr) => {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  return d.getTime() < Date.now();
};