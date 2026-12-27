export const lowCancellation = (completed, cancellations) => completed > 0 && cancellations <= 1;

// The average of the stars people gave this person, as a host and as a passenger. 0 means not rated yet.
async function averageStars(db, userId) {
  const [hosted, ridden] = await Promise.all([
    db.entities.Booking.filter({ driver_id: userId, status: 'accepted' }),
    db.entities.Booking.filter({ created_by_id: userId, status: 'accepted' }),
  ]);
  const stars = [...hosted.map((b) => b.rider_rating), ...ridden.map((b) => b.driver_rating)].map(Number).filter((n) => n > 0);
  return stars.length ? Math.round((stars.reduce((sum, n) => sum + n, 0) / stars.length) * 10) / 10 : 0;
}

// Recounts someone's rating and copies it, with their ride count, onto the rides they offer.
export async function refreshTrust(db, userId) {
  try {
    const [profile] = await db.entities.Profile.filter({ user_id: userId });
    if (!profile) return;
    const completed = Number(profile.completed_rides) || 0;
    const rating = await averageStars(db, userId);
    await db.entities.Profile.update(profile.id, { rating });
    await db.entities.Ride.updateMany({ created_by_id: userId }, { $set: {
      driver_rating: rating, driver_completed_rides: completed,
      driver_low_cancellation: lowCancellation(completed, Number(profile.cancellations) || 0),
    } });
  } catch { console.warn('Could not refresh ride trust'); }
}

export async function countCompletedRide(db, ...userIds) {
  for (const user_id of userIds) {
    await db.entities.Profile.updateMany({ user_id }, { $inc: { completed_rides: 1 } });
    await refreshTrust(db, user_id);
  }
}
