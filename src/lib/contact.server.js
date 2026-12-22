const minute = 60000;

export function callDeadline(ride, booking) {
  const end = booking.completed_at || ride.completed_at;
  if (end) return Date.parse(end) + 30 * minute;
  if (booking.ride_status === 'completed' || ride.status === 'completed') return 0;
  // No recorded drop-off. Bound access even if neither participant ends the trip.
  const departure = Date.parse(ride.date + 'T' + ride.departure_time + '+05:30');
  return departure + (ride.trip_type === 'intercity' ? 24 : 6) * 60 * minute;
}

function mobile(profile) {
  if (!profile?.mobile_verified || profile.account_status === 'deactivated') return null;
  const digits = String(profile.phone || '').replace(/\D/g, '');
  return /^[6-9]\d{9}$/.test(digits) ? '+91' + digits : null;
}

export async function contact(context, data, action, env = process.env, now = Date.now()) {
  const { Booking, Ride, Profile } = context.db.entities;
  const booking = await Booking.get(data.bookingId);
  if (booking?.status !== 'accepted' || booking.ride_id !== data.rideId) return { mode: 'unavailable' };
  const ride = await Ride.get(booking.ride_id);
  const caller = context.user.id;
  const host = ride?.created_by_id;
  const rider = booking.created_by_id;
  if (!host || !rider || host === rider || ![host, rider].includes(caller) ||
      ['closed','cancelled','canceled'].includes(ride.status) ||
      ['cancelled','canceled'].includes(booking.ride_status)) return { mode: 'unavailable' };
  const remaining = Math.floor((callDeadline(ride, booking) - now) / 1000);
  if (!(remaining > 0)) return { mode: 'expired' };
  const bridge = env.EXOTEL_SID && env.EXOTEL_TOKEN && env.RIDEZY_MASKED_NUMBER;
  if (!bridge && (ride.women_only || booking.women_only)) return { mode: 'private' };
  const peer = caller === host ? rider : host;
  const profiles = await Profile.filter({ user_id: { $in: [caller, peer] } });
  const recipient = profiles.find(p => p.user_id === peer);
  const to = mobile(recipient);
  if (!to) return { mode: 'private' };
  if (!bridge) {
    if (recipient.share_direct_calls !== true || action === 'bridge') return { mode: 'private' };
    return action === 'dial' ? { mode: 'direct', number: to } : { mode: 'direct' };
  }
  const from = mobile(profiles.find(p => p.user_id === caller));
  if (!from || from === to) return { mode: 'private' };
  if (action !== 'bridge') return { mode: 'masked' };
  if (now - Date.parse(booking.last_bridge_at) < minute) return { mode: 'wait' };
  await Booking.update(booking.id, { last_bridge_at: new Date(now).toISOString() });
  const domain = env.EXOTEL_REGION === 'singapore' ? 'api.exotel.com' : 'api.in.exotel.com';
  const auth = btoa((env.EXOTEL_API_KEY || env.EXOTEL_SID) + ':' + env.EXOTEL_TOKEN);
  try {
    const response = await fetch('https://' + domain + '/v1/Accounts/' + encodeURIComponent(env.EXOTEL_SID) + '/Calls/connect', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Basic ' + auth },
      body: new URLSearchParams({ From: from, To: to, CallerId: env.RIDEZY_MASKED_NUMBER,
        TimeLimit: String(Math.min(180, remaining)), Record: 'false' })
    });
    if (response.ok) return { mode: 'started' };
  } catch { /* Never send provider responses or credentials to the client. */ }
  return { mode: 'failed' };
}
