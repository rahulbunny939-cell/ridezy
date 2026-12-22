import { orderedStops } from "./ride-segments.js";
import { RATES, validRate, pricingFields } from "./ride-pricing.js";
import { verifyRoute } from "./road-routes.server.js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const first = (value) => (Array.isArray(value) ? value[0] : value?.items?.[0]);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

const notify = async (db, { userId, title, body, bookingId, rideId }) => {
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
  try {
    const email = await userEmail(db, userId);
    if (email) await db.integrations.Core.SendEmail({ to: email, from_name: "Ridezy", subject: title, body });
  } catch {}
};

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
    try {
      const staff = await db.entities.User.filter({ role: { $in: ["admin", "moderator"] } });
      for (const s of staff) {
        await notify(db, {
          userId: s.id,
          title: "New support ticket",
          body: `${ticket.user_name} raised a ${data.category} ticket: ${data.subject}.`,
        });
      }
    } catch {}
    return { ok: true, id: ticket.id };
  });

export const listSupportTickets = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    if (!isAdminOrMod(context.user)) return { items: [] };
    const db = context.db;
    const page = await db.entities.SupportTicket.filter({}, { sort: "-created_date", limit: 50 });
    return { items: page.items ?? page };
  });

export const replySupportTicket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      ticket_id: z.string().min(1),
      status: z.enum(["open", "in_progress", "resolved"]),
      reply: z.string().max(2000),
    }),
  )
  .handler(async ({ data, context }) => {
    if (!isAdminOrMod(context.user)) return { ok: false, reason: "forbidden" };
    const db = context.db;
    const ticket = await db.entities.SupportTicket.get(data.ticket_id);
    if (!ticket) return { ok: false, reason: "missing" };
    const patch = { status: data.status };
    if (data.reply.trim()) patch.admin_reply = data.reply.trim();
    if (data.status === "resolved" && data.reply.trim()) patch.resolution_note = data.reply.trim();
    await db.entities.SupportTicket.update(ticket.id, patch);
    if (data.status === "resolved" || (data.reply.trim() && ticket.user_id)) {
      await notify(db, {
        userId: ticket.user_id,
        title: data.status === "resolved" ? "Support ticket resolved" : "Reply from Ridezy Support",
        body:
          data.status === "resolved"
            ? `Your ticket "${ticket.subject}" is resolved. ${data.reply}`.trim()
            : `Ridezy Support replied to "${ticket.subject}": ${data.reply}`,
      });
    }
    return { ok: true };
  });

// --- Admin: signups, roles, counters ---------------------------------------
export const listSignupsActivity = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    if (context.user.role !== "admin") return { items: [] };
    const db = context.db;
    const usersArr = await db.entities.User.filter({});
    const users = (Array.isArray(usersArr) ? usersArr : usersArr?.items ?? []).sort(
      (a, b) => new Date(b.created_date || 0) - new Date(a.created_date || 0),
    ).slice(0, 30);
    const ids = users.map((u) => u.id);
    const profPage = ids.length ? await db.entities.Profile.filter({ user_id: { $in: ids } }) : [];
    const profs = profPage.items ?? profPage;
    const map = Object.fromEntries(profs.map((p) => [p.user_id, p]));
    return {
      items: users.map((u) => ({
        id: u.id,
        email: u.email || "",
        full_name: u.full_name || "",
        role: u.role || "user",
        created_date: u.created_date || "",
        last_login_at: map[u.id]?.last_login_at || "",
        account_status: map[u.id]?.account_status || "active",
        verification_status: map[u.id]?.verification_status || "unverified",
      })),
    };
  });

export const adminAssignRole = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ user_id: z.string().min(1), role: z.enum(["admin", "verifier", "moderator", "user"]) }))
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") return { ok: false, reason: "forbidden" };
    const db = context.db;
    await db.entities.User.update(data.user_id, { role: data.role });
    return { ok: true };
  });

export const getAdminCounters = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    if (!["admin", "verifier", "moderator"].includes(context.user.role)) return { allowed: false };
    const db = context.db;
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const [usersArr, active7, installs, pending] = await Promise.all([
      db.entities.User.filter({}),
      db.entities.Profile.count({ last_login_at: { $gte: since } }),
      db.entities.Profile.count({ app_installed: true }),
      db.entities.Profile.count({ verification_status: "pending_review" }),
    ]);
    const users = Array.isArray(usersArr) ? usersArr : usersArr?.items ?? [];
    return {
      allowed: true,
      totalUsers: users.length,
      activeCommuters7d: active7,
      appInstalls: installs,
      pendingReviews: pending,
    };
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

// Called by createRide to notify commuters whose alert matches a freshly posted ride.
export const notifyMatchingAlerts = async (db, ride) => {
  try {
    const page = await db.entities.RideAlert.filter({}, { limit: 200 });
    const alerts = page.items ?? page;
    const from = (ride.from_location || "").toLowerCase();
    const to = (ride.to_location || "").toLowerCase();
    const landmarks = (ride.route_landmarks || "").toLowerCase();
    const matches = (needle, hay) => hay && needle && hay.includes(needle);
    for (const a of alerts) {
      const af = a.from_location.toLowerCase();
      const at = a.to_location.toLowerCase();
      const fromOk = !af || matches(af, from) || matches(af, landmarks);
      const toOk = !at || matches(at, to) || matches(at, landmarks);
      const dateOk = !a.date || a.date === ride.date;
      const vehicleOk = !a.vehicle_type || a.vehicle_type === ride.vehicle_type;
      if (fromOk && toOk && dateOk && vehicleOk) {
        await notify(db, {
          userId: a.user_id,
          title: "A ride matches your alert",
          body: `A new ${ride.vehicle_type} ride ${ride.from_location} → ${ride.to_location} on ${ride.date} matches your Ridezy alert.`,
          rideId: ride.id,
        });
      }
    }
  } catch {}
};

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

    const check = await verifyRoute({
      start_lat: ride.end_lat, start_lng: ride.end_lng,
      end_lat: ride.start_lat, end_lng: ride.start_lng,
    }, ride.trip_type);
    if (check?.reason) return { ok: false, reason: check.reason };

    const pricing = pricingFields(check.distance, validRate(ride.rate_per_km, ride.vehicle_type) ? ride.rate_per_km : RATES[ride.vehicle_type]?.initial, ride.seats_total, ride.vehicle_type);
    if (!pricing) return { ok: false, reason: "no_route" };
    const stops = ride.route_stops && orderedStops({ geometry:check.geometry, distance_m:check.metres },
      ride.to_location, ride.from_location, ride.route_stops.slice(1,-1));
    if (ride.route_stops && !stops) return {ok:false, reason:"no_route"};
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
      ...(stops && { route_stops:stops }),
      route_landmarks: stops ? stops.slice(1,-1).map(p=>p.label).join(", ") : reversedLandmarks,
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