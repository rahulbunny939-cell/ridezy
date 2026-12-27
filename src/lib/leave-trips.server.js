import { indiaTime } from './departure';
import { notify } from './ride-events.server';

// Takes someone out of every trip that hasn't started and tells the other person.
// Gives back the trips it had to leave: still running, or not settled yet.
export async function leaveTrips(context, userId) {
  const { db } = context;
  const today = indiaTime().date;
  const theirs = { created_by_id: userId, date: { $gte: today } };
  // Held before the trips are read, so nobody can book while the rest runs.
  await db.entities.Ride.updateMany(theirs, { $set: { paused: true } });
  const trips = (await Promise.all(['created_by_id', 'driver_id'].map((side) =>
    db.entities.Booking.filter({ status: { $in: ['pending', 'accepted'] }, [side]: userId })))).flat();
  const left = [];
  for (const b of trips) {
    if (b.ride_status === 'completed') { if (!['paid', 'not_paid'].includes(b.payment_status)) left.push(b); continue; }
    if (b.ride_status === 'in_progress') { left.push(b); continue; }
    if (b.date < today) continue;
    const result = await context.changeSegment({ id: b.ride_id }, 'cancel', b, null, null, userId);
    if (result === 'missing') continue;
    if (result !== 'ok') { left.push(b); continue; }
    const host = b.driver_id === userId;
    await notify(db, { userId: host ? b.created_by_id : b.driver_id, event: 'cancelled', title: 'Booking cancelled',
      body: `${host ? 'The driver' : 'The passenger'} cancelled your ride to ${b.to_location}.`, bookingId: b.id, rideId: b.ride_id });
  }
  // A ride with an unfinished trip stays held, so its passenger can still pay.
  const busy = new Set(left.map((b) => b.ride_id));
  for (const ride of await db.entities.Ride.filter(theirs))
    if (!busy.has(ride.id)) await db.entities.Ride.update(ride.id, { status: 'closed', paused: false });
  return left;
}
