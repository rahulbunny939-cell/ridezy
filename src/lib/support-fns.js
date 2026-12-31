import { priceCategory } from './pricing-zone.js';
import {commuteStops} from './commute.server.js';
import { eligibleHost } from './trust';
import { checked } from "./supabase";
import { COMPANY } from "./company";
import { leaveTrips } from "./leave-trips.server";
import { withinLimit } from "./rate-limit.server";
import { notify, notifyMatchingAlerts, notifyStaff } from './ride-events.server';
import { orderedStops } from "./ride-segments.js";
import { repeatPrice } from "./ride-pricing.js";
import { currentRates } from "./prices.server";
import { verifyRoute } from "./road-routes.server.js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const first = (value) => (Array.isArray(value) ? value[0] : value?.items?.[0]);
const todayISO = () => new Date().toISOString().slice(0, 10);

const isAdminOrMod = (user) => user?.role === "admin" || user?.role === "moderator";

// --- Support tickets --------------------------------------------------------
export const createSupportTicket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      category: z.enum(["ride_issue", "payment", "verification", "safety", "feedback"]),
      subject: z.string().min(3).max(120),
      description: z.string().max(2000),
    }),
  )
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const db = context.db;
    const user = context.user;
    if (!await withinLimit(context.client, "help", user.id, 10, 86400)) return { ok: false, reason: "limit" };
    const profile = first(await scoped.entities.Profile.filter({ user_id: user.id }));
    const ticket = await scoped.entities.SupportTicket.create({
      user_id: user.id,
      user_name: profile?.name || user.full_name || "Commuter",
      user_email: profile?.email || user.email || "",
      category: data.category,
      subject: data.subject.trim(),
      description: data.description.trim(),
      status: "open",
    });
    // Notify admins + moderators
    await notifyStaff(db, ["admin", "moderator"], "Someone needs help", `${ticket.user_name}: ${ticket.subject}`);
    return { ok: true, id: ticket.id };
  });

export const replySupportTicket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      ticket_id: z.string().min(1),
      close: z.boolean(),
      reply: z.string().trim().min(1).max(2000),
    }),
  )
  .handler(async ({ data, context }) => {
    if (!isAdminOrMod(context.user)) return { ok: false, reason: "forbidden" };
    const db = context.db;
    const ticket = await db.entities.SupportTicket.get(data.ticket_id);
    if (!ticket) return { ok: false, reason: "missing" };
    await db.entities.SupportTicket.update(ticket.id, { status: data.close ? "resolved" : "in_progress", admin_reply: data.reply, replied_at: new Date().toISOString() });
    await notify(db, { userId: ticket.user_id, event: "support", title: "Reply from Ridezy", body: data.reply });
    await context.log("Replied to {name}", ticket.subject, ticket.user_id);
    return { ok: true };
  });

// --- Admin: people ---------------------------------------------------------
export const findPeople = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ query: z.string().trim().max(100), page: z.number().int().min(0).max(10000) }))
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") return { items: [], total: 0 };
    const size = 30;
    const rows = await checked(context.client.rpc("ridezy_find_people", { p_query: data.query, p_limit: size, p_offset: data.page * size }));
    return { items: rows, total: Number(rows[0]?.total) || 0 };
  });

// Suspending locks the person out first, then takes them out of their trips. It can be run again if it fails partway.
export const setSuspended = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ user_id: z.string().min(1), reason: z.string().trim().min(3).max(300).nullable() }))
  .handler(async ({ data, context }) => {
    const { db, client, user } = context;
    if (user.role !== "admin") return { ok: false, reason: "forbidden" };
    const person = await db.entities.User.get(data.user_id);
    if (!person) return { ok: false, reason: "missing" };
    if (person.role && person.role !== "user") return { ok: false, reason: "staff" };
    await db.entities.User.update(person.id, data.reason
      ? { suspended_at: new Date().toISOString(), suspended_reason: data.reason, suspended_by: user.id }
      : { suspended_at: null, suspended_reason: null, suspended_by: null });
    await context.log(data.reason ? "Suspended {name}" : "Restored {name}", data.reason ?? "", person.id);
    if (data.reason) {
      await checked(client.from("ridezy_weekly_plans").update({ paused: true }).eq("owner_id", person.id));
      await db.entities.PillionRequest.updateMany({ created_by_id: person.id, status: "open" }, { $set: { status: "closed" } });
      for (const b of (await leaveTrips(context, person.id)).filter((b) => b.ride_status !== "completed")) {
        // They can no longer end the ride themselves, so end it here and let the payment settle.
        await db.entities.Booking.update(b.id, { ride_status: "completed", completed_at: new Date().toISOString() });
        await notify(db, { userId: b.driver_id === person.id ? b.created_by_id : b.driver_id, event: "completed", title: "Ride closed by Ridezy",
          body: "If you need help, call 112 or contact support. Payment can be reviewed in My Trips for 24 hours.", bookingId: b.id, rideId: b.ride_id });
      }
      // Last, so a half-finished suspension stays on the Waiting list. Three more missed pickups would put them back on the list.
      await db.entities.Report.updateMany({ reported_user_id: person.id, status: "open" }, { $set: { status: "closed", decision: "suspended" } });
      const [profile] = await db.entities.Profile.filter({ user_id: person.id });
      if (profile) await db.entities.Profile.update(profile.id, { no_show_next: (Number(profile.no_show_count) || 0) + 3 });
    }
    if (person.email) await db.integrations.Core.SendEmail({ to: person.email,
      subject: data.reason ? "Your Ridezy account is suspended" : "Your Ridezy account is open again",
      body: data.reason ? `You can't book or offer rides for now. Reason: ${data.reason}\n\nIf you think this is a mistake, write to ${COMPANY.email}.` : "You can book and offer rides again.",
    }).catch(() => console.warn("Suspension email failed"));
    return { ok: true };
  });

// --- Ride alerts (Notify Me) ------------------------------------------------
export const createRideAlert = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      from_location: z.string().min(2).max(90),
      to_location: z.string().max(90).optional(),
      date: z.string().max(20).optional(),
      vehicle_type: z.enum(["Car", "Bike"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const profile = first(await scoped.entities.Profile.filter({ user_id: context.user.id }));
    await scoped.entities.RideAlert.create({
      user_id: context.user.id,
      user_name: profile?.name || context.user.full_name || "Commuter",
      from_location: data.from_location.trim(),
      to_location: data.to_location?.trim() || "",
      date: data.date || "",
      vehicle_type: data.vehicle_type || "",
      notified: false,
    });
    return { ok: true };
  });

// --- Create return ride (reverse route + waypoints) -------------------------
export const createReturnRide = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ride_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const db = context.db;
    const ride = await db.entities.Ride.get(data.ride_id);
    if (!ride) return { ok: false, reason: "missing" };
    if (ride.created_by_id !== context.user.id && context.user.role !== "admin") return { ok: false, reason: "forbidden" };

    const [profile]=await db.entities.Profile.filter({user_id:context.user.id});
    if(!eligibleHost(profile,ride.number_plate))return {ok:false,reason:'verify'};
    const check = await verifyRoute({
      start_lat: ride.end_lat, start_lng: ride.end_lng,
      end_lat: ride.start_lat, end_lng: ride.start_lng,
    }, ride.trip_type);
    if (check?.reason) return { ok: false, reason: check.reason };

    const category = priceCategory(ride, check.distance);
    const rates = (await currentRates(db))[category];
    const pricing = repeatPrice(check.distance, ride.rate_per_km, ride.seats_total, ride.vehicle_type, rates);
    if (!pricing) return { ok: false, reason: "no_route" };
    const auto=ride.trip_type==='commute';
    const stops = auto ? commuteStops(check,ride.to_location,ride.from_location) : ride.route_stops && orderedStops({ geometry:check.geometry, distance_m:check.metres },
      ride.to_location, ride.from_location, ride.route_stops.slice(1,-1));
    if ((auto || ride.route_stops) && !stops) return {ok:false, reason:"no_route"};
    const reversedLandmarks = (ride.route_landmarks || "")
      .split(", ")
      .map((s) => s.trim())
      .filter(Boolean)
      .reverse()
      .join(", ");

    const created = await scoped.entities.Ride.create({
      trip_type: ride.trip_type,
      route_type: ride.route_type,
      plan_type: "one_time",
      vehicle_type: ride.vehicle_type,
      vehicle_model: ride.vehicle_model,
      vehicle_color: ride.vehicle_color,
      number_plate: ride.number_plate,
      helmet_option: ride.helmet_option,
      from_location: ride.to_location,
      to_location: ride.from_location,
      start_lat: ride.end_lat ?? null,
      start_lng: ride.end_lng ?? null,
      end_lat: ride.start_lat ?? null,
      end_lng: ride.start_lng ?? null,
      date: todayISO() > ride.date ? todayISO() : ride.date,
      departure_time: ride.departure_time,
      seats_total: ride.seats_total,
      seats_available: ride.seats_total,
      available_seats: ride.seats_total,
      ...pricing,
      pricing_category: category,
      ...(stops && { route_stops:stops }),
      ...(auto && {auto_commute:true,commute_path:check.geometry}),
      route_landmarks: auto ? "" : stops ? stops.slice(1,-1).map(p=>p.label).join(", ") : reversedLandmarks,
      route_distance_km: check?.distance ?? ride.route_distance_km,
      distance_km: check?.distance ?? ride.distance_km,
      peak_boost: false,
      women_only: ride.women_only,
      status: "active",
      recurring: false,
      paused: false,
      driver_id: context.user.id,
      driver_name: ride.driver_name,
      host_name: ride.host_name,
      host_email: ride.host_email,
      driver_office: ride.driver_office,
      driver_verified: ride.driver_verified,
      driver_gender: ride.driver_gender,
      driver_rating: ride.driver_rating,
      driver_completed_rides: ride.driver_completed_rides,
      driver_low_cancellation: ride.driver_low_cancellation,
    });
    await notifyMatchingAlerts(db, created);
    return { ok: true, id: created.id };
  });