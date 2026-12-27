// A UPI payment link, or nothing when the ID or the amount isn't usable. It never falls back to someone else's ID.
export function upiLink(id, name, total) {
  const payee = (id || "").trim(), amount = Number(total);
  if (!/^[\w.-]{2,}@[\w.-]{2,}$/.test(payee) || !(amount > 0)) return "";
  return `upi://pay?pa=${payee}&pn=${encodeURIComponent(name || "Ridezy host")}&am=${amount.toFixed(2)}&cu=INR`;
}
