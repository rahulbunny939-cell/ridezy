import { orderedStops, segmentQuote, matchStops } from "./ride-segments.js";
import { RATES, validRate, pricingFields, reductionFloor } from "./ride-pricing.js";
import { haversineKm } from "./city-limit.js";
import { getRoadRoutes, verifyRoute, verifyCommute } from "./road-routes.server.js";
import { canDepart } from "./departure";
import { normalizePlate, plateHint, validateRC } from "./indian-docs";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { notifyMatchingAlerts } from "@/lib/support-fns";
import { shortLocation, stripWardPrefix, isGenericCity } from "@/lib/format";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const first = (value) => (Array.isArray(value) ? value[0] : value?.items?.[0]);
const genPin = () => String(Math.floor(1000 + Math.random() * 9000));
const computeRating = (completed, cancellations) => {
  if (!completed) return 0;
  return Math.round((5 - Math.min(1.5, cancellations * 0.25)) * 10) / 10;
};
const lowCancellation = (completed, cancellations) => completed > 0 && cancellations <= 1;
const todayISO = () => new Date().toISOString().slice(0, 10);

const userEmail = async (db, userId) => {
  try {
    const u = await db.entities.User.get(userId);
    if (u?.email) return u.email;
  } catch {}
  try {
    const prof = first(await db.entities.Profile.filter({ user_id: userId }));
    return prof?.email || "";
  } catch {
    return "";
  }
};

// In-app bell notifications fire for every event. External SendEmail is
// restricted to high-priority alerts only (Ride Confirmed, Pillion Route
// Broadcast) to preserve monthly Email Integration credits. New-user admin
// alerts and support-ticket replies send their own emails directly.
const EMAIL_FOOTER = "\n\n— Ridezy · https://ridezy.live · support@ridezy.live";
const notify = async (db, { userId, title, body, bookingId, rideId, email: sendEmail = false }) => {
  try {
    await db.entities.Notification.create({
      user_id: userId,
      title,
      body,
      read: false,
      booking_id: bookingId || "",
      ride_id: rideId || "",
    });
  } catch {}
  if (!sendEmail) return;
  try {
    const emailAddr = await userEmail(db, userId);
    if (emailAddr)
      await db.integrations.Core.SendEmail({
        to: emailAddr,
        from_name: "Ridezy",
        subject: title,
        body: `${body}${EMAIL_FOOTER}`,
      });
  } catch {}
};

const refreshTrust = async (db, userId) => {
  try {
    const prof = first(await db.entities.Profile.filter({ user_id: userId }));
    if (!prof) return;
    const completed = Number(prof.completed_rides) || 0;
    const cancellations = Number(prof.cancellations) || 0;
    const rating = computeRating(completed, cancellations);
    const low = lowCancellation(completed, cancellations);
    await db.entities.Profile.update(prof.id, { rating });
    await db.entities.Ride.updateMany(
      { created_by_id: userId },
      { $set: { driver_rating: rating, driver_completed_rides: completed, driver_low_cancellation: low } },
    );
  } catch {}
};

export const publicSearch = createServerFn({ method: "POST" })
  .validator(z.object({
    mode: z.enum(["commute", "intercity"]), date: z.string().date(),
    from: z.string().trim().min(1).max(80), to: z.string().trim().min(1).max(80),
  }))
  .handler(async ({ data }) => {
    const { searchPublicRides } = await import("./database.server");
    return searchPublicRides(data);
  });

export const listRides = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      trip_type: z.enum(["commute", "intercity"]),
      from: z.string().max(80).optional(),
      to: z.string().max(80).optional(),
      date: z.string().max(20).optional(),
      vehicle_type: z.enum(["All", "Car", "Bike"]).optional(),
      women_only: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.db;
    const query = { status: { $ne: "closed" }, trip_type: data.trip_type, paused: { $ne: true } };
    if (data.vehicle_type && data.vehicle_type !== "All") query.vehicle_type = data.vehicle_type;
    if (data.women_only) query.women_only = true;
    if (data.date) query.date = data.date;
    // Fetch without text filters, then match in JS against start, destination and
    // intermediate waypoints (case-insensitive partial) so popular-route chips and
    // waypoint searches both work. Deactivated hosts are excluded.
    const page = await db.entities.Ride.filter(query, { sort: "date", limit: 60 });
    let items = page.items ?? page;
    try {
      const deactPage = await db.entities.Profile.filter({ account_status: "deactivated" });
      const deactIds = new Set((deactPage.items ?? deactPage).map((p) => p.user_id));
      if (deactIds.size) items = items.filter((r) => !deactIds.has(r.created_by_id));
    } catch {}
    // Verified commute circles: women-only rides show only to verified female
    // riders; office-only rides show only to commuters of the same verified org.
    let me = null;
    try {
      me = first(await db.entities.Profile.filter({ user_id: context.user.id }));
    } catch {}
    const isVerifiedFemale = me?.gender === "female" && me?.gender_verified === true;
    const myOffice = (me?.office_name || "").trim().toLowerCase();
    items = items.filter((r) => {
      if (r.women_only && !isVerifiedFemale) return false;
      if (r.office_only) {
        const driverOffice = (r.driver_office || "").trim().toLowerCase();
        if (!myOffice || !driverOffice || driverOffice !== myOffice) return false;
      }
      return true;
    });
    const fromQ = data.from?.trim().toLowerCase();
    const toQ = data.to?.trim().toLowerCase();
    // Geocode the destination so rides whose destination coordinates are
    // within 1.5 km also match, alongside the exact / partial name match.
    let toCoords = null;
    if (toQ) {
      try {
        toCoords = await nominatim(data.to.trim());
      } catch {}
    }
    const within = (coords, lat, lng) => {
      if (!coords || typeof lat !== "number" || typeof lng !== "number") return false;
      return haversineKm(coords, { lat, lng }) <= 1.5;
    };
    const hitText = (q, ...fields) => !q || fields.some((f) => (f || "").toLowerCase().includes(q));
    const hitTo = (r) => !toQ || hitText(toQ, r.to_location, r.route_landmarks) || within(toCoords, r.end_lat, r.end_lng);
    const hitFrom = (r) => hitText(fromQ, r.from_location, r.route_landmarks);
    if (fromQ || toQ) {
      items = items.filter((r) => hitFrom(r) && hitTo(r));
    }
    return items.filter(r => !r.route_stops || !fromQ || !toQ || matchStops(r,fromQ,toQ) ||
      (!hitText(toQ,r.to_location,r.route_landmarks) && hitTo(r))).slice(0, 20).map(({ number_plate, ...rest }) => rest);
  });

export const createRide = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      trip_type: z.enum(["commute", "intercity"]),
      vehicle_type: z.enum(["Car", "Bike"]),
      vehicle_model: z.string().min(2).max(60),
      vehicle_color: z.string().max(30).optional(),
      number_plate: z.string().trim().max(20).refine(validateRC, plateHint).transform(normalizePlate),
      helmet_option: z.enum(["extra_helmet", "bring_own"]).optional(),
      from_location: z.string().min(2).max(90),
      to_location: z.string().min(2).max(90),
      date: z.string().date(),
      departure_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      seats: z.number().int().min(1).max(RATES.Car.maxSeats),
      rate_per_km: z.number(),
      price_per_seat: z.number().int().min(0).max(50000),
      stops: z.array(z.object({ label: z.string().trim().min(1).max(160), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })).max(20).default([]),
      route_index: z.number().int().min(0).max(2).default(0),
      route_distance_km: z.number().min(0).max(2000).optional(),
      start_lat: z.number().min(-90).max(90).optional(),
      start_lng: z.number().min(-180).max(180).optional(),
      end_lat: z.number().min(-90).max(90).optional(),
      end_lng: z.number().min(-180).max(180).optional(),
      recurring: z.boolean().optional(),
      plan_type: z.enum(["daily_commute", "one_time"]).optional(),
      women_only: z.boolean(),
      office_only: z.boolean(),
      allow_flexible: z.boolean().optional(),
      allow_highway_pickups: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const user = context.user;
    const profile = first(await scoped.entities.Profile.filter({ user_id: user.id }));
    const seats = data.vehicle_type === "Bike" ? 1 : data.seats;

    if (user.role !== "admin" && profile?.verification_status !== "verified") return { status: "unverified" };

    if (!canDepart(data.date, data.departure_time)) return { status: "past" };
    const todayCount = await scoped.entities.Ride.count({ created_by_id: user.id, date: data.date });
    if (todayCount >= 4) return { status: "cap" };

    const completed = Number(profile?.completed_rides) || 0;
    const cancellations = Number(profile?.cancellations) || 0;
    const driverRating = computeRating(completed, cancellations);
    const driverLow = lowCancellation(completed, cancellations);

    const hostName = profile?.name || user.full_name || "Commuter";
    const check = await verifyRoute(data, data.trip_type);
    if (check?.reason) return { status: check.reason };
    const dist = check.distance;
    const pricing = pricingFields(dist, data.rate_per_km, seats, data.vehicle_type);
    if (!pricing || pricing.price_per_seat !== data.price_per_seat || dist !== data.route_distance_km)
      return { status: "fare_changed" };
    const stops = orderedStops({ geometry: check.geometry, distance_m: check.metres }, data.from_location, data.to_location, data.stops);
    if (!stops) return { status: "invalid_stops" };
    const base = {
      route_stops: stops,
      trip_type: data.trip_type,
      route_type: data.trip_type,
      plan_type: data.plan_type === "daily_commute" ? "daily_commute" : "one_time",
      vehicle_type: data.vehicle_type,
      vehicle_model: data.vehicle_model.trim(),
      vehicle_color: data.vehicle_color?.trim() || "",
      number_plate: data.number_plate,
      helmet_option: data.vehicle_type === "Bike" ? data.helmet_option || "extra_helmet" : "",
      from_location: data.from_location.trim(),
      to_location: data.to_location.trim(),
      start_lat: data.start_lat ?? null,
      start_lng: data.start_lng ?? null,
      end_lat: data.end_lat ?? null,
      end_lng: data.end_lng ?? null,
      departure_time: data.departure_time,
      seats_total: seats,
      seats_available: seats,
      available_seats: seats,
      ...pricing,
      route_landmarks: stops.slice(1,-1).map(p => p.label).join(", "),
      route_distance_km: dist,
      distance_km: dist,
      peak_boost: false,
      women_only: data.women_only,
      office_only: data.office_only,
      allow_flexible: Boolean(data.allow_flexible),
      allow_highway_pickups: Boolean(data.allow_highway_pickups),
      status: "active",
      recurring: false,
      paused: false,
      driver_id: user.id,
      driver_name: hostName,
      host_name: hostName,
      host_email: user.email || profile?.email || "",
      driver_office: profile?.office_name || "",
      driver_verified: profile?.verification_status === "verified",
      driver_gender: profile?.gender || "",
      driver_gender_verified: profile?.gender_verified === true,
      driver_rating: driverRating,
      driver_completed_rides: completed,
      driver_low_cancellation: driverLow,
    };

    const ride = await scoped.entities.Ride.create({ ...base, date: data.date });

    if (data.recurring) {
      const groupId = ride.id;
      await scoped.entities.Ride.update(ride.id, { recurring: true, recurring_group_id: groupId });
      const d = new Date(data.date + "T00:00:00");
      let added = 0;
      let guard = 0;
      while (added < 4 && guard < 30) {
        d.setDate(d.getDate() + 1);
        guard++;
        const day = d.getDay();
        if (day >= 1 && day <= 5) {
          await scoped.entities.Ride.create({
            ...base,
            date: d.toISOString().slice(0, 10),
            recurring: true,
            recurring_group_id: groupId,
          });
          added++;
        }
      }
    }
    await notifyMatchingAlerts(context.db, ride);
    return { id: ride.id };
  });

export const requestSeat = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ride_id: z.string().min(1), pickup_junction: z.string().min(1).max(120).optional(), pickup_index: z.number().int().optional(), drop_index: z.number().int().optional(), expected_price: z.number().int().optional() }))
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const user = context.user;
    const db = context.db;

    const ride = await db.entities.Ride.get(data.ride_id);
    if (!ride) return { status: "missing" };
    if (ride.created_by_id === user.id) return { status: "own" };
    if (ride.status === "closed") return { status: "closed" };
    if (ride.paused) return { status: "paused" };
    if (Number(ride.seats_available ?? 0) < 1) return { status: "full" };

    const profile = first(await scoped.entities.Profile.filter({ user_id: user.id }));
    if (ride.women_only && !(profile?.gender === "female" && profile?.gender_verified === true))
      return { status: "women_only" };

    if (ride.office_only && (!profile?.office_name?.trim() || profile.office_name.trim().toLowerCase() !== ride.driver_office?.trim().toLowerCase())) return {status:"restricted"};
    const segment = segmentQuote(ride, data.pickup_index, data.drop_index);
    if (ride.route_stops && (!segment || data.expected_price !== segment.price)) return { status: "invalid_stops" };
    if (segment && segment.seats < 1) return { status: "full" };
    if (!segment && !data.pickup_junction?.trim()) return {status:"invalid_stops"};
    const existing = await db.entities.Booking.filter({ ride_id: ride.id, created_by_id: user.id });
    if (existing.some((b) => b.status === "pending" || b.status === "accepted")) return { status: "exists" };

    const booking = await scoped.entities.Booking.create({
      ride_id: ride.id,
      driver_id: ride.created_by_id,
      driver_name: ride.driver_name,
      rider_name: profile?.name || user.full_name || "Commuter",
      rider_office: profile?.office_name || "",
      rider_verified: profile?.verification_status === "verified",
      pickup_junction: segment?.pickup ?? data.pickup_junction.trim(),
      ...(segment && { pickup_index:data.pickup_index, drop_index:data.drop_index, segment_metres:segment.metres, minimum_fare:segment.minimum }),
      late_fee: 0,
      payment_status: "unpaid",
      payment_method: "",
      start_pin: "",
      status: "pending",
      trip_type: ride.trip_type,
      from_location: segment?.pickup ?? ride.from_location,
      to_location: segment?.drop ?? ride.to_location,
      date: ride.date,
      departure_time: ride.departure_time,
      vehicle_type: ride.vehicle_type,
      vehicle_model: ride.vehicle_model,
      price_per_seat: segment?.price ?? ride.price_per_seat,
    });

    const riderFirst = (profile?.name || user.full_name || "Rider").split(" ")[0];
    await notify(db, {
      userId: ride.created_by_id,
      title: "New seat request",
      body: `New seat request from ${riderFirst} at ${booking.pickup_junction} to ${booking.to_location} for INR ${booking.price_per_seat}.`,
      bookingId: booking.id,
      rideId: ride.id,
    });
    return { status: "created" };
  });

export const getMyTrips = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const user = context.user;
    const db = context.db;
    const today = todayISO();

    const ridesPage = await db.entities.Ride.filter({ created_by_id: user.id }, { sort: "-created_date", limit: 50 });
    const rides = ridesPage.items ?? ridesPage;
    const rideIds = rides.map((r) => r.id);

    const rideBookings = rideIds.length
      ? await db.entities.Booking.filter({ ride_id: { $in: rideIds } }, { sort: "created_date", limit: 200 })
      : [];
    const bookings = rideBookings.items ?? rideBookings;

    const bookedPage = await db.entities.Booking.filter({ created_by_id: user.id }, { sort: "-created_date", limit: 50 });
    const myBookings = bookedPage.items ?? bookedPage;

    const driverIds = [...new Set(myBookings.map((b) => b.driver_id).filter(Boolean))];
    const riderIds = [...new Set(bookings.map((b) => b.created_by_id).filter(Boolean))];
    const profileIds = [...new Set([...driverIds, ...riderIds])];
    const profilesPage = profileIds.length ? await db.entities.Profile.filter({ user_id: { $in: profileIds } }) : [];
    const profiles = profilesPage.items ?? profilesPage;
    const profileMap = Object.fromEntries(profiles.map((p) => [p.user_id, p]));

    const bookedRideIds = [...new Set(myBookings.map((b) => b.ride_id).filter(Boolean))];
    const bookedRidesPage = bookedRideIds.length
      ? await db.entities.Ride.filter({ id: { $in: bookedRideIds } }, { limit: 100 })
      : [];
    const bookedRides = bookedRidesPage.items ?? bookedRidesPage;
    const rideMap = Object.fromEntries([...rides, ...bookedRides].map((r) => [r.id, r]));

    const hasRecurring = rides.some((r) => r.recurring);
    const recurringPaused = rides.some((r) => r.recurring && r.paused && r.date >= today);

    const trustOf = (uid) => {
      const p = profileMap[uid];
      const completed = Number(p?.completed_rides) || 0;
      const cancellations = Number(p?.cancellations) || 0;
      return {
        rating: Number(p?.rating) || 0,
        completed_rides: completed,
        low_cancellation: lowCancellation(completed, cancellations),
      };
    };

    return {
      hasRecurring,
      recurringPaused,
      offered: rides.map((ride) => ({
        ride,
        requests: bookings
          .filter((b) => b.ride_id === ride.id)
          .map((b) => {
            const t = trustOf(b.created_by_id);
            return {
              id: b.id,
              rider_id: b.created_by_id,
              rider_name: b.rider_name,
              rider_office: b.rider_office,
              rider_verified: b.rider_verified,
              pickup_junction: b.pickup_junction,
              to_location: b.to_location,
              price_per_seat: b.price_per_seat,
              segment_metres: b.segment_metres,
              status: b.status,
              ride_status: b.ride_status || "scheduled",
              late_fee: Number(b.late_fee) || 0,
              payment_status: b.payment_status || "unpaid",
              payment_method: b.payment_method || "",
              start_pin: b.start_pin || "",
              cancelled_by: b.cancelled_by || "",
              heading: Boolean(b.heading),
              no_show: Boolean(b.no_show),
              buddy_saved: Boolean(b.buddy_saved),
              driver_rating: Number(b.driver_rating) || 0,
              driver_tags: b.driver_tags || "",
              created_date: b.created_date,
              rider_rating: t.rating,
              rider_completed_rides: t.completed_rides,
              rider_low_cancellation: t.low_cancellation,
            };
          }),
      })),
      booked: myBookings.map((b) => {
        const r = rideMap[b.ride_id];
        const accepted = b.status === "accepted";
        const t = trustOf(b.driver_id);
        return {
          ...b,
          late_fee: Number(b.late_fee) || 0,
          payment_status: b.payment_status || "unpaid",
          payment_method: b.payment_method || "",
          ride_status: b.ride_status || "scheduled",
          driver_verified: profileMap[b.driver_id]?.verification_status === "verified",
          number_plate: accepted ? b.number_plate || r?.number_plate || "" : "",
          upi_id: accepted ? profileMap[b.driver_id]?.upi_id || "" : "",
          vehicle_color: r?.vehicle_color || "",
          helmet_option: r?.helmet_option || "",
          allow_flexible: r?.allow_flexible === true,
          minimum_fare: b.minimum_fare ?? r?.minimum_fare,
          route_distance_km: b.segment_metres ? b.segment_metres / 1000 : Number(r?.route_distance_km) || 0,
          start_lat: r?.start_lat ?? null,
          start_lng: r?.start_lng ?? null,
          end_lat: r?.end_lat ?? null,
          end_lng: r?.end_lng ?? null,
          start_pin: b.start_pin || "",
          cancelled_by: b.cancelled_by || "",
          driver_rating: t.rating,
          driver_completed_rides: t.completed_rides,
          driver_low_cancellation: t.low_cancellation,
        };
      }),
    };
  });

export const respondToBooking = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1), action: z.enum(["accept", "decline"]) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    const ride = await db.entities.Ride.get(booking.ride_id);
    if (!ride || ride.created_by_id !== context.user.id) return { ok: false, reason: "forbidden" };

    if (data.action === "decline") {
      if (ride.route_stops) {
        const reason = await context.changeSegment(ride, "decline", booking);
        return {ok:reason === "ok",reason};
      }
      if (booking.status !== "pending") return {ok:false,reason:"closed"};
      await db.entities.Booking.update(booking.id, { status: "declined" });
      return { ok: true };
    }
    if (booking.status === "accepted") return { ok: true };

    const pin = genPin();
    let left;
    if (ride.route_stops) {
      const segment = segmentQuote(ride, booking.pickup_index, booking.drop_index);
      if (!segment || booking.price_per_seat !== segment.price) return {ok:false,reason:"invalid_stops"};
      const reason = await context.changeSegment(ride, "accept", booking, pin);
      if (reason !== "ok") return {ok:false,reason};
      left = (await db.entities.Ride.get(ride.id)).seats_available;
    } else {
      const seats = Number(ride.seats_available ?? 0);
      if (booking.status !== "pending" || seats < 1 || await db.entities.Booking.count({ride_id:ride.id,status:"accepted"}) >= ride.seats_total)
        return {ok:false,reason:"full"};
      left = seats - 1;
      await db.entities.Ride.update(ride.id, {seats_available:left,available_seats:left,status:left ? "active":"full"});
      await db.entities.Booking.update(booking.id, {status:"accepted",start_pin:pin,number_plate:ride.number_plate || ""});
    }

    // Trust: completed rides go up for both parties.
    await db.entities.Profile.updateMany({ user_id: ride.created_by_id }, { $inc: { completed_rides: 1 } });
    await db.entities.Profile.updateMany({ user_id: booking.created_by_id }, { $inc: { completed_rides: 1 } });
    await refreshTrust(db, ride.created_by_id);
    await refreshTrust(db, booking.created_by_id);

    const pickup = booking.pickup_junction || ride.from_location;
    await notify(db, {
      userId: booking.created_by_id,
      title: "Ride Confirmed!",
      body: `Ride Confirmed! Meet at ${pickup} • Start PIN: ${pin}. ${ride.driver_name} accepted your seat to ${booking.to_location}.`,
      bookingId: booking.id,
      rideId: ride.id,
      email: true,
    });
    return { ok: true, seats_available: left };
  });

export const cancelBooking = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const user = context.user;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    const ride = await db.entities.Ride.get(booking.ride_id);
    if (!ride) return { ok: false, reason: "missing" };
    const isDriver = ride.created_by_id === user.id;
    const isRider = booking.created_by_id === user.id;
    if (!isDriver && !isRider) return { ok: false, reason: "forbidden" };
    if (booking.status === "declined") return { ok: true };

    const wasAccepted = booking.status === "accepted";
    if (ride.route_stops) {
      const reason = await context.changeSegment(ride, "cancel", booking);
      if (reason !== "ok") return {ok:false, reason};
    } else await db.entities.Booking.update(booking.id, { status: "declined", cancelled_by: isDriver ? "driver" : "rider" });
    if (wasAccepted && !ride.route_stops) {
      const seats = Number(ride.seats_available ?? 0) + 1;
      await db.entities.Ride.update(ride.id, {
        seats_available: seats,
        available_seats: seats,
        status: seats <= 0 ? "full" : "active",
      });
    }
    if (wasAccepted) {
      await db.entities.Profile.updateMany({ user_id: user.id }, { $inc: { cancellations: 1 } });
      await refreshTrust(db, user.id);
    }

    const otherId = isDriver ? booking.created_by_id : ride.created_by_id;
    await notify(db, {
      userId: otherId,
      title: "Booking cancelled",
      body: `${isDriver ? "The driver" : "The pillion"} cancelled your ride to ${booking.to_location}.`,
      bookingId: booking.id,
      rideId: ride.id,
    });
    return { ok: true };
  });

export const markLateFee = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    const ride = await db.entities.Ride.get(booking.ride_id);
    if (!ride || ride.created_by_id !== context.user.id) return { ok: false, reason: "forbidden" };
    if (booking.status !== "accepted") return { ok: false, reason: "not_accepted" };
    await db.entities.Booking.update(booking.id, { late_fee: 20 });
    return { ok: true };
  });

export const leaveWithoutPillion = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    const ride = await db.entities.Ride.get(booking.ride_id);
    if (!ride || ride.created_by_id !== context.user.id) return { ok: false, reason: "forbidden" };
    if (booking.status !== "accepted") return { ok: false, reason: "not_accepted" };
    if (ride.route_stops) {
      const reason = await context.changeSegment(ride, "cancel", booking);
      return {ok:reason === "ok", reason};
    }
    await db.entities.Booking.update(booking.id, { status: "declined", cancelled_by: "driver" });
    const seats = Number(ride.seats_available ?? 0) + 1;
    await db.entities.Ride.update(ride.id, {
      seats_available: seats,
      available_seats: seats,
      status: seats <= 0 ? "full" : "active",
    });
    return { ok: true };
  });

export const settlePayment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1), method: z.enum(["upi", "cash"]) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    let booking;
    try { booking = await db.entities.Booking.get(data.booking_id); } catch { return { ok: false, reason: "missing" }; }
    if (!booking) return { ok: false, reason: "missing" };
    // driver_id is stamped on the booking at acceptance, so no Ride fetch is
    // needed — fetching the ride here caused "This ride could not be found"
    // when the host's ride record was unavailable to the service role.
    const isDriver = booking.driver_id === context.user.id;
    const isRider = booking.created_by_id === context.user.id;
    if (!isDriver && !isRider) return { ok: false, reason: "forbidden" };
    if (booking.status !== "accepted") return { ok: false, reason: "not_accepted" };
    await db.entities.Booking.update(booking.id, { payment_status: "paid", payment_method: data.method });
    return { ok: true };
  });

export const setRecurringPaused = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ paused: z.boolean() }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const today = todayISO();
    await db.entities.Ride.updateMany(
      { created_by_id: context.user.id, recurring: true, date: { $gte: today } },
      { $set: { paused: data.paused } },
    );
    return { ok: true };
  });

export const submitReport = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      reported_user_id: z.string().min(1),
      reported_name: z.string().max(80).optional(),
      reason: z.string().max(500).optional(),
      blocked: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    await scoped.entities.Report.create({
      reporter_id: context.user.id,
      reported_user_id: data.reported_user_id,
      reported_name: data.reported_name?.trim() || "",
      reason: data.reason?.trim() || "",
      blocked: data.blocked,
    });
    return { ok: true };
  });

export const getNotifications = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const scoped = context.scoped;
    const page = await scoped.entities.Notification.filter(
      { user_id: context.user.id },
      { sort: "-created_date", limit: 20 },
    );
    const items = page.items ?? page;
    return { items, unread: items.filter((n) => !n.read).length };
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const db = context.db;
    await db.entities.Notification.updateMany(
      { user_id: context.user.id, read: { $ne: true } },
      { $set: { read: true } },
    );
    return { ok: true };
  });

export const getProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const scoped = context.scoped;
    const db = context.db;
    const profile = first(await scoped.entities.Profile.filter({ user_id: context.user.id }));

    const myBookingsPage = await db.entities.Booking.filter(
      { created_by_id: context.user.id, status: "accepted" },
      { limit: 200 },
    );
    const myBookings = myBookingsPage.items ?? myBookingsPage;
    const rideIds = [...new Set(myBookings.map((b) => b.ride_id).filter(Boolean))];
    const ridesPage = rideIds.length ? await db.entities.Ride.filter({ id: { $in: rideIds } }, { limit: 200 }) : [];
    const rides = ridesPage.items ?? ridesPage;
    const rideMap = Object.fromEntries(rides.map((r) => [r.id, r]));
    const totalDistance = myBookings.reduce((s, b) => s + Number(rideMap[b.ride_id]?.route_distance_km || 0), 0);

    return {
      profile: profile ?? null,
      fallbackName: context.user.full_name || "",
      email: context.user.email || "",
      stats: {
        completedRides: Number(profile?.completed_rides) || 0,
        cancellations: Number(profile?.cancellations) || 0,
        rating: Number(profile?.rating) || 0,
        tripsAsRider: myBookings.length,
        totalDistanceKm: totalDistance,
        fuelSaved: Math.round(totalDistance * 2),
      },
    };
  });

export const saveProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().min(2).max(60),
      phone: z.string().min(10).max(16),
      share_direct_calls: z.boolean().default(false),
      gender: z.enum(["female", "male", "other", ""]),
      office_name: z.string().max(90).optional(),
      upi_id: z.string().max(80).optional(),
      emergency_contact_number: z.string().max(16).optional(),
      driving_licence_number: z.string().max(40).optional(),
      vehicle_rc_number: z.string().trim().max(20).refine(v => !v || validateRC(v), plateHint).transform(normalizePlate).optional(),
      rc_document_uri: z.string().max(400).optional(),
      verification_type: z.enum(["licence", "office_id", ""]).optional(),
      verification_id: z.string().max(60).optional(),
      document_uri: z.string().max(400).optional(),
      driving_licence_expiry: z.string().max(20).optional(),
      photo_uri: z.string().max(400).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const user = context.user;
    const existing = first(await scoped.entities.Profile.filter({ user_id: user.id }));

    const verificationId = data.verification_id?.trim() || existing?.verification_id || "";
    const documentUri = data.document_uri?.trim() || existing?.document_uri || "";
    const payload = {
      user_id: user.id,
      email: user.email || existing?.email || "",
      name: data.name.trim(),
      share_direct_calls: data.share_direct_calls,
      phone: data.phone.replace(/[^\d+]/g, ""),
      gender: data.gender || existing?.gender || "",
      office_name: data.office_name?.trim() || "",
      upi_id: data.upi_id?.trim() || "",
      emergency_contact_number: data.emergency_contact_number?.trim() || "",
      driving_licence_number: data.driving_licence_number?.trim() || "",
      driving_licence_expiry: data.driving_licence_expiry?.trim() || existing?.driving_licence_expiry || "",
      vehicle_rc_number: data.vehicle_rc_number?.trim() || "",
      rc_document_uri: data.rc_document_uri?.trim() || existing?.rc_document_uri || "",
      verification_type: data.verification_type || existing?.verification_type || "",
      verification_id: verificationId,
      document_uri: documentUri,
      photo_uri: data.photo_uri?.trim() || existing?.photo_uri || "",
      mobile_verified: !!context.verifiedPhone && context.verifiedPhone === "91" + data.phone.replace(/\D/g, ""),
      verification_status: existing?.verification_status || "unverified",
    };

    const saved = existing
      ? await scoped.entities.Profile.update(existing.id, payload)
      : await scoped.entities.Profile.create({
          ...payload,
          licence_verified: false,
          rc_verified: false,
          completed_rides: 0,
          cancellations: 0,
          rating: 0,
        });

    await scoped.entities.Ride.updateMany(
      { created_by_id: user.id },
      {
        $set: {
          driver_name: payload.name,
          driver_office: payload.office_name,
          driver_verified: payload.verification_status === "verified",
        },
      },
    );

    return { profile: saved };
  });

export const submitForVerification = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const scoped = context.scoped;
    const existing = first(await scoped.entities.Profile.filter({ user_id: context.user.id }));
    if (!existing) return { ok: false, reason: "missing" };
    if (!existing.driving_licence_number?.trim() || !validateRC(existing.vehicle_rc_number))
      return { ok: false, reason: "incomplete" };
    await scoped.entities.Profile.update(existing.id, {
      verification_status: "pending_review",
    });
    return { ok: true };
  });

export const sendChat = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1), text: z.string().trim().min(1).max(1000) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const user = context.user;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    const ride = await db.entities.Ride.get(booking.ride_id);
    if (!ride) return { ok: false, reason: "missing" };
    if (booking.status !== "accepted") return { ok: false, reason: "not_accepted" };
    const driverId = ride.created_by_id;
    const riderId = booking.created_by_id;
    if (user.id !== driverId && user.id !== riderId) return { ok: false, reason: "forbidden" };
    const profile = first(await db.entities.Profile.filter({ user_id: user.id }));
    await db.entities.ChatMessage.create({
      booking_id: booking.id,
      ride_id: ride.id,
      driver_id: driverId,
      rider_id: riderId,
      sender_id: user.id,
      sender_name: profile?.name || user.full_name || "Commuter",
      text: data.text.trim(),
    });
    return { ok: true };
  });

// --- Location geocoding (OpenStreetMap Nominatim) ----------------------------
const NOMINATIM = "https://nominatim.openstreetmap.org";
const nominatim = async (q) => {
  const url = `${NOMINATIM}/search?format=jsonv2&q=${encodeURIComponent(q)}&limit=1&countrycodes=in`;
  const res = await fetch(url, { headers: { "User-Agent": "Ridezy/1.0 (hello@ridezy.app)" } });
  if (!res.ok) return null;
  const data = await res.json();
  const hit = Array.isArray(data) ? data[0] : null;
  if (!hit) return null;
  return { lat: parseFloat(hit.lat), lng: parseFloat(hit.lon), display: hit.display_name || q };
};


// Classify a Nominatim hit into a short, user-facing category tag.
const categorize = (h) => {
  const name = String(h.display_name || "");
  const type = String(h.type || "").toLowerCase();
  const cls = String(h.category || h.class || "").toLowerCase();
  const addr = String(h.addresstype || "").toLowerCase();
  if (/metro|station|railway|subway/i.test(name) || type === "station" || cls === "railway" || type === "subway")
    return "Metro Station";
  if (type === "junction" || addr === "junction" || /junction|intersection|crossing/i.test(name)) return "Junction";
  if (addr === "city" || type === "city") return "City";
  if (["town", "village"].includes(addr) || ["town", "village"].includes(type)) return "Town/Village";
  if (["suburb", "neighbourhood", "quarter", "residential"].includes(addr)) return "Area";
  return "Area";
};

export const geocode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ q: z.string().min(2).max(120) }))
  .handler(async ({ data }) => {
    try {
      const url = `${NOMINATIM}/search?format=json&addressdetails=1&countrycodes=in&limit=8&q=${encodeURIComponent(data.q)}`;
      const res = await fetch(url, { headers: { "User-Agent": "Ridezy/1.0 (hello@ridezy.app)" } });
      if (!res.ok) return { items: [] };
      const arr = await res.json();
      const items = (Array.isArray(arr) ? arr : []).map((h) => ({
        label: shortLocation(h.display_name),
        lat: parseFloat(h.lat),
        lng: parseFloat(h.lon),
        category: categorize(h),
      }));
      return { items };
    } catch {
      return { items: [] };
    }
  });

export const resolveRoute = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ from: z.string().min(2).max(120), to: z.string().min(2).max(120) }))
  .handler(async ({ data }) => {
    const [start, end] = await Promise.all([nominatim(data.from), nominatim(data.to)]);
    let distance_km = 0;
    if (start && end) distance_km = Math.round(haversineKm(start, end) * 1.35 * 10) / 10;
    return {
      start_lat: start?.lat ?? null,
      start_lng: start?.lng ?? null,
      end_lat: end?.lat ?? null,
      end_lng: end?.lng ?? null,
      distance_km,
    };
  });

// --- Ride lifecycle: Start PIN → In Progress → End Ride ---------------------
export const startRide = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1), pin: z.string().min(4).max(4) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    if (booking.status !== "accepted") return { ok: false, reason: "not_accepted" };
    const isDriver = booking.driver_id === context.user.id;
    const isRider = booking.created_by_id === context.user.id;
    if (!isDriver && !isRider) return { ok: false, reason: "forbidden" };
    if (booking.ride_status === "completed" || booking.completed_at) return { ok: false, reason: "completed" };
    if (String(booking.start_pin || "") !== String(data.pin).trim()) return { ok: false, reason: "wrong_pin" };
    await db.entities.Booking.update(booking.id, { ride_status: "in_progress" });
    const otherId = isDriver ? booking.created_by_id : booking.driver_id;
    await notify(db, {
      userId: otherId,
      title: "Ride Started",
      body: `Ride Started — your ${isDriver ? "pillion" : "host"} verified the Start PIN for ${booking.from_location} → ${booking.to_location}. Safe travels!`,
      bookingId: booking.id,
      rideId: booking.ride_id,
    });
    return { ok: true };
  });

export const endRide = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    if (booking.status !== "accepted") return { ok: false, reason: "not_accepted" };
    const isDriver = booking.driver_id === context.user.id;
    const isRider = booking.created_by_id === context.user.id;
    if (!isDriver && !isRider) return { ok: false, reason: "forbidden" };
    if (booking.ride_status === "completed" || booking.completed_at) return { ok: true };
    await db.entities.Booking.update(booking.id, { ride_status: "completed", completed_at: new Date().toISOString() });
    const otherId = isDriver ? booking.created_by_id : booking.driver_id;
    await notify(db, {
      userId: otherId,
      title: "Ride Completed",
      body: `Ride Completed — settle the drop-off fare for ${booking.from_location} → ${booking.to_location}.`,
      bookingId: booking.id,
      rideId: booking.ride_id,
    });
    return { ok: true };
  });

// --- OSRM route suggestions + reverse-geocoded waypoints --------------------
export const osrmRoutes = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ startLat: z.number(), startLng: z.number(), endLat: z.number(), endLng: z.number() }))
  .handler(async ({ data }) => {
    return getRoadRoutes(data);
  });

// Pick the most specific locality from a Nominatim reverse-geocode `address`
// object, prioritising suburb / neighbourhood / quarter / road / village over
// the city, so intermediate waypoints read as "Malkajgiri", "Tarnaka",
// "Begumpet"… instead of every point collapsing to "Hyderabad".
const pickWaypointLabel = (j) => {
  const addr = (j && j.address) || {};
  const fields = ["suburb", "neighbourhood", "quarter", "village", "locality", "hamlet", "town", "city_district", "road"];
  for (const f of fields) {
    const v = addr[f];
    if (v && String(v).trim()) return stripWardPrefix(String(v).trim());
  }
  const fallback = shortLocation(j?.display_name || "");
  const first = fallback.split(",")[0].trim();
  return stripWardPrefix(first) || fallback;
};

export const reverseGeocodeBatch = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ points: z.array(z.object({ lat: z.number(), lng: z.number() })).max(8) }))
  .handler(async ({ data }) => {
    const seen = new Set();
    const out = [];
    let idx = 0;
    for (const p of data.points) {
      if (idx++ > 0) await new Promise((r) => setTimeout(r, 1050)); // gentle spacing to avoid Nominatim 429s
      try {
        const url = `${NOMINATIM}/reverse?format=json&lat=${p.lat}&lon=${p.lng}&zoom=16&addressdetails=1`;
        const res = await fetch(url, { signal: AbortSignal.timeout(3500), headers: { "User-Agent": "Ridezy/1.0 (hello@ridezy.app)" } });
        if (res.status === 429) break;
        if (!res.ok) continue;
        const j = await res.json();
        const label = pickWaypointLabel(j);
        if (!label || isGenericCity(label)) continue;
        const key = label.toLowerCase();
        if (seen.has(key)) continue; // deduplicate identical names (case-insensitive)
        seen.add(key);
        out.push({ label, lat: p.lat, lng: p.lng, category: categorize(j) });
      } catch {}
    }
    return { items: out };
  });

// --- Host live location (heading to pickup) ---------------------------------
export const startHeading = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    if (booking.driver_id !== context.user.id) return { ok: false, reason: "forbidden" };
    await db.entities.Booking.update(booking.id, { heading: true });
    await notify(db, {
      userId: booking.created_by_id,
      title: "Host is heading to pickup",
      body: `Your host has started heading to pickup — please be ready at ${booking.pickup_junction || booking.from_location}!`,
      bookingId: booking.id,
      rideId: booking.ride_id,
    });
    return { ok: true };
  });

export const stopHeading = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    if (booking.driver_id !== context.user.id) return { ok: false, reason: "forbidden" };
    await db.entities.Booking.update(booking.id, { heading: false, host_live_lat: null, host_live_lng: null });
    return { ok: true };
  });

export const updateHostLive = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1), lat: z.number(), lng: z.number() }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    if (booking.driver_id !== context.user.id) return { ok: false, reason: "forbidden" };
    await db.entities.Booking.update(booking.id, {
      host_live_lat: data.lat,
      host_live_lng: data.lng,
      host_live_at: new Date().toISOString(),
    });
    return { ok: true };
  });

export const getHostLive = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false };
    return {
      heading: Boolean(booking.heading),
      host_live_lat: booking.host_live_lat ?? null,
      host_live_lng: booking.host_live_lng ?? null,
      host_live_at: booking.host_live_at || "",
    };
  });

// --- Admin: verification review + reported users -----------------------------
export const listPendingVerifications = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    if (!["admin", "verifier", "moderator"].includes(context.user.role)) return { items: [] };
    const db = context.db;
    const page = await db.entities.Profile.filter({ verification_status: "pending_review" }, { limit: 50 });
    const items = page.items ?? page;
    return { items };
  });

export const reviewVerification = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ profile_id: z.string().min(1), action: z.enum(["approve", "reject"]) }))
  .handler(async ({ data, context }) => {
    if (!["admin", "verifier"].includes(context.user.role)) return { ok: false, reason: "forbidden" };
    const db = context.db;
    const profile = await db.entities.Profile.get(data.profile_id);
    if (!profile) return { ok: false, reason: "missing" };
    if (data.action === "approve") {
      await db.entities.Profile.update(profile.id, {
        verification_status: "verified",
        licence_verified: true,
        rc_verified: true,
        gender_verified: true,
        office_verified: true,
      });
      await db.entities.Ride.updateMany({ created_by_id: profile.user_id }, { $set: { driver_verified: true } });
      await notify(db, {
        userId: profile.user_id,
        title: "Verification approved",
        body: "Your documents were reviewed and you're now a Verified Commuter on Ridezy.",
      });
    } else {
      await db.entities.Profile.update(profile.id, { verification_status: "rejected" });
      await notify(db, {
        userId: profile.user_id,
        title: "Verification needs update",
        body: "Your documents couldn't be verified. Please review and resubmit your Licence, RC and ID.",
      });
    }
    return { ok: true };
  });

export const listReportsForAdmin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    if (context.user.role !== "admin") return { items: [] };
    const db = context.db;
    const page = await db.entities.Report.filter({}, { sort: "-created_date", limit: 50 });
    const items = page.items ?? page;
    return { items };
  });

// --- Reverse geocode (GPS "Use Current Location") --------------------------
export const reverseGeocode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ lat: z.number(), lng: z.number() }))
  .handler(async ({ data }) => {
    try {
      const url = `${NOMINATIM}/reverse?format=json&lat=${data.lat}&lon=${data.lng}&zoom=14&addressdetails=1`;
      const res = await fetch(url, { headers: { "User-Agent": "Ridezy/1.0 (hello@ridezy.app)" } });
      if (!res.ok) return { label: "", lat: data.lat, lng: data.lng };
      const j = await res.json();
      return { label: shortLocation(j.display_name || ""), lat: data.lat, lng: data.lng };
    } catch {
      return { label: "", lat: data.lat, lng: data.lng };
    }
  });

// --- Verifier / Admin: confirm ID-backed gender ------------------------------
export const confirmGender = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ profile_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    if (!["admin", "verifier"].includes(context.user.role)) return { ok: false, reason: "forbidden" };
    const db = context.db;
    const profile = await db.entities.Profile.get(data.profile_id);
    if (!profile) return { ok: false, reason: "missing" };
    await db.entities.Profile.update(profile.id, { gender_verified: true, office_verified: true });
    await db.entities.Ride.updateMany({ created_by_id: profile.user_id }, { $set: { driver_gender_verified: true } });
    return { ok: true };
  });

// --- Post-ride rating, no-show reporting, commute buddy ----------------------
export const submitRating = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      booking_id: z.string().min(1),
      role: z.enum(["rider", "host"]),
      stars: z.number().int().min(1).max(5),
      tags: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    if (booking.status !== "accepted") return { ok: false, reason: "not_accepted" };
    const isRider = booking.created_by_id === context.user.id;
    const isHost = booking.driver_id === context.user.id;
    if (data.role === "rider" && !isRider) return { ok: false, reason: "forbidden" };
    if (data.role === "host" && !isHost) return { ok: false, reason: "forbidden" };
    const patch =
      data.role === "rider"
        ? { rider_rating: data.stars, rider_tags: (data.tags || "").trim() }
        : { driver_rating: data.stars, driver_tags: (data.tags || "").trim() };
    await db.entities.Booking.update(booking.id, patch);
    return { ok: true };
  });

export const reportNoShow = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    if (booking.no_show) return { ok: false, reason: "already" };
    const isRider = booking.created_by_id === context.user.id;
    const isHost = booking.driver_id === context.user.id;
    if (!isRider && !isHost) return { ok: false, reason: "forbidden" };
    const targetId = isRider ? booking.driver_id : booking.created_by_id;
    await db.entities.Booking.update(booking.id, { no_show: true });
    await db.entities.Profile.updateMany({ user_id: targetId }, { $inc: { no_show_count: 1 } });
    return { ok: true };
  });

export const saveBuddy = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const db = context.db;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    const isRider = booking.created_by_id === context.user.id;
    const isHost = booking.driver_id === context.user.id;
    if (!isRider && !isHost) return { ok: false, reason: "forbidden" };
    const buddyId = isRider ? booking.driver_id : booking.created_by_id;
    const buddyName = isRider ? booking.driver_name : booking.rider_name;
    const existing = await scoped.entities.Buddy.filter({ buddy_user_id: buddyId });
    if ((existing.items ?? existing).length) return { ok: false, reason: "exists" };
    await scoped.entities.Buddy.create({ user_id: context.user.id, buddy_user_id: buddyId, buddy_name: buddyName || "" });
    await db.entities.Booking.update(booking.id, { buddy_saved: true });
    return { ok: true };
  });

export const listNoShowUsers = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    if (context.user.role !== "admin") return { items: [] };
    const db = context.db;
    const page = await db.entities.Profile.filter({ no_show_count: { $gte: 3 } }, { limit: 50 });
    const items = page.items ?? page;
    return { items };
  });

// --- Pillion Route Request (broadcast to nearby hosts) ---------------------
export const createPillionRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      from_location: z.string().min(2).max(90),
      to_location: z.string().min(2).max(90),
      date: z.string().min(8).max(20),
      departure_time: z.string().max(10).optional(),
      pickup_junction: z.string().max(120).optional(),
      urgency: z.enum(["daily", "urgent", "missed"]),
      co_rider_needs: z.enum(["bag", "helmet", "standard"]),
      preferred_route: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const db = context.db;
    const user = context.user;
    const today = todayISO();
    const recentPage = await db.entities.PillionRequest.filter({ created_by_id: user.id }, { sort: "-created_date", limit: 20 });
    const todayList = (recentPage.items ?? recentPage).filter((r) => (r.created_date || "").slice(0, 10) === today);
    if (todayList.length >= 2) return { status: "limit" };

    const profile = first(await db.entities.Profile.filter({ user_id: user.id }));
    // Geocode pickup/drop so hosts can match pillions within 2.5 km of their route.
    const [start, end] = await Promise.all([
      nominatim(data.from_location.trim()).catch(() => null),
      nominatim(data.to_location.trim()).catch(() => null),
    ]);
    const req = await scoped.entities.PillionRequest.create({
      user_id: user.id,
      user_name: profile?.name || user.full_name || "Commuter",
      user_email: user.email || profile?.email || "",
      from_location: data.from_location.trim(),
      to_location: data.to_location.trim(),
      start_lat: start?.lat ?? null,
      start_lng: start?.lng ?? null,
      end_lat: end?.lat ?? null,
      end_lng: end?.lng ?? null,
      date: data.date,
      departure_time: data.departure_time || "",
      pickup_junction: data.pickup_junction?.trim() || "",
      urgency: data.urgency,
      co_rider_needs: data.co_rider_needs,
      preferred_route: data.preferred_route?.trim() || "",
      status: "open",
    });

    // Alert verified hosts whose active rides touch this corridor.
    try {
      const ridesPage = await db.entities.Ride.filter({ status: "active", paused: { $ne: true } }, { limit: 80 });
      let rides = ridesPage.items ?? ridesPage;
      const fromQ = data.from_location.trim().toLowerCase();
      const toQ = data.to_location.trim().toLowerCase();
      const matches = rides.filter(
        (r) =>
          (r.from_location || "").toLowerCase().includes(fromQ) ||
          (r.to_location || "").toLowerCase().includes(toQ) ||
          (r.route_landmarks || "").toLowerCase().includes(fromQ) ||
          (r.route_landmarks || "").toLowerCase().includes(toQ),
      );
      const hostIds = [...new Set(matches.map((r) => r.created_by_id))].filter((id) => id && id !== user.id);
      for (const hid of hostIds) {
        await notify(db, {
          userId: hid,
          title: "Pillion looking for a ride",
          body: `${profile?.name || "A pillion"} is looking for ${data.from_location} → ${data.to_location} on ${data.date}${data.departure_time ? ` at ${data.departure_time}` : ""}. Tap Offer a Ride to accept.`,
          rideId: req.id,
          email: true,
        });
      }
    } catch {}
    const usedAfter = todayList.length + 1;
    return { status: "created", id: req.id, remaining: Math.max(0, 2 - usedAfter) };
  });

// Live daily broadcast counter for the Pillion Route Broadcast form (2/day cap).
export const getPillionBroadcastStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const db = context.db;
    const today = todayISO();
    const page = await db.entities.PillionRequest.filter(
      { created_by_id: context.user.id },
      { sort: "-created_date", limit: 20 },
    );
    const used = (page.items ?? page).filter((r) => (r.created_date || "").slice(0, 10) === today).length;
    const cap = 2;
    return { used, cap, remaining: Math.max(0, cap - used), capped: used >= cap };
  });

export const listPillionRequests = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const db = context.db;
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const page = await db.entities.PillionRequest.filter({ status: "open" }, { sort: "-created_date", limit: 40 });
    let items = page.items ?? page;
    items = items
      .filter((r) => new Date(r.created_date || 0) >= new Date(since))
      .filter((r) => (r.date || "") >= todayISO())
      .filter((r) => r.created_by_id !== context.user.id)
      .slice(0, 20);
    return { items };
  });

export const acceptPillionRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ request_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const db = context.db;
    const user = context.user;
    const req = await db.entities.PillionRequest.get(data.request_id);
    if (!req) return { ok: false, reason: "missing" };
    if (req.status !== "open") return { ok: false, reason: "closed" };
    if (req.created_by_id === user.id) return { ok: false, reason: "own" };

    const myRidesPage = await db.entities.Ride.filter({ created_by_id: user.id }, { sort: "-created_date", limit: 1 });
    const latest = first(myRidesPage);
    if (!latest) return { ok: false, reason: "no_vehicle" };

    const profile = first(await db.entities.Profile.filter({ user_id: user.id }));
    const isBike = latest.vehicle_type === "Bike";
    const seats = isBike ? 1 : Math.min(RATES.Car.maxSeats, Number(latest.seats_total) || 1);
    const { reason, distance: dist } = await verifyCommute(req);
    if (reason) return { ok: false, reason };
    const pricing = pricingFields(dist, validRate(latest.rate_per_km, latest.vehicle_type) ? latest.rate_per_km : RATES[latest.vehicle_type]?.initial, seats, latest.vehicle_type);
    if (!pricing) return { ok: false, reason: "no_route" };
    const hostName = profile?.name || user.full_name || "Host";
    const ride = await scoped.entities.Ride.create({
      trip_type: "commute",
      route_type: "commute",
      plan_type: "one_time",
      vehicle_type: latest.vehicle_type,
      vehicle_model: latest.vehicle_model,
      vehicle_color: latest.vehicle_color || "",
      number_plate: latest.number_plate || "",
      helmet_option: isBike ? latest.helmet_option || "extra_helmet" : "",
      from_location: req.from_location,
      to_location: req.to_location,
      start_lat: req.start_lat,
      start_lng: req.start_lng,
      end_lat: req.end_lat,
      end_lng: req.end_lng,
      date: req.date,
      departure_time: req.departure_time || latest.departure_time || "",
      seats_total: seats,
      seats_available: seats,
      available_seats: seats,
      ...pricing,
      route_landmarks: "",
      route_distance_km: dist,
      distance_km: dist,
      peak_boost: false,
      women_only: false,
      office_only: false,
      allow_flexible: false,
      views: 0,
      status: "active",
      recurring: false,
      paused: false,
      driver_id: user.id,
      driver_name: hostName,
      host_name: hostName,
      host_email: user.email || profile?.email || "",
      driver_office: profile?.office_name || "",
      driver_verified: profile?.verification_status === "verified",
      driver_gender: profile?.gender || "",
      driver_gender_verified: profile?.gender_verified === true,
      driver_rating: latest.driver_rating || 0,
      driver_completed_rides: latest.driver_completed_rides || 0,
      driver_low_cancellation: latest.driver_low_cancellation || false,
    });

    const pin = genPin();
    const pickup = req.pickup_junction || req.from_location;
    const booking = await context.createMatchedBooking(req, {
      ride_id: ride.id,
      driver_id: user.id,
      driver_name: hostName,
      rider_name: req.user_name,
      rider_office: "",
      rider_verified: false,
      pickup_junction: pickup,
      late_fee: 0,
      payment_status: "unpaid",
      payment_method: "",
      start_pin: pin,
      number_plate: ride.number_plate || "",
      status: "accepted",
      trip_type: "commute",
      from_location: req.from_location,
      to_location: req.to_location,
      date: req.date,
      departure_time: ride.departure_time,
      vehicle_type: ride.vehicle_type,
      vehicle_model: ride.vehicle_model,
      price_per_seat: ride.price_per_seat,
    });

    const left = seats - 1;
    await db.entities.Ride.update(ride.id, { seats_available: left, available_seats: left, status: left === 0 ? "full" : "active" });
    await db.entities.PillionRequest.update(req.id, { status: "matched", matched_ride_id: ride.id, matched_host_id: user.id });
    await db.entities.Profile.updateMany({ user_id: user.id }, { $inc: { completed_rides: 1 } });
    await db.entities.Profile.updateMany({ user_id: req.created_by_id }, { $inc: { completed_rides: 1 } });
    await refreshTrust(db, user.id);
    await refreshTrust(db, req.created_by_id);
    await notify(db, {
      userId: req.created_by_id,
      title: "Ride Confirmed!",
      body: `Ride Confirmed! ${hostName} accepted your pillion request for ${req.from_location} → ${req.to_location}. Meet at ${pickup} • Start PIN: ${pin}.`,
      bookingId: booking.id,
      rideId: ride.id,
      email: true,
    });
    return { ok: true, ride_id: ride.id };
  });

// --- Host-Safe Ride-Share Reduction -----------------------------------------
const currentMonth = () => new Date().toISOString().slice(0, 7);
const ensureMonthlyReset = async (db, profile) => {
  const m = currentMonth();
  if (!profile || profile.reductions_reset_month !== m) {
    if (profile) {
      await db.entities.Profile.update(profile.id, {
        host_monthly_reductions_accepted: 0,
        pillion_monthly_reductions_used: 0,
        reductions_reset_month: m,
      });
    }
    return { host: 0, pillion: 0 };
  }
  return {
    host: Number(profile.host_monthly_reductions_accepted) || 0,
    pillion: Number(profile.pillion_monthly_reductions_used) || 0,
  };
};

export const requestReduction = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().min(1), requested_amount: z.number().min(0).max(50000) }))
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const db = context.db;
    const user = context.user;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (!booking) return { ok: false, reason: "missing" };
    if (booking.created_by_id !== user.id) return { ok: false, reason: "forbidden" };
    if (booking.status !== "accepted") return { ok: false, reason: "not_accepted" };
    const ride = await db.entities.Ride.get(booking.ride_id);
    if (!ride) return { ok: false, reason: "missing" };
    if (!ride.allow_flexible) return { ok: false, reason: "not_flexible" };

    const profile = first(await db.entities.Profile.filter({ user_id: user.id }));
    const counters = await ensureMonthlyReset(db, profile);
    if (counters.pillion >= 6) return { ok: false, reason: "pillion_cap" };

    const existingPage = await db.entities.ReductionRequest.filter({ booking_id: booking.id, status: "pending" });
    if ((existingPage.items ?? existingPage).length) return { ok: false, reason: "exists" };

    const posted = Number(booking.price_per_seat) || 0;
    const floor = reductionFloor(booking.segment_metres ? booking : ride);
    const requested = data.requested_amount;
    if (!Number.isInteger(requested) || requested >= posted || requested < floor) return { ok: false, reason: "below_floor" };

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await scoped.entities.ReductionRequest.create({
      booking_id: booking.id,
      ride_id: booking.ride_id,
      pillion_id: user.id,
      pillion_name: profile?.name || user.full_name || "Commuter",
      host_id: booking.driver_id,
      posted_amount: posted,
      floor_amount: floor,
      requested_amount: requested,
      vehicle_type: ride.vehicle_type,
      status: "pending",
      expires_at: expiresAt,
    });
    await notify(db, {
      userId: booking.driver_id,
      title: "Ride-share reduction request",
      body: `${profile?.name || "Pillion"} requested ₹${requested} for ${booking.from_location} → ${booking.to_location} (posted ₹${posted}). Open My Trips to accept or decline.`,
      bookingId: booking.id,
      rideId: booking.ride_id,
    });
    return { ok: true, floor, requested, remaining: 5 - counters.pillion };
  });

export const respondReduction = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ reduction_id: z.string().min(1), action: z.enum(["accept", "decline"]) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const user = context.user;
    const red = await db.entities.ReductionRequest.get(data.reduction_id);
    if (!red) return { ok: false, reason: "missing" };
    if (red.host_id !== user.id) return { ok: false, reason: "forbidden" };
    if (red.status !== "pending") return { ok: false, reason: "closed" };
    if (new Date(red.expires_at) < new Date()) {
      await db.entities.ReductionRequest.update(red.id, { status: "expired" });
      return { ok: false, reason: "expired" };
    }

    if (data.action === "decline") {
      await db.entities.ReductionRequest.update(red.id, { status: "declined" });
      await notify(db, {
        userId: red.pillion_id,
        title: "Reduction declined",
        body: "Your ride-share reduction request was declined by the host. Book at the listed amount or choose another ride.",
        bookingId: red.booking_id,
        rideId: red.ride_id,
      });
      return { ok: true };
    }

    const hostProfile = first(await db.entities.Profile.filter({ user_id: user.id }));
    const counters = await ensureMonthlyReset(db, hostProfile);
    if (counters.host >= 4) {
      await db.entities.ReductionRequest.update(red.id, { status: "declined" });
      await notify(db, {
        userId: red.pillion_id,
        title: "Host monthly quota completed",
        body: "This host has already accepted reduced ride-share requests for this month and their quota is completed. Please book at the listed amount or choose another ride.",
        bookingId: red.booking_id,
        rideId: red.ride_id,
      });
      return { ok: false, reason: "host_cap" };
    }

    const booked = await db.entities.Booking.get(red.booking_id);
    if (booked?.status !== "accepted") return {ok:false,reason:"closed"};
    const original = booked.segment_metres ? booked : await db.entities.Ride.get(red.ride_id);
    if (!original || !Number.isInteger(red.requested_amount) || red.requested_amount < reductionFloor(original) ||
        red.requested_amount >= original.price_per_seat) return { ok: false, reason: "invalid_amount" };
    await db.entities.Booking.update(red.booking_id, { price_per_seat: red.requested_amount });
    await db.entities.ReductionRequest.update(red.id, { status: "accepted", agreed_amount: red.requested_amount });
    await db.entities.Profile.updateMany({ user_id: user.id }, { $inc: { host_monthly_reductions_accepted: 1 } });
    await db.entities.Profile.updateMany({ user_id: red.pillion_id }, { $inc: { pillion_monthly_reductions_used: 1 } });
    await notify(db, {
      userId: red.pillion_id,
      title: "Reduction accepted!",
      body: `Your host accepted ₹${red.requested_amount} for the ride. Pay the agreed amount at drop-off.`,
      bookingId: red.booking_id,
      rideId: red.ride_id,
    });
    return { ok: true, agreed: red.requested_amount };
  });

export const getReductions = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const db = context.db;
    const now = new Date();
    const incPage = await db.entities.ReductionRequest.filter({ host_id: context.user.id }, { sort: "-created_date", limit: 40 });
    const outPage = await db.entities.ReductionRequest.filter({ pillion_id: context.user.id }, { sort: "-created_date", limit: 40 });
    const expiredIds = [];
    const incoming = (incPage.items ?? incPage)
      .filter((r) => {
        if (r.status === "pending" && new Date(r.expires_at) < now) {
          expiredIds.push(r.id);
          return false;
        }
        return true;
      })
      .slice(0, 20);
    const outgoing = (outPage.items ?? outPage)
      .map((r) =>
        r.status === "pending" && new Date(r.expires_at) < now ? { ...r, status: "expired" } : r,
      )
      .slice(0, 20);
    for (const id of expiredIds) {
      try {
        await db.entities.ReductionRequest.update(id, { status: "expired" });
      } catch {}
    }
    return { incoming, outgoing };
  });

// --- Host Ride Plan: edit ride + view counter -------------------------------
export const updateRide = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      ride_id: z.string().min(1),
      departure_time: z.string().max(10).optional(),
      seats_available: z.number().int().min(0).max(RATES.Car.maxSeats).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.db;
    const ride = await db.entities.Ride.get(data.ride_id);
    if (!ride) return { ok: false, reason: "missing" };
    if (ride.created_by_id !== context.user.id) return { ok: false, reason: "forbidden" };
    const patch = {};
    if (data.departure_time) patch.departure_time = data.departure_time;
    if (ride.route_stops && typeof data.seats_available === "number" && data.seats_available !== ride.seats_available) {
      const reason = await context.changeSegment(ride, "capacity", null, null, data.seats_available);
      if (reason !== "ok") return {ok:false,reason};
    } else if (!ride.route_stops && typeof data.seats_available === "number") {
      const taken = await db.entities.Booking.count({ ride_id: ride.id, status: "accepted" });
      const seats = Math.max(0, Math.min((Number(ride.seats_total) || 1) - taken, data.seats_available));
      patch.seats_available = seats;
      patch.available_seats = seats;
      patch.status = seats <= 0 ? "full" : "active";
    }
    if (Object.keys(patch).length) await db.entities.Ride.update(ride.id, patch);
    return { ok: true };
  });

export const trackRideView = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ride_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    try {
      await db.entities.Ride.updateMany({ id: data.ride_id }, { $inc: { views: 1 } });
    } catch {}
    return { ok: true };
  });

export const getHostRidePlan = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const db = context.db;
    const profile = first(await db.entities.Profile.filter({ user_id: context.user.id }));
    const myRidesPage = await db.entities.Ride.filter({ created_by_id: context.user.id }, { sort: "-created_date", limit: 50 });
    const rides = myRidesPage.items ?? myRidesPage;
    const rideIds = rides.map((r) => r.id);
    const bookingsPage = rideIds.length
      ? await db.entities.Booking.filter({ ride_id: { $in: rideIds }, status: "accepted" }, { sort: "created_date", limit: 200 })
      : [];
    const bookings = bookingsPage.items ?? bookingsPage;
    const plans = rides.map((ride) => {
      const rideBookings = bookings.filter((b) => b.ride_id === ride.id);
      const total = rideBookings.reduce((s, b) => s + Number(b.price_per_seat || 0), 0);
      return {
        ride_id: ride.id,
        coRiders: rideBookings.length,
        totalShare: total,
        seats_total: Number(ride.seats_total) || 0,
        seats_available: Number(ride.seats_available) || 0,
        views: Number(ride.views) || 0,
        date: ride.date,
        departure_time: ride.departure_time,
        from_location: ride.from_location,
        to_location: ride.to_location,
        riders: rideBookings.map((b) => ({
          booking_id: b.id,
          name: b.rider_name,
          pickup: b.pickup_junction || ride.from_location,
          drop: ride.to_location,
          amount: Number(b.price_per_seat) || 0,
        })),
      };
    });
    return { plans, hasPhoto: Boolean(profile?.photo_uri) };
  });

// --- Shared, cross-device PWA settings (public-read, admin-write) -----------
export const getAppConfig = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const db = context.db;
    try {
      const page = await db.entities.AppConfig.filter({ key: "global" }, { limit: 1 });
      const rec = first(page);
      return { apk_download_url: rec?.apk_download_url || "" };
    } catch {
      return { apk_download_url: "" };
    }
  });

export const setAppConfig = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      apk_download_url: z.string().max(400).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") return { ok: false, reason: "forbidden" };
    const db = context.db;
    const page = await db.entities.AppConfig.filter({ key: "global" }, { limit: 1 });
    const rec = first(page);
    const payload = {
      key: "global",
      apk_download_url: data.apk_download_url ?? rec?.apk_download_url ?? "",
    };
    if (rec) await db.entities.AppConfig.update(rec.id, payload);
    else await db.entities.AppConfig.create(payload);
    return { ok: true };
  });

// --- Pillions Along Your Route (host feed) ---------------------------------
// Matches open Pillion Route Broadcasts whose geocoded pickup is within 2.5 km
// of the host's OSRM route polyline, returning walk-in / shared-ride / walk-out
// distances + a match score for the host feed's HOP-IN / HOP-OFF preview.
const osrmPolyline = async (startLat, startLng, endLat, endLng) => {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${startLng},${startLat};${endLng},${endLat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { headers: { "User-Agent": "Ridezy/1.0 (hello@ridezy.app)" } });
    if (!res.ok) return [];
    const json = await res.json();
    return json.routes?.[0]?.geometry?.coordinates || [];
  } catch {
    return [];
  }
};

const nearestOnPoly = (poly, lat, lng) => {
  if (!poly.length || typeof lat !== "number" || typeof lng !== "number") return null;
  let best = null;
  let cum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [plng, plat] = poly[i];
    if (i > 0) cum += haversineKm({ lat: poly[i - 1][1], lng: poly[i - 1][0] }, { lat: plat, lng: plng });
    const d = haversineKm({ lat, lng }, { lat: plat, lng: plng });
    if (!best || d < best.distKm) best = { index: i, lat: plat, lng: plng, distKm: d, cumKm: cum };
  }
  return best;
};

export const listPillionsAlongRoute = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ride_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const ride = await db.entities.Ride.get(data.ride_id);
    if (!ride || ride.created_by_id !== context.user.id) return { route: null, matches: [] };

    const poly = await osrmPolyline(ride.start_lat, ride.start_lng, ride.end_lat, ride.end_lng);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const reqPage = await db.entities.PillionRequest.filter({ status: "open" }, { sort: "-created_date", limit: 60 });
    const reqs = (reqPage.items ?? reqPage)
      .filter((r) => new Date(r.created_date || 0) >= new Date(since))
      .filter((r) => (r.date || "") >= todayISO())
      .filter((r) => r.created_by_id !== context.user.id)
      .filter((r) => typeof r.start_lat === "number" && typeof r.end_lat === "number");

    const matches = [];
    for (const r of reqs) {
      const hopIn = poly.length ? nearestOnPoly(poly, r.start_lat, r.start_lng) : null;
      const hopOff = poly.length ? nearestOnPoly(poly, r.end_lat, r.end_lng) : null;
      const walkIn = hopIn ? Math.round(hopIn.distKm * 10) / 10 : 99;
      if (walkIn > 2.5) continue;
      const walkOut = hopOff ? Math.round(hopOff.distKm * 10) / 10 : 0;
      const shared = hopIn && hopOff ? Math.abs(Math.round((hopOff.cumKm - hopIn.cumKm) * 10) / 10) : 0;
      let pct = 0;
      if (walkIn <= 0.3) pct = 95;
      else if (walkIn <= 1) pct = 88;
      else if (walkIn <= 2.5) pct = 80;
      if (r.date === ride.date) pct = Math.min(99, pct + 4);
      if (r.departure_time && r.departure_time === ride.departure_time) pct = Math.min(99, pct + 2);
      matches.push({
        request_id: r.id,
        user_id: r.user_id,
        user_name: r.user_name,
        from_location: r.from_location,
        to_location: r.to_location,
        date: r.date,
        departure_time: r.departure_time || "",
        pickup_junction: r.pickup_junction || r.from_location,
        urgency: r.urgency,
        co_rider_needs: r.co_rider_needs,
        fuel_share: Number(ride.price_per_seat) || 0,
        match_pct: pct,
        walk_in_km: walkIn,
        shared_ride_km: shared,
        walk_out_km: walkOut,
        pillion_start: { lat: r.start_lat, lng: r.start_lng },
        pillion_end: { lat: r.end_lat, lng: r.end_lng },
        hop_in: hopIn ? { lat: hopIn.lat, lng: hopIn.lng } : null,
        hop_off: hopOff ? { lat: hopOff.lat, lng: hopOff.lng } : null,
      });
    }
    matches.sort((a, b) => b.match_pct - a.match_pct);
    return {
      route: {
        geometry: poly,
        from_location: ride.from_location,
        to_location: ride.to_location,
        date: ride.date,
        departure_time: ride.departure_time,
        vehicle_type: ride.vehicle_type,
        price_per_seat: Number(ride.price_per_seat) || 0,
      },
      matches: matches.slice(0, 12),
    };
  });
export const readChat = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ booking_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { db, user } = context;
    const booking = await db.entities.Booking.get(data.booking_id);
    if (booking?.status !== "accepted") throw new Error("Booking unavailable");
    const ride = await db.entities.Ride.get(booking.ride_id);
    if (!ride || ![ride.created_by_id, booking.created_by_id].includes(user.id)) throw new Error("Forbidden");
    const messages = await db.entities.ChatMessage.filter({ booking_id: booking.id }, { limit: 200 });
    return { role: user.id === ride.created_by_id ? "host" : "pillion", messages: messages.reverse() };
  });
