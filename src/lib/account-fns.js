import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const first = (value) => (Array.isArray(value) ? value[0] : value?.items?.[0]);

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

const notify = async (db, { userId, title, body }) => {
  try {
    await db.entities.Notification.create({ user_id: userId, title, body, read: false, booking_id: "", ride_id: "" });
  } catch {}
  try {
    const email = await userEmail(db, userId);
    if (email) await db.integrations.Core.SendEmail({ to: email, from_name: "Ridezy", subject: title, body });
  } catch {}
};

// Soft deactivation: hides the user's rides from search (deactivated accounts are
// excluded in listRides). Profile + documents are preserved; re-login auto-restores.
export const deactivateAccount = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const scoped = context.scoped;
    const profile = first(await scoped.entities.Profile.filter({ user_id: context.user.id }));
    if (profile) await scoped.entities.Profile.update(profile.id, { account_status: "deactivated" });
    return { ok: true };
  });

// Runs once per app load for a signed-in user: records login time, auto-reactivates
// a deactivated account, and alerts admins the first time someone logs in (new signup).
export const recordLogin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const scoped = context.scoped;
    const db = context.db;
    const user = context.user;
    const now = new Date().toISOString();
    let profile = first(await scoped.entities.Profile.filter({ user_id: user.id }));
    const wasDeactivated = profile?.account_status === "deactivated";
    const isFirstLogin = !profile?.last_login_at;

    if (!profile) {
      profile = await scoped.entities.Profile.create({
        user_id: user.id,
        name: user.full_name || "Commuter",
        email: user.email || "",
        account_status: "active",
        last_login_at: now,
        completed_rides: 0,
        cancellations: 0,
        rating: 0,
        verification_status: "unverified",
      });
    } else {
      const patch = { last_login_at: now };
      if (wasDeactivated) patch.account_status = "active";
      await scoped.entities.Profile.update(profile.id, patch);
      if (wasDeactivated) {
        await scoped.entities.Ride.updateMany(
          { created_by_id: user.id, status: "closed" },
          { $set: { status: "active" } },
        );
      }
    }

    if (isFirstLogin) {
      try {
        const staff = await db.entities.User.filter({ role: { $in: ["admin", "moderator"] } });
        for (const s of staff) {
          await notify(db, {
            userId: s.id,
            title: "New Ridezy signup",
            body: `${user.full_name || user.email || "A new commuter"} just joined Ridezy.`,
          });
        }
      } catch {}
    }
    return { reactivated: Boolean(wasDeactivated) };
  });

// PWA home-screen install tracking (appinstalled event + standalone display mode).
export const trackAppInstall = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const scoped = context.scoped;
    const profile = first(await scoped.entities.Profile.filter({ user_id: context.user.id }));
    if (profile && !profile.app_installed) {
      await scoped.entities.Profile.update(profile.id, { app_installed: true });
    }
    return { ok: true };
  });

// Email a referral invitation to a colleague's address.
export const sendReferralInvite = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ email: z.string().email(), name: z.string().max(80).optional(), link: z.string().max(200).optional() }))
  .handler(async ({ data, context }) => {
    const db = context.db;
    const link = data.link || `/?ref=${context.user.id}`;
    const body = `${
      data.name ? data.name : "Your colleague"
    } invited you to Ridezy — verified car & bike pooling with 100% contact privacy. Join free: ${link}`;
    await db.integrations.Core.SendEmail({
      to: data.email,
      from_name: "Ridezy",
      subject: "You're invited to Ridezy",
      body,
    });
    return { ok: true };
  });

// Attribute a referral on first login (ref code = referrer's user id from ?ref=).
export const applyReferral = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ref_code: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const scoped = context.scoped;
    const db = context.db;
    if (data.ref_code === context.user.id) return { ok: false };
    const myProfile = first(await scoped.entities.Profile.filter({ user_id: context.user.id }));
    if (!myProfile || myProfile.referred_by) return { ok: false };
    const refProfile = first(await db.entities.Profile.filter({ user_id: data.ref_code }));
    if (!refProfile) return { ok: false };
    await scoped.entities.Profile.update(myProfile.id, { referred_by: data.ref_code });
    await db.entities.Profile.updateMany({ user_id: data.ref_code }, { $inc: { friends_referred: 1 } });
    return { ok: true };
  });