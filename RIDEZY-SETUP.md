# Ridezy ride alerts and verification

## Before releasing

1. Apply supabase/ridezy_whatsapp_pickup_settlement.sql once to the existing Ridezy Supabase database. It depends on the existing user, booking, profile, notification and JSON merge schema. Check that the ridezy-auto-settle cron job is active. It runs every minute. Only completed, accepted bookings with a completion timestamp and unpaid or reported_paid status qualify after 24 hours. Disputes remain open. Automatic closure does not move money or verify a transfer.
2. Keep the ridezy-private bucket private. Upload paths must be scoped to the authenticated user's ID. Reviewers must check each document and selfie, reject Aadhaar even if mislabeled, check identity and expiry, and request a re-upload with a reason if unsure. The camera captures a selfie without biometric liveness detection.
3. Configure the server variables listed in .env.example in local and Vercel environments. Never prefix private values with VITE_. Use the WhatsApp Business account's international number with country code for RIDEZY_SUPPORT_WHATSAPP. Set WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET and WHATSAPP_WEBHOOK_VERIFY_TOKEN. Set WHATSAPP_ACCESS_TOKEN for outbound alerts. Configure approved zero-parameter request, acceptance and cancellation templates with matching language and Graph API version. The cancellation template defaults to ridezy_ride_cancelled and can be overridden with WHATSAPP_CANCELLED_TEMPLATE. Set RESEND_API_KEY and RIDEZY_EMAIL_FROM to use a verified sender address.
4. Deploy over HTTPS. Subscribe the Meta app to incoming messages using /api/whatsapp-verify-webhook and the matching verification token. Try a new code from Profile. Only a signed message from the saved Indian number can complete verification. Codes expire after ten minutes. New users cannot book until this works.
5. Use separate test accounts for rider, host and reviewer. Verify both accepted alerts, heading, stale GPS after 30 seconds, boarding, no-show and cancellation. Grant browser alerts and keep the web app open. Polling and location may pause when backgrounded. Closed-app delivery requires a separate Web Push service. OSRM receives host and pickup coordinates for ETA calculation.
6. Check payments with separate bookings for receipt, non-payment and time-based closure. Existing completed bookings without completed_at need a verified completion timestamp before they can auto-close.

## Local checks

Run `node --test tests/*.test.js` and `npm run build`. The notification tests mock external deliveries. They do not verify production provider settings.


## Commute matching

New city offers store the selected route and fixed offsets at intervals of up to 50 m. Earlier rides retain their original stops to preserve booking indexes. Set RIDEZY_FOOT_OSRM_URL to a dedicated pedestrian OSRM base URL for production. The default public FOSSGIS service is for light testing only. It receives search coordinates and nearby on-route points. The local throttle is per server process and does not coordinate multiple Vercel instances.

For each search the matcher checks up to 36 candidate routes from the first 500 records, with up to three pickup and three drop-off candidates per route. Walking distance includes routing snap gaps. A gap over 35 m, disconnected walk or walk over 800 m is rejected. The minimum shared distance is 1.5 km or the full route if shorter. Confirm safe stopping and pedestrian access before accepting.
