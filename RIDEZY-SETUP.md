# Ridezy ride alerts and verification

## Before releasing

1. Apply supabase/ridezy_whatsapp_pickup_settlement.sql once to the existing Ridezy Supabase database. It depends on the existing user, booking, profile, notification and JSON merge schema. Check that the ridezy-auto-settle cron job is active. It runs every minute. Only completed, accepted bookings with a completion timestamp and unpaid or reported_paid status qualify after 24 hours. Disputes remain open. Automatic closure does not move money or verify a transfer.
   Apply all the database files in this order: supabase/migrations/20261220120000_ridezy.sql, supabase/migrations/20261222154824_ridezy_segment_change.sql, supabase/ridezy_whatsapp_pickup_settlement.sql, supabase/ridezy_weekly_plans.sql, supabase/migrations/20261227140000_ridezy_launch_fixes.sql, supabase/migrations/20261227180000_ridezy_people.sql, supabase/migrations/20261227200000_ridezy_admin.sql, supabase/migrations/20261228100000_ridezy_devices.sql. Without 20261227180000_ridezy_people.sql nobody can log in. The admin page and creating rides need 20261227200000_ridezy_admin.sql. Messages to everyone and alerts for a closed app need the last one. The app needs 20261227140000_ridezy_launch_fixes.sql to accept, decline or cancel any booking on a ride without stops, delete an account or limit searches.
2. Keep the ridezy-private bucket private. Upload paths must be scoped to the authenticated user's ID. Reviewers must check each document and selfie, reject Aadhaar even if mislabeled, check identity and expiry, and request a re-upload with a reason if unsure. The camera captures a selfie without biometric liveness detection.
3. Configure the server variables listed in .env.example in local and Vercel environments. Never prefix private values with VITE_. Use the WhatsApp Business account's international number with country code for RIDEZY_SUPPORT_WHATSAPP. Set WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET and WHATSAPP_WEBHOOK_VERIFY_TOKEN. Set WHATSAPP_ACCESS_TOKEN for outbound alerts. Configure approved zero-parameter request, acceptance and cancellation templates with matching language and Graph API version. The cancellation template defaults to ridezy_ride_cancelled and can be overridden with WHATSAPP_CANCELLED_TEMPLATE. Set RESEND_API_KEY and RIDEZY_EMAIL_FROM to use a verified sender address.
4. Deploy over HTTPS. Subscribe the Meta app to incoming messages using /api/whatsapp-verify-webhook and the matching verification token. Try a new code from Profile. Only a signed message from the saved Indian number can complete verification. Codes expire after ten minutes. New users cannot book until this works.
5. Use separate test accounts for rider, host and reviewer. Verify both accepted alerts, heading, stale GPS after 30 seconds, boarding, no-show and cancellation. Location may pause when Ridezy is in the background. OSRM receives host and pickup coordinates for ETA calculation.
6. Check payments with separate bookings for receipt, non-payment and time-based closure. Existing completed bookings without completed_at need a verified completion timestamp before they can auto-close.
7. Set up email codes in Supabase. Logging in and signing up both use an emailed code.
   - Authentication > Email Templates: in both "Magic link or OTP" and "Confirm sign up", paste all of supabase/templates/code.html and set the subject to `{{ .Token }} is your Ridezy code`. If a template keeps its link, people get a link and not a code.
   - Authentication > Sign In / Providers > Email: set the email OTP expiration to 600 seconds and the OTP length to 6. The login page and the email both say 10 minutes, and the page has six boxes. Supabase starts at 1 hour.
   - Authentication > SMTP: add your own email sender. Supabase's built-in one only reaches members of your Supabase team and sends 2 emails an hour. Then raise the email rate limit to suit your traffic.
   - Keep "Confirm email" on, and add your site address to the redirect URLs.
8. Make the first admin. Log in to Ridezy once with your own email, then run this in the Supabase SQL editor with that email, and reload the site:

   ```sql
   update public.ridezy_users set role = 'admin' where email = 'you@example.com';
   ```

   - In Admin > Manage > Staff, set up your second login step. ID photos and downloads with phone numbers stay closed without it. Every other member of staff does the same for themselves: verifiers and moderators are offered it when they open an ID check.
   - Make a second admin in Admin > People, so one lost phone doesn't lock everyone out. If someone loses their authenticator, open them in Supabase under Authentication > Users and remove the MFA factor. They can then log in and set it up again.
   - A name is locked once an ID is checked. To correct one, look at the person's ID first, then run this in the SQL editor:

     ```sql
     update public.profiles set fields = '{"name":"New Name"}' where fields->>'email' = 'person@example.com';
     ```

   - Authentication > Sign In / Providers > Multi-Factor: keep TOTP (app authenticator) enabled.
   - Messages to everyone go out by email only when RESEND_API_KEY and RIDEZY_EMAIL_FROM are set. Check your Resend plan's daily limit first: each person counts as one email.
9. Turn on alerts for a closed app. Run this once, then put the two keys in RIDEZY_PUSH_PUBLIC_KEY and RIDEZY_PUSH_PRIVATE_KEY, locally and in Vercel:

   ```powershell
   npx web-push generate-vapid-keys
   ```

   - Keep the private key secret, and use the same pair for good. With a new pair, each device stops getting alerts until its owner opens Ridezy again.
   - Alerts need HTTPS or localhost. Try the live site on an Android phone, and on an iPhone (iOS 16.4 or later) after Share, Add to Home Screen.
   - Turn alerts on in Profile > Alerts, close Ridezy, then send yourself a test from Admin > Manage > Message everyone.

## Try the login without Supabase

Run `npm run dev` and open http://localhost:3000/login. The app uses a local test login while VITE_SUPABASE_URL is empty, or when RIDEZY_TEST_LOGIN=true is in .env.local. Enter a made-up email. The terminal shows the code and a link to the email in a throwaway Ethereal inbox. Only the login works this way: rides, trips and profiles need a real database. To use your Supabase project again, remove RIDEZY_TEST_LOGIN and restart.

## Local checks

Run `node --test tests/*.test.js` and `npm run build`. The notification tests mock external deliveries. They do not verify production provider settings.


## Commute matching

New city offers store the selected route and fixed offsets at intervals of up to 50 m. Earlier rides retain their original stops to preserve booking indexes. Set RIDEZY_FOOT_OSRM_URL to a dedicated pedestrian OSRM base URL for production. The default public FOSSGIS service is for light testing only. It receives search coordinates and nearby on-route points. The local throttle is per server process and does not coordinate multiple Vercel instances.

For each search the matcher checks up to 36 candidate routes from the first 500 records, with up to three pickup and three drop-off candidates per route. Walking distance includes routing snap gaps. A gap over 35 m, disconnected walk or walk over 800 m is rejected. The minimum shared distance is 1.5 km or the full route if shorter. Confirm safe stopping and pedestrian access before accepting.
## SMS phone verification

Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID in .env.local and the hosting environment. Use a six-digit Twilio Verify service with SMS enabled for India. Keep these values server-only. Restart development or redeploy after configuration. Test from Profile with a verified trial destination. Email sign-in remains separate. WhatsApp verification is optional.
