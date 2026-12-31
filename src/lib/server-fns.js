import { priceCategory } from './pricing-zone.js';
import { commuteWeek, WEEKDAYS, planPatch } from "./commute-week.js";
import {commuteStops, matchCommutes, publicRoute} from './commute.server.js';
import { orderedStops, segmentQuote, matchStops } from "./ride-segments.js";
import { RATES, seatOptions, seatQuote, repeatPrice, reductionFloor } from "./ride-pricing.js";
import { currentRates } from "./prices.server";
import { haversineKm, WALK_LIMIT } from "./city-limit.js";
import { getRoadRoutes, verifyRoute, verifyCommute } from "./road-routes.server.js";
import { canDepart, indiaTime } from "./departure";
import { normalizePlate, plateHint, validateRC } from "./indian-docs";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { shortLocation, stripWardPrefix, isGenericCity } from "@/lib/format";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const first = (value) => (Array.isArray(value) ? value[0] : value?.items?.[0]);

const todayISO = () => new Date().toISOString().slice(0, 10);

import { notify, notifyMatchingAlerts, notifyStaff } from './ride-events.server';
import { lowCancellation, refreshTrust } from './reputation.server';
import { blockedIds, isBlocked } from './blocks.server.js';
import { TOO_MANY } from './limits';
import { withinLimit } from './rate-limit.server';
import { eligibleHost, nameLocked, personVerified, basicVerified } from './trust';

const walkPoint=z.object({lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180)}).optional();
export const publicSearch = createServerFn({ method: "POST" })
  .validator(z.object({
    origin:walkPoint,destination:walkPoint,
    mode: z.enum(["commute", "intercity"]), date: z.string().date(), vehicle: z.enum(["Car", "Bike"]).optional(),
    from: z.string().trim().min(1).max(180), to: z.string().trim().min(1).max(180),
  }))
  .handler(async ({ data }) => {
    const { searchPublicRides, visitorAllowed } = await import("./database.server");
    if (!await visitorAllowed("search", 60, 60)) throw new Error(TOO_MANY);
    return searchPublicRides(data);
  });

// No login: the home page and the rules show these too.
export const getRates = createServerFn({ method: "GET" }).handler(async () => {
  const { publicRates } = await import("./database.server");
  return publicRates();
});

export const listRides = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      trip_type: z.enum(["commute", "intercity"]),
      origin:walkPoint,destination:walkPoint,
      from: z.string().max(180).optional(),
      to: z.string().max(180).optional(),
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
    if(data.trip_type==="commute" && !data.date)query.date={$gte:todayISO()};
    const page = await db.entities.Ride.filter(query, { sort: "date", limit: data.trip_type==="commute" ? 500 : 60 });
    let items = page.items ?? page;
    const blocked = await blockedIds(db, context.user.id);
    items = items.filter((r) => !blocked.has(r.created_by_id));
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
    const isVerifiedFemale = personVerified(me) && me?.gender === "female" && me?.gender_verified === true;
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
    items=items.filter(r=>!r.schedule_hold);
    const automatic = data.trip_type==='commute' ? items.filter(r=>r.auto_commute) : [];
    const matches = await matchCommutes(automatic,data.origin,data.destination);
    if(data.trip_type==='commute')items=items.filter(r=>!r.auto_commute);
    // Geocode the destination so rides whose destination coordinates are
    // within 1.5 km also match, alongside the exact / partial name match.
    let toCoords = null;
    if (toQ && items.length) {
      try {
        toCoords = data.destination ?? await nominatim(data.to.trim());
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
    const legacy = items.filter(r => !r.route_stops || !fromQ || !toQ || matchStops(r,fromQ,toQ) ||
      (!hitText(toQ,r.to_location,r.route_landmarks) && hitTo(r)));
    const browse = !fromQ && !toQ ? automatic.filter(r=>canDepart(r.date,r.departure_time)) : [];
    return [...matches,...browse,...legacy].slice(0,20).map(({number_plate,host_email,...r})=>publicRoute(r));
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
      price_per_seat: z.number().int().min(0).max(50000),
      stops: z.array(z.object({ label: z.string().trim().min(1).max(160), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })).max(20).default([]),
      route_key:z.string().length(64).optional(),
      route_index: z.number().int().min(0).max(2).default(0),
      route_distance_km: z.number().min(0).max(2000).optional(),
      start_lat: z.number().min(-90).max(90).optional(),
      start_lng: z.number().min(-180).max(180).optional(),
      end_lat: z.number().min(-90).max(90).optional(),
      end_lng: z.number().min(-180).max(180).optional(),
      recurring: z.boolean().optional(),
      commute_days: z.array(z.enum(WEEKDAYS)).min(1).max(7).optional(),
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

    if (!eligibleHost(profile, data.number_plate) || (data.women_only && !(personVerified(profile) && profile.gender === 'female' && profile.gender_verified))) return { status: "unverified" };

    const recurring = data.trip_type === "commute" && data.recurring === true;
    const dates = recurring ? commuteWeek(data.date,data.commute_days ?? []) : [data.date];
    if (!dates.length) return {status:"schedule"};
    if (data.date < indiaTime().date || !canDepart(dates[0],data.departure_time)) return {status:"past"};
    const existing = await scoped.entities.Ride.filter({date:{$in:dates}});
    const capped = dates.find(date=>existing.filter(r=>!r.paused && r.date===date).length>=4);
    if(capped)return {status:"cap",date:capped};

    const completed = Number(profile?.completed_rides) || 0;
    const cancellations = Number(profile?.cancellations) || 0;
    const driverRating = Number(profile?.rating) || 0;
    const driverLow = lowCancellation(completed, cancellations);

    const hostName = profile?.name || user.full_name || "Commuter";
    if(data.trip_type==='commute' && !data.route_key)return {status:'fare_changed'};
    const check = await verifyRoute(data, data.trip_type);
    if (check?.reason) return { status: check.reason };
    const dist = check.distance;
    const category = priceCategory(data, dist);
    const options = seatOptions(dist, seats, data.vehicle_type, (await currentRates(context.db))[category]);
    const pricing = seatQuote(options, data.price_per_seat, dist, seats);
    if (!pricing || pricing.price_per_seat !== data.price_per_seat || dist !== data.route_distance_km)
      return { status: "fare_changed" };
    const auto = data.trip_type==="commute";
    const stops = auto ? commuteStops(check,data.from_location,data.to_location) : orderedStops({ geometry: check.geometry, distance_m: check.metres }, data.from_location, data.to_location, data.stops);
    if (!stops) return { status: "invalid_stops" };
    const base = {
      route_stops: stops,
      ...(auto && {auto_commute:true,commute_path:check.geometry}),
      trip_type: data.trip_type,
      route_type: data.trip_type,
      plan_type: recurring ? "daily_commute" : "one_time",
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
      pricing_category: category,
      route_landmarks: auto ? "" : stops.slice(1,-1).map(p => p.label).join(", "),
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

    // A single insert prevents publishing a partial schedule on failure.
    let ride;
    if (recurring) {
      const group = crypto.randomUUID();
      const timetable=Object.fromEntries(data.commute_days.map(day=>[day,data.departure_time]));
      if(profile.approved_expiry<dates.at(-1))return {status:'unverified'};
      const {error}=await context.client.from('ridezy_weekly_plans').insert({
        id:group,owner_id:user.id,starts:data.date,template:base,timetable
      });
      if(error)throw error;
      [ride]=await scoped.entities.Ride.filter({weekly_plan:group},{sort:'date',limit:1});
    } else {
      ride=await scoped.entities.Ride.create({...base,date:data.date});
    }
    await notifyMatchingAlerts(context.db, ride);
    return { id: ride.id };
  });

export const requestSeat = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ride_id: z.string().min(1), origin:walkPoint,destination:walkPoint, pickup_junction: z.string().min(1).max(120).optional(), pickup_index: z.number().int().optional(), drop_index: z.number().int().optional(), expected_price: z.number().int().optional() }))
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const user = context.user;
    const db = context.db;

    const ride = await db.entities.Ride.get(data.ride_id);
    if (!ride) return { status: "missing" };
    if (ride.created_by_id === user.id) return { status: "own" };
    // Reads as unavailable, so nobody is told they were blocked.
    if (await isBlocked(db, user.id, ride.created_by_id)) return { status: "closed" };
    if (ride.status === "closed") return { status: "closed" };
    if (ride.paused || ride.schedule_hold) return { status: "paused" };
    if (Number(ride.seats_available ?? 0) < 1) return { status: "full" };

    const profile = first(await scoped.entities.Profile.filter({ user_id: user.id }));
    if (!basicVerified(profile) || ((ride.trip_type==='intercity' || ride.women_only) && !personVerified(profile))) return {status:'verify'};
    if (ride.women_only && !(profile?.gender === "female" && profile?.gender_verified === true))
      return { status: "women_only" };

    if (ride.office_only && (!profile?.office_name?.trim() || profile.office_name.trim().toLowerCase() !== ride.driver_office?.trim().toLowerCase())) return {status:"restricted"};
    let meeting;
    if(ride.auto_commute){
      const [candidate]=await matchCommutes([ride],data.origin,data.destination);
      meeting=candidate?.match;
      if(!meeting || meeting.start!==data.pickup_index || meeting.end!==data.drop_index)
        return {status:'invalid_stops'};
    }
    const segment = meeting ?? segmentQuote(ride, data.pickup_index, data.drop_index);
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
      ...(meeting && {meeting:{pick:meeting.pick,exit:meeting.exit,walkIn:meeting.walkIn,walkOut:meeting.walkOut}}),
      pickup_junction: segment?.pickup ?? data.pickup_junction.trim(),
      ...(segment && { pickup_index:data.pickup_index, drop_index:data.drop_index, segment_metres:segment.metres, minimum_fare:segment.minimum }),
      late_fee: 0,
      payment_status: "unpaid",
      payment_method: "",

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
      event:'request',title:"New seat request",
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
    const {data:weeklyPlans,error:planError}=await context.client.from('ridezy_weekly_plans')
      .select('id,starts,timetable,override_week,override_times,skipped,paused,revision,origin:template->>from_location,destination:template->>to_location')
      .eq('owner_id',user.id).order('starts');
    if(planError)throw planError;

    const ridesPage = await db.entities.Ride.filter({ created_by_id: user.id }, { sort: "-created_date", limit: 50 });
    const rides = (ridesPage.items ?? ridesPage).filter(r=>!r.weekly_plan || !r.paused);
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
      weeklyPlans,
      offered: rides.map((ride) => ({
        ride:publicRoute(ride),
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
              meeting:b.meeting,
              pickup_junction: b.pickup_junction,
              to_location: b.to_location,
              price_per_seat: b.price_per_seat,
              segment_metres: b.segment_metres,
              status: b.status,
              ride_status: b.ride_status || "scheduled",
              late_fee: Number(b.late_fee) || 0,
              payment_status: b.payment_status || "unpaid",
              payment_method: b.payment_method || "",
              completed_at:b.completed_at,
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
          ...Object.fromEntries(Object.entries(b).filter(([k])=>!['start_pin','host_live_lat','host_live_lng'].includes(k))),
          host_lat:accepted && b.heading ? b.host_lat : null,
          host_lng:accepted && b.heading ? b.host_lng : null,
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
          start_lat: r?.route_stops?.[b.pickup_index]?.lat ?? r?.start_lat ?? null,
          start_lng: r?.route_stops?.[b.pickup_index]?.lng ?? r?.start_lng ?? null,
          end_lat: r?.route_stops?.[b.drop_index]?.lat ?? r?.end_lat ?? null,
          end_lng: r?.route_stops?.[b.drop_index]?.lng ?? r?.end_lng ?? null,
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
      const reason = await context.changeSegment(ride, "decline", booking);
      if (reason === "ok") await notify(db,{userId:booking.created_by_id,rideId:ride.id,bookingId:booking.id,title:'Seat request declined',body:'Your host could not accept the request.'});
      return { ok: reason === "ok", reason };
    }
    if (booking.status === "accepted") return { ok: true };
    if (ride.date < indiaTime().date) return { ok: false, reason: "closed" };
    if (await isBlocked(db, context.user.id, booking.created_by_id)) return { ok: false, reason: "unavailable" };

    const passenger = first(await db.entities.Profile.filter({user_id:booking.created_by_id}));
    if (!basicVerified(passenger) || (ride.trip_type==='intercity' && !personVerified(passenger)) ||
        (ride.women_only && !(personVerified(passenger) && passenger.gender==='female' && passenger.gender_verified)))
      return {ok:false,reason:'verify'};
    if (ride.route_stops) {
      if(ride.auto_commute && (!booking.meeting || !canDepart(ride.date,ride.departure_time)))return {ok:false,reason:'closed'};
      const segment = segmentQuote(ride, booking.pickup_index, booking.drop_index);
      if (!segment || booking.price_per_seat !== segment.price) return {ok:false,reason:"invalid_stops"};
    }
    // The database takes the seat in one locked step, so two requests can never share it.
    const reason = await context.changeSegment(ride, "accept", booking);
    if (reason !== "ok") return { ok: false, reason };
    const left = (await db.entities.Ride.get(ride.id)).seats_available;

    const pickup = booking.pickup_junction || ride.from_location;
    await notify(db, {
      userId: booking.created_by_id,
      event:'accepted', title:'Ride Confirmed!',
      body:'Meet at '+pickup+'. Your seat to '+booking.to_location+' is confirmed.',

      bookingId: booking.id,
      rideId: ride.id,
    });
    await notify(db,{userId:ride.created_by_id,title:'Ride accepted',body:'Your passenger is confirmed for '+pickup,bookingId:booking.id,rideId:ride.id,event:'accepted'});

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
    if (["in_progress","completed"].includes(booking.ride_status)) return {ok:false,reason:booking.ride_status};
    if (booking.status === "declined") return { ok: true };

    const wasAccepted = booking.status === "accepted";
    const reason = await context.changeSegment(ride, "cancel", booking);
    if (reason !== "ok") return { ok: false, reason };
    if (booking.heading) await db.entities.Booking.update(booking.id,{heading:false,host_lat:null,host_lng:null,host_live_at:null,eta_minutes:null});
    if (wasAccepted) {
      await db.entities.Profile.updateMany({ user_id: user.id }, { $inc: { cancellations: 1 } });
      await refreshTrust(db, user.id);
    }

    const otherId = isDriver ? booking.created_by_id : ride.created_by_id;
    await notify(db, {
      userId: otherId,
      event:'cancelled', title:'Booking cancelled',
      body: `${isDriver ? "The driver" : "The pillion"} cancelled your ride to ${booking.to_location}.`,
      bookingId: booking.id,
      rideId: ride.id,
    });
    return { ok: true };
  });

export const manageWeeklyPlan=createServerFn({method:'POST'}).middleware([requireUser])
.validator(z.object({id:z.string().uuid(),revision:z.number().int(),action:z.discriminatedUnion('kind',[
  z.object({kind:z.literal('pause'),paused:z.boolean()}),
  z.object({kind:z.literal('skip'),date:z.string().date(),skip:z.boolean()}),
  z.object({kind:z.literal('week'),week:z.string().date(),times:z.record(z.string(),z.string())}),
  z.object({kind:z.literal('future'),times:z.record(z.string(),z.string())})
])}))
.handler(async({data,context})=>{
  const mine=()=>context.client.from('ridezy_weekly_plans');
  const owner=context.user.id;
  const {data:plan,error}=await mine().select('starts,skipped,revision').eq('id',data.id).eq('owner_id',owner).maybeSingle();
  if(error || !plan || plan.revision!==data.revision)return {ok:false};
  const patch=planPatch(plan,data.action,indiaTime().date);
  if(!patch)return {ok:false};
  const result=await mine().update({...patch,revision:plan.revision+1})
    .eq('id',data.id).eq('owner_id',owner).eq('revision',plan.revision).select('id').maybeSingle();
  if(result.error)throw result.error;
  return {ok:!!result.data};
});

export const submitReport = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      reported_user_id: z.string().uuid(),
      reported_name: z.string().max(80).optional(),
      reason: z.string().max(500).optional(),
      blocked: z.boolean(),
      booking_id: z.string().uuid().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db, scoped, user, client } = context;
    if (data.reported_user_id === user.id || !await db.entities.User.get(data.reported_user_id)) return { ok: false, reason: "missing" };
    const reason = data.reason?.trim() || "";
    const trip = data.booking_id ? await db.entities.Booking.get(data.booking_id) : null;
    const both = trip && [trip.created_by_id, trip.driver_id];
    // A block without a reason isn't something staff need to look at.
    const wanted = Boolean(reason) || !data.blocked;
    // Ten a day, so nobody can bury other people's reports. A block always works.
    const open = wanted && await withinLimit(client, "report", user.id, 10, 86400);
    if (wanted && !open && !data.blocked) return { ok: false, reason: "limit" };
    await scoped.entities.Report.create({
      reporter_id: user.id,
      reported_user_id: data.reported_user_id,
      reported_name: data.reported_name?.trim() || "",
      reason,
      blocked: data.blocked,
      booking_id: both?.includes(user.id) && both.includes(data.reported_user_id) ? trip.id : "",
      status: open ? "open" : "none",
    });
    if (open) await notifyStaff(db, ["admin"], "New safety report", `${data.reported_name?.trim() || "Someone"} was reported.`);
    return { ok: true, sent: open };
  });

export const listBlockedPeople = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const reports = await context.scoped.entities.Report.filter({ blocked: true });
    const people = new Map();
    for (const r of reports)
      if (!people.has(r.reported_user_id))
        people.set(r.reported_user_id, { user_id: r.reported_user_id, name: r.reported_name || "Ridezy user" });
    return { items: [...people.values()] };
  });

// Lifts only the caller's own block. The report itself stays for review.
export const unblockUser = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ user_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    await context.scoped.entities.Report.updateMany(
      { reported_user_id: data.user_id, blocked: true },
      { $set: { blocked: false } },
    );
    return { ok: true };
  });

export const getNotifications = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const scoped = context.scoped;
    const page = await context.db.entities.Notification.filter(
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

// Kilometres this person really shared, as a rider and as a host. Only finished rides count, and only the rider's part.
async function sharedKm(db, userId) {
  const done = { status: "accepted", ride_status: "completed" };
  const trips = (await Promise.all([
    db.entities.Booking.filter({ ...done, created_by_id: userId }),
    db.entities.Booking.filter({ ...done, driver_id: userId }),
  ])).flat();
  const whole = [...new Set(trips.filter((b) => !b.segment_metres).map((b) => b.ride_id).filter(Boolean))];
  const rides = whole.length ? await db.entities.Ride.filter({ id: { $in: whole } }) : [];
  const length = Object.fromEntries(rides.map((r) => [r.id, Number(r.route_distance_km) || 0]));
  return Math.round(trips.reduce((sum, b) => sum + (b.segment_metres ? b.segment_metres / 1000 : length[b.ride_id] || 0), 0));
}

// Photos are private, so only ever open one from this person's own folder.
const ownPhoto = (userId, path) => new RegExp(`^${userId}/[a-f0-9-]{36}(\\.jpg)?$`).test(path || "");

export const getProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const { user, client } = context;
    const profile = first(await context.scoped.entities.Profile.filter({ user_id: user.id }));
    const [km, photo] = await Promise.all([
      sharedKm(context.db, user.id),
      ownPhoto(user.id, profile?.photo_uri) ? client.storage.from("ridezy-private").createSignedUrl(profile.photo_uri, 3600) : null,
    ]);
    const completed = Number(profile?.completed_rides) || 0;

    return {
      profile: profile ?? null,
      fallbackName: user.full_name || "",
      email: user.email || "",
      photoUrl: photo?.data?.signedUrl || "",
      stats: {
        completedRides: completed,
        lowCancellation: lowCancellation(completed, Number(profile?.cancellations) || 0),
        rating: Number(profile?.rating) || 0,
        sharedKm: km,
      },
    };
  });

// Photos of the people this person has a confirmed ride with, by user id. They stop when the ride ends or is cancelled.
export const getRiderPhotos = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const { db, user, client } = context;
    const [ridden, hosted, blocked] = await Promise.all([
      db.entities.Booking.filter({ created_by_id: user.id, status: "accepted" }),
      db.entities.Booking.filter({ driver_id: user.id, status: "accepted" }),
      blockedIds(db, user.id),
    ]);
    const today = indiaTime().date;
    const active = (b) => b.ride_status === "in_progress" || (b.ride_status !== "completed" && b.date >= today);
    const ids = [...new Set([...ridden.filter(active).map((b) => b.driver_id), ...hosted.filter(active).map((b) => b.created_by_id)])]
      .filter((id) => id && !blocked.has(id));
    const people = ids.length ? (await db.entities.Profile.filter({ user_id: { $in: ids } })).filter((p) => ownPhoto(p.user_id, p.photo_uri)) : [];
    if (!people.length) return { photos: {} };
    const { data } = await client.storage.from("ridezy-private").createSignedUrls(people.map((p) => p.photo_uri), 3600);
    return { photos: Object.fromEntries((data ?? []).map((link, i) => [people[i].user_id, link.signedUrl]).filter(([, url]) => url)) };
  });

// Saves only the fields it is given, so each part of Profile can save on its own.
export const saveProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().trim().min(2).max(60),
      phone: z.string().regex(/^[6-9]\d{9}$/),
      whatsapp_alerts: z.boolean(),
      email_alerts: z.boolean(),
      gender: z.enum(["male", "female", "other", ""]),
      share_direct_calls: z.boolean(),
      office_name: z.string().trim().max(90),
      upi_id: z.string().trim().max(80).regex(/^([\w.-]{2,}@[\w.-]{2,})?$/),
      emergency_contact_number: z.string().regex(/^(\+?\d{8,15})?$/),
      photo_uri: z.string().max(120),
    }).partial(),
  )
  .handler(async ({ data, context }) => {
    const { scoped, user } = context;
    const existing = first(await scoped.entities.Profile.filter({ user_id: user.id }));
    const oldPhoto = existing?.photo_uri;
    const changes = { ...data, email: user.email || existing?.email || "" };
    if (data.photo_uri && !ownPhoto(user.id, data.photo_uri)) throw new Error("Invalid photo");
    if (existing?.gender_verified) delete changes.gender;
    // The name staff check against the ID is the name that stays.
    if (nameLocked(existing)) delete changes.name;
    // A new number has to be verified again before anyone can call it.
    if (data.phone && data.phone !== existing?.phone) Object.assign(changes, { mobile_verified: false, share_direct_calls: false });

    const saved = existing
      ? await scoped.entities.Profile.update(existing.id, changes)
      : await scoped.entities.Profile.create({
          name: user.full_name || "Commuter",
          ...changes,
          user_id: user.id,
          verification_status: "unverified",
          licence_verified: false,
          rc_verified: false,
          completed_rides: 0,
          cancellations: 0,
          rating: 0,
        });

    // A replaced or removed photo is deleted, not just hidden.
    if (data.photo_uri !== undefined && data.photo_uri !== oldPhoto && ownPhoto(user.id, oldPhoto))
      await context.client.storage.from("ridezy-private").remove([oldPhoto]);

    if (data.name !== undefined || data.office_name !== undefined)
      await scoped.entities.Ride.updateMany(
        { created_by_id: user.id },
        { $set: { driver_name: saved.name, driver_office: saved.office_name || "", driver_verified: saved.verification_status === "verified" } },
      );

    return { profile: saved };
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
    await notify(db,{userId:user.id===driverId?riderId:driverId,event:'chat',title:`New message from ${(profile?.name || 'your co-rider').split(' ')[0]}`,body:'Open your trip chat to read it.',rideId:ride.id,bookingId:booking.id});
    return {ok:true};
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
    if (booking.status !== "accepted" || booking.ride_status !== "completed") return { ok: false, reason: "not_completed" };
    const isRider = booking.created_by_id === context.user.id;
    const isHost = booking.driver_id === context.user.id;
    if (data.role === "rider" && !isRider) return { ok: false, reason: "forbidden" };
    if (data.role === "host" && !isHost) return { ok: false, reason: "forbidden" };
    const patch =
      data.role === "rider"
        ? { rider_rating: data.stars, rider_tags: (data.tags || "").trim() }
        : { driver_rating: data.stars, driver_tags: (data.tags || "").trim() };
    if (Number(booking[data.role === "rider" ? "rider_rating" : "driver_rating"]) > 0) return { ok: false, reason: "rated" };
    await db.entities.Booking.update(booking.id, patch);
    await refreshTrust(db, isRider ? booking.driver_id : booking.created_by_id);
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
    if (!basicVerified(profile)) return {status:'verify'};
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
      const blocked = await blockedIds(db, user.id);
      const hostIds = [...new Set(matches.map((r) => r.created_by_id))].filter((id) => id && id !== user.id && !blocked.has(id));
      for (const hid of hostIds) {
        await notify(db, {
          userId: hid,
          title: "Pillion looking for a ride",
          body: `${profile?.name || "A pillion"} is looking for ${data.from_location} → ${data.to_location} on ${data.date}${data.departure_time ? ` at ${data.departure_time}` : ""}. Tap Offer a Ride to accept.`,
          rideId: req.id,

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
    const blocked = await blockedIds(db, context.user.id);
    items = items
      .filter((r) => !blocked.has(r.created_by_id))
      .filter((r) => new Date(r.created_date || 0) >= new Date(since))
      .filter((r) => (r.date || "") >= todayISO())
      .filter((r) => r.created_by_id !== context.user.id)
      .slice(0, 20)
      .map(({ user_email, ...r }) => r);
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
    const requester = first(await db.entities.Profile.filter({user_id:req.created_by_id}));
    if (!basicVerified(requester)) return {ok:false,reason:'verify'};
    if (!eligibleHost(profile,latest.number_plate)) return {ok:false,reason:'verify'};
    const isBike = latest.vehicle_type === "Bike";
    const seats = isBike ? 1 : Math.min(RATES.Car.maxSeats, Number(latest.seats_total) || 1);
    const { reason, distance: dist } = await verifyCommute(req);
    if (reason) return { ok: false, reason };
    const category = priceCategory(req, dist);
    const rates = (await currentRates(db))[category];
    const pricing = repeatPrice(dist, latest.rate_per_km, seats, latest.vehicle_type, rates);
    if (!pricing) return { ok: false, reason: "no_route" };
    const hostName = profile?.name || user.full_name || "Host";
    // Last check before booking, after the slow route lookup.
    if (await isBlocked(db, user.id, req.created_by_id)) return { ok: false, reason: "closed" };
    // Only the first host to accept gets the passenger.
    if (!await context.claimRequest(req.id)) return { ok: false, reason: "closed" };
    let booked = false;
    try {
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
        // The matched passenger already has one of the seats.
        seats_available: seats - 1,
        available_seats: seats - 1,
        ...pricing,
        pricing_category: category,
        route_landmarks: "",
        route_distance_km: dist,
        distance_km: dist,
        peak_boost: false,
        women_only: false,
        office_only: false,
        allow_flexible: false,
        views: 0,
        status: seats > 1 ? "active" : "full",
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
      booked = true;

      await db.entities.PillionRequest.update(req.id, { matched_ride_id: ride.id });
      await notify(db, {
        userId: req.created_by_id,
        event:'accepted',title:'Ride Confirmed!',body:hostName+' accepted your ride. Meet at '+pickup+'.',

        bookingId: booking.id,
        rideId: ride.id,
      });
      await notify(db,{event:'accepted',userId:user.id,rideId:ride.id,bookingId:booking.id,title:'Ride accepted',body:'Your passenger is confirmed for '+pickup});

      return { ok: true, ride_id: ride.id };
    } catch (error) {
      if (!booked) await db.entities.PillionRequest.update(req.id, { status: "open", matched_host_id: "" });
      throw error;
    }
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

// --- Edit ride + view counter -------------------------------
export const updateRide = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      ride_id: z.string().min(1),
      departure_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      seats_available: z.number().int().min(0).max(RATES.Car.maxSeats).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.db;
    const ride = await db.entities.Ride.get(data.ride_id);
    if (!ride) return { ok: false, reason: "missing" };
    if (ride.created_by_id !== context.user.id) return { ok: false, reason: "forbidden" };
    const patch = {};
    if (data.departure_time && data.departure_time !== ride.departure_time && !canDepart(ride.date, data.departure_time)) return {ok:false,reason:"past"};
    if(ride.weekly_plan && data.departure_time && data.departure_time!==ride.departure_time)return {ok:false,reason:'schedule'};
    if (!ride.weekly_plan && data.departure_time) patch.departure_time = data.departure_time;
    const seatsChanged = typeof data.seats_available === "number" && data.seats_available !== ride.seats_available;
    if (seatsChanged) {
      const reason = await context.changeSegment(ride, "capacity", null, null, data.seats_available);
      if (reason !== "ok") return {ok:false,reason};
    }
    if (Object.keys(patch).length) await db.entities.Ride.update(ride.id, patch);
    if (Object.keys(patch).length || (seatsChanged && !ride.route_stops)) {
      const changed = patch.departure_time && patch.departure_time !== ride.departure_time;
      const rows = await db.entities.Booking.filter({ride_id:ride.id});
      for (const row of rows.filter(b=>['pending','accepted'].includes(b.status))) {
        if(changed) await db.entities.Booking.update(row.id,{departure_time:patch.departure_time});
        await notify(db,{userId:row.created_by_id,bookingId:row.id,rideId:ride.id,event:changed?'time':'app',
          title:changed?'Departure time changed':'Ride updated',body:changed?'New departure: '+patch.departure_time+' IST':'Seat availability changed.'});
      }
    }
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

// --- Shared, cross-device PWA settings (public-read, admin-write) -----------
// No login: people install the app from the home page too.
export const getAppConfig = createServerFn({ method: "GET" }).handler(async () => {
  const { publicAppConfig } = await import("./database.server");
  try { return { apk_download_url: (await publicAppConfig())?.apk_download_url || "" }; }
  catch { return { apk_download_url: "" }; }
});

export const setAppConfig = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      apk_download_url: z.union([z.literal(""), z.string().trim().url().startsWith("https://").max(400)]),
    }),
  )
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") return { ok: false, reason: "forbidden" };
    const db = context.db;
    const page = await db.entities.AppConfig.filter({ key: "global" }, { limit: 1 });
    const rec = first(page);
    const payload = {
      key: "global",
      apk_download_url: data.apk_download_url,
    };
    if (rec) await db.entities.AppConfig.update(rec.id, payload);
    else await db.entities.AppConfig.create(payload);
    if (data.apk_download_url !== (rec?.apk_download_url ?? "")) await context.log(data.apk_download_url ? "Changed the Android app link" : "Removed the Android app link", data.apk_download_url);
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

    const poly = ride.commute_path ?? await osrmPolyline(ride.start_lat, ride.start_lng, ride.end_lat, ride.end_lng);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const reqPage = await db.entities.PillionRequest.filter({ status: "open" }, { sort: "-created_date", limit: 60 });
    const blocked = await blockedIds(db, context.user.id);
    const reqs = (reqPage.items ?? reqPage)
      .filter((r) => !blocked.has(r.created_by_id))
      .filter((r) => new Date(r.created_date || 0) >= new Date(since))
      .filter((r) => (r.date || "") >= todayISO())
      .filter((r) => r.created_by_id !== context.user.id)
      .filter((r) => typeof r.start_lat === "number" && typeof r.end_lat === "number");

    const matches = [];
    for (const r of reqs) {
      const hopIn = poly.length ? nearestOnPoly(poly, r.start_lat, r.start_lng) : null;
      const hopOff = poly.length ? nearestOnPoly(poly, r.end_lat, r.end_lng) : null;
      const walkIn = hopIn ? Math.round(hopIn.distKm * 10) / 10 : 99;
      if (ride.trip_type === "commute" ? !(hopIn && hopOff && hopIn.distKm*1000 <= WALK_LIMIT && hopOff.distKm*1000 <= WALK_LIMIT && hopIn.cumKm < hopOff.cumKm) : walkIn > 2.5) continue;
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
