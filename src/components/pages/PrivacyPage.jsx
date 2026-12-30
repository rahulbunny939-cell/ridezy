import { Link } from "@tanstack/react-router";
import { Facts, LegalPage, LINK, List, Mail, Officer, RunBy } from "@/components/legal/LegalPage";

// Keep this true. When the app starts collecting or sharing something new, change it here and move the date.
const UPDATED = "27 December 2026";

const SECTIONS = [
  ["who", "Who we are", <>
    <p>Ridezy is a website for sharing car and bike rides in India. <RunBy /> In this policy, “we” and “Ridezy” mean the people who run it, and “you” means anyone who visits or holds an account.</p>
    <p>We decide how your personal data is used on Ridezy and are responsible for it. Under the Digital Personal Data Protection Act, 2023, that makes us the data fiduciary.</p>
  </>],
  ["collect", "What we collect", <>
    <p>You give us most of this yourself. You can search for rides on the home page without an account.</p>
    <Facts head={["Data", "What it includes", "Why we need it"]} rows={[
      ["Account", "Email address, name, and when you last logged in. If we suspend an account, the date and reason. If you use Google to log in, Google gives us your name and email.", "To log you in and contact you about your account."],
      ["Profile", "Mobile number, gender, workplace or college, photo, and UPI ID. The photo and UPI ID are optional.", "To confirm who you are, run women-only and same-office rides, and let co-riders recognise and pay you."],
      ["Emergency contact", "One phone number, if you add it.", "To put it one tap away on the SOS screen. We don’t contact this person ourselves, so please tell them you have added them."],
      ["Identity documents", "A photo of one ID and a selfie. Hosts also send their driving licence, its number and expiry date, and the vehicle’s registration certificate.", "To check that people are who they say they are and that hosts may drive the vehicle."],
      ["Rides and bookings", "Route, stops, date, time, vehicle, number plate, fare, booking status, cancellations and missed pickups.", "To match people, run the trip and settle disagreements."],
      ["Location", "Your position when you tap to use it, and a host’s live position on the way to a pickup.", "To fill in a pickup point and show the passenger when the host will arrive."],
      ["Messages and reports", "Trip chat, ratings, support requests, and reports or blocks.", "To let co-riders talk, and to act on complaints."],
      ["Payment status", "Whether a fare was marked as paid, and by UPI or cash.", "To close the trip or record a dispute. The money goes directly between you. We never hold it, and we don’t collect card or bank account details."],
      ["Connection", "Your IP address when you search from the home page, stored in scrambled form for about a day.", "To stop automated searches from overloading the site."],
    ]} />
    <p><strong>Please don’t send Aadhaar.</strong> We don’t accept it as proof of identity. If a document you upload shows an Aadhaar number, our reviewers will reject it.</p>
  </>],
  ["basis", "When we may use it", <>
    <p>We use your data with your consent, which you give by creating an account and by choosing to add each item. We may also use it where the law requires it, for example to answer a court order.</p>
    <p>You can withdraw consent at any time by removing the item from your profile, turning off the permission on your device, or deleting your account. Some features need certain data: without a verified mobile number, for instance, you can’t book a ride.</p>
    <p>We don’t sell personal data, show advertising, or use your data to build advertising profiles.</p>
  </>],
  ["see", "What other people can see", <>
    <Facts head={["Who", "What they see"]} rows={[
      ["Anyone searching the home page", "A ride’s time, vehicle type, free seats, price and walking distance. No names."],
      ["People with an account", "For a ride you offer: your name, gender, workplace or college, rating, completed rides, vehicle, route and time. For a ride you ask all hosts for: your name, route and time."],
      ["The host you ask for a seat", "Your name, workplace or college, rating, ride history and pickup point."],
      ["Your confirmed co-rider", "Your profile photo until the ride ends, and your trip chat. Passengers also see the number plate, the host’s UPI ID, and the host’s live position on the way to the pickup."],
      ["Ridezy reviewers", "Your identity documents, only to check them. Each link they open stops working after five minutes."],
    ]} />
    <p>Your phone number stays hidden in chat. Calls go through a Ridezy number where that service is available, so neither side sees the other’s. A confirmed co-rider can see your number only if you turn on direct calls in your profile, and never on a women-only ride.</p>
    <p>Women-only rides are shown only to women whose ID we have checked. Someone you block can’t book with you, and you can’t book with them.</p>
  </>],
  ["location", "Location", <>
    <p>We ask your device for its location in four cases:</p>
    <List>
      <li><strong>Choosing a place.</strong> When you tap to use your current location, once each time.</li>
      <li><strong>Driving to a pickup.</strong> After a host taps that they are on the way, their position is sent to the waiting passenger. Only the latest position is stored. It is erased when the passenger boards or the booking is cancelled.</li>
      <li><strong>Sending your location in chat.</strong> The passenger decides when. It stays in the chat like any other message.</li>
      <li><strong>Emergency SOS.</strong> Your device adds your position to a message that you then send yourself. We don’t receive it.</li>
    </List>
    <p>You can turn off location access in your browser or phone settings and type addresses instead. We don’t follow your position during the ride itself.</p>
  </>],
  // The companies today: Supabase, Vercel, Resend, Meta (WhatsApp), Exotel, OpenStreetMap, FOSSGIS, Project OSRM,
  // Komoot, Google and Base44 (logo). Alerts go through whichever of Google, Apple, Mozilla or Microsoft made the browser. Keep this list current: people can ask us for the names.
  ["share", "Who we share it with", <>
    <p>Other companies provide parts of the service. Each receives only what its part needs.</p>
    <Facts head={["Service", "What it receives"]} rows={[
      ["Hosting, database and file storage", "Your account, documents, trips and messages, and your IP address."],
      ["Email, SMS, WhatsApp and calls", "Twilio Verify processes your mobile number and SMS code for phone verification. Other providers handle your email or mobile number and alert messages. We ask for calls not to be recorded."],
      ["Alerts on your device", "Your browser’s maker (Google, Apple, Mozilla or Microsoft) delivers them. We encrypt each alert, so they can’t read it."],
      ["Maps and directions", "The places you search for, route points, a host’s position on the way to a pickup, and your IP address. Your name and account are not sent."],
      ["Google login, fonts and logo", "Your IP address and, if you choose Google login, that you are logging in to Ridezy."],
    ]} />
    <p>Write to <Mail /> if you want the names of these companies.</p>
    <p>Some of these companies store or handle data outside India. We follow any limits the Government of India places on sending personal data to particular countries.</p>
    <p>We may also give information to the police, a court or another authority when the law requires it, or when someone’s safety is at immediate risk.</p>
    <p>If you invite a friend by email, we use their address to send that one invitation.</p>
  </>],
  ["keep", "How long we keep it", <>
    <Facts head={["Data", "How long"]} rows={[
      ["Profile, documents, trips and chats", "Until you delete your account."],
      ["ID photos we don’t accept", "Deleted when we ask you for new ones."],
      ["Old profile photo", "Removed from storage when you replace or remove it."],
      ["Host’s live position", "Until the passenger boards or the booking is cancelled."],
      ["Your device’s address for alerts", "Until you turn alerts off, sign out there or delete your account."],
      ["WhatsApp verification code", "Expires after 10 minutes and is then deleted."],
      ["Scrambled IP address from searches", "About a day."],
    ]} />
    <p>Deactivating your account hides your rides but keeps your data, so you can come back. Deleting your account erases it.</p>
  </>],
  ["delete", "Deleting your account", <>
    <p>Open <Link to="/profile" className={LINK}>Profile</Link>, choose “Deactivate or delete”, then “Delete my account”. This cancels your upcoming trips and erases your login, profile, identity documents, rides, support requests and the messages you sent.</p>
    <p>Two things remain, without your name:</p>
    <List>
      <li>past trips, in the history of the people you rode with;</li>
      <li>safety reports made by you or about you, so that we can still act on them.</li>
    </List>
    <p>If a ride is in progress or its payment isn’t settled, finish that first. Copies in our database provider’s backups can last a little longer, until they are overwritten. If the law requires us to keep a record, we keep only that record, for only as long as required.</p>
  </>],
  ["rights", "Your rights", <>
    <p>You can ask us to:</p>
    <List>
      <li>tell you what personal data we hold about you, how we use it and who has received it;</li>
      <li>correct, complete or update it;</li>
      <li>erase it;</li>
      <li>stop using data that you agreed to share;</li>
      <li>record the name of someone who may use these rights for you if you die or can’t act for yourself.</li>
    </List>
    <p>You can change most details in Profile. For anything else, write to <Mail /> from the email address on your account, so that we know the request is yours. Using these rights is free.</p>
  </>],
  ["device", "Cookies and storage on your device", <>
    <p>Ridezy has no advertising or analytics cookies. Your browser stores a few items that make the site work: your login, light or dark mode, recent and saved places, alert settings, the last chat message you read, notices you have closed, and the code from an invite link until you log in.</p>
    <p>Clearing this site’s data in your browser removes them and logs you out.</p>
  </>],
  ["security", "Security", <>
    <p>Data travels between your device and Ridezy over an encrypted connection. Photos and documents sit in private storage and open only through links that expire. The server checks who you are before it returns account data, and only approved staff accounts can open the review and support tools. They need a second login step to see ID photos, and we keep a record of the ID photos they open, the decisions they make and the data they download.</p>
    <p>No system is completely secure. If a breach affects your personal data, we will tell you and the authorities as the law requires. If you think someone else has used your account, write to us straight away.</p>
  </>],
  ["children", "Children", <p>Ridezy accounts are for people aged 18 and over. We don’t knowingly collect data from children. If you believe someone under 18 has an account, tell us and we will remove it.</p>],
  ["changes", "Changes to this policy", <p>When we change this policy, we will update the date at the top of this page. If a change affects how we use data you have already given us, we will tell you in the app or by email before it takes effect.</p>],
  ["contact", "Questions and complaints", <>
    <Officer />
    <p>We aim to settle every complaint as soon as we can, and within one month of receiving it. If you’re not satisfied with our answer, you can complain to the Data Protection Board of India once it is accepting complaints.</p>
    <p>In an emergency, call 112. This email address is not monitored for emergencies.</p>
  </>],
];

export default function PrivacyPage() {
  return <LegalPage title="Privacy policy" updated={UPDATED} sections={SECTIONS} other={["/terms", "terms of use"]}
    intro="This policy explains what personal data Ridezy collects, who can see it, how long we keep it, and how you can change or delete it." />;
}
