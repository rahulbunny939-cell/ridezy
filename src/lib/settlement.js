export function paymentWindowOpen(booking, now = Date.now()) {
  const completed = Date.parse(booking.completed_at);
  return booking.ride_status === 'completed' &&
    ['unpaid','reported_paid'].includes(booking.payment_status || 'unpaid') &&
    completed <= now && now < completed + 24 * 60 * 60 * 1000;
}
