const yes = (v) => (v === true || v === 'true' ? 'Yes' : 'No');
const PAID = { paid: 'Paid', unpaid: 'Waiting', reported_paid: 'Passenger says paid', disputed: 'Payment problem', not_paid: 'Not paid' };
const BY = { upi: 'UPI', cash: 'Cash', auto: 'Settled by itself' };
const DECIDED = { open: 'Waiting', no_action: 'No action', suspended: 'Suspended' };

// What each download holds: [heading, field, how to write it]. private is added only when asked for.
export const EXPORTS = {
  people: { name: 'People', columns: [['Name', 'name'], ['Joined', 'joined'], ['Role', 'role'], ['Rides', 'rides'], ['Rating', 'rating'], ['Missed pickups', 'missed'],
    ['Phone checked', 'phone_checked', yes], ['ID checked', 'id_checked', yes], ['Licence checked', 'licence_checked', yes], ['Suspended', 'suspended']],
  private: [['Phone', 'phone'], ['Email', 'email']] },
  rides: { name: 'Rides', columns: [['Date', 'date'], ['Time', 'time'], ['From', 'from'], ['To', 'to'], ['Trip', 'kind'], ['Vehicle', 'vehicle'], ['Seats', 'seats'], ['Seats taken', 'taken'],
    ['Price a seat', 'price'], ['Status', 'status'], ['Host', 'host']],
  private: [['Host phone', 'phone'], ['Host email', 'email']] },
  payments: { name: 'Payments', columns: [['Date', 'date'], ['From', 'from'], ['To', 'to'], ['Host', 'host'], ['Passenger', 'passenger'], ['Amount', 'amount'],
    ['Paid by', 'method', (v) => BY[v] ?? ''], ['Status', 'status', (v) => PAID[v] ?? v]],
  private: [['Host phone', 'phone'], ['Host email', 'email'], ['Passenger phone', 'phone2'], ['Passenger email', 'email2']] },
  reports: { name: 'Reports', columns: [['Date', 'date'], ['About', 'about'], ['Reported by', 'by'], ['What happened', 'reason'], ['Blocked', 'blocked', yes], ['Decision', 'decision', (v) => DECIDED[v] ?? v]],
  private: [['Their phone', 'phone'], ['Their email', 'email'], ['Reporter phone', 'phone2'], ['Reporter email', 'email2']] },
};
export const columnsOf = (what, priv) => [...EXPORTS[what].columns, ...(priv ? EXPORTS[what].private : [])];

// Excel runs cells that start like a formula, so those get a leading apostrophe.
const cell = (value) => {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
// The mark at the start makes Excel read Indian names and ₹ correctly.
export const toCsv = (rows, columns) => '\uFEFF' + [columns.map(([head]) => head), ...rows.map((r) => columns.map(([, key, say = (v) => v]) => say(r[key])))]
  .map((line) => line.map(cell).join(',')).join('\r\n');
