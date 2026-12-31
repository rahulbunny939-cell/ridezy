import { Link } from "@tanstack/react-router";
import { Facts, LegalPage, LINK, List, Mail, Officer, RunBy } from "@/components/legal/LegalPage";
import { CITY_LIMIT } from "@/lib/city-limit";
import { useRates } from "@/hooks/use-rates";

// Keep this true. When a ride rule changes in the app, change it here and move the date.
const UPDATED = "31 December 2026";
const rupees = (n) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;
const range = ({ min, max }) => `${rupees(min)} to ${rupees(max)} a km for each seat`;

function HostRates() {
  const tables = useRates();
  return <Facts head={["Vehicle", "Rate a host can set"]} rows={Object.entries(tables).flatMap(([name,{Car,Bike}]) => [[name+" car",range(Car)],[name+" bike",range(Bike)]])} />;
}

const SECTIONS = [
  ["about", "About these terms", <>
    <p>Ridezy is a website where people travelling the same way can share a private car or bike and split the cost of the trip. <RunBy /></p>
    <p>These terms are an agreement between you and Ridezy. You accept them when you create an account or use the site. If you don’t agree with them, please don’t use Ridezy.</p>
    <p>“Host” means the person offering seats in their vehicle. “Passenger” means the person who joins them.</p>
  </>],
  ["role", "What Ridezy does", <>
    <p>We help hosts and passengers find each other, agree on a seat and stay in touch. The ride itself is an arrangement between the two of you.</p>
    <p>Ridezy is not a taxi, cab or transport company. We don’t own vehicles, employ drivers or provide the ride. Hosts are private individuals, not our staff or agents.</p>
    <p>We check the documents people send us, but a check is not a guarantee. It can’t tell you how someone drives, how they behave or what condition their vehicle is in. Use your own judgement before you travel with anyone.</p>
  </>],
  ["account", "Your account", <>
    <p>You must be at least 18 to use Ridezy. Keep one account, in your own name, with details that are true and up to date.</p>
    <Facts head={["To do this", "You need"]} rows={[
      ["Join a city ride", "A verified Indian mobile number."],
      ["Join an intercity ride", "A verified number and an approved photo ID."],
      ["Join or offer a women-only ride", "The above, with an ID that confirms you are a woman. Hosts also need everything in the next row."],
      ["Offer any ride", "A verified number, an approved photo ID, a valid driving licence and the registration certificate of the vehicle you will use."],
    ]} />
    <p>Send only your own documents. Don’t send Aadhaar; we don’t accept it. Don’t share your login codes or let anyone else use your account. If you think someone has, tell us at <Mail />.</p>
  </>],
  ["cost", "Cost sharing only", <>
    <p>A host may share the cost of a trip but may not make a profit from it. The total collected from all passengers must not be more than the trip costs, such as fuel, tolls and parking. If full seats would bring in more than that, set a lower rate or offer fewer seats.</p>
    <HostRates />
    <p>The fare is the host’s rate multiplied by the distance the passenger travels. You see it before you ask for a seat. Neither side may ask for more than the fare shown, and prices don’t rise at busy times.</p>
    <p>Passengers can ask for a lower fare if the host allows it. The host has 15 minutes to answer and may say no.</p>
    <p>Ridezy doesn’t charge a fee at present. If that changes, we will tell you before any charge applies to you.</p>
  </>],
  ["hosts", "If you offer rides", <>
    <List>
      <li>Drive the vehicle yourself. It must be the private vehicle whose registration certificate we approved. Taxis, rented vehicles and commercial fleets are not allowed.</li>
      <li>Hold a valid licence, registration, insurance and pollution certificate for every trip.</li>
      <li>Check that your insurance covers you when passengers share the cost, and that sharing rides this way is allowed where you drive. Some states restrict it, especially for bikes.</li>
      <li>Offer only trips you are making anyway, and no more than four a day. Commutes can be up to {CITY_LIMIT} km by road with up to 1 km of walking at each end. Metro prices apply when both ends of the host route are in the same metro zone. Other short routes use Regional prices. Longer routes use Intercity prices.</li>
      <li>Never drive after drinking, after taking drugs or medicine that affects you, or when too tired. Follow traffic rules and don’t use a phone in your hand.</li>
      <li>Carry no more people than the vehicle has seat belts, or one passenger on a bike.</li>
      <li>Pick up and drop off only where it is safe and legal to stop.</li>
      <li>Keep to the agreed route unless your passengers agree to a change or safety requires it.</li>
    </List>
  </>],
  ["passengers", "If you join rides", <>
    <List>
      <li>Be at the pickup point on time. Check the number plate and the host’s photo before you get in.</li>
      <li>Wear a seat belt in a car and a helmet on a bike. If the host isn’t carrying a spare helmet, bring your own.</li>
      <li>Pay the agreed fare when you are dropped off.</li>
      <li>Treat the vehicle with care, and don’t smoke, drink alcohol or carry anything illegal or dangerous.</li>
      <li>Bring other people, pets or large luggage only if the host has agreed in the chat.</li>
    </List>
  </>],
  ["cancel", "Booking and cancelling", <>
    <p>Asking for a seat is a request. It becomes a booking when the host accepts it. Hosts may decline a request.</p>
    <p>Either of you can cancel until the host confirms that the passenger is on board. There is no cancellation charge, but cancelling an accepted booking counts on your record and can affect the “rarely cancels” note others see. Please cancel as early as you can.</p>
    <p>If a passenger isn’t at the pickup point, the host can mark them as absent and the seat is released. We review accounts with three or more missed pickups.</p>
    <p>If a ride is cancelled or late, we aren’t able to arrange or pay for another one.</p>
  </>],
  ["pay", "Paying", <>
    <p>Passengers pay the host directly, by UPI or cash. The money never passes through Ridezy, so we can’t refund it, hold it or recover it for you.</p>
    <p>Check the name in your UPI app before you pay. When you mark a fare as paid, the host is asked to confirm it.</p>
    <p>Either of you can act on a payment within 24 hours of the ride ending. If the host reports that it wasn’t paid, the trip stays open and our support team looks into it. If nobody reports a problem, the trip is marked as settled after 24 hours. That only closes the record on Ridezy; it isn’t proof that money was paid.</p>
  </>],
  ["conduct", "What is not allowed", <>
    <p>Don’t use Ridezy to:</p>
    <List>
      <li>harass, threaten, stalk or discriminate against anyone, or touch anyone without consent;</li>
      <li>pretend to be someone else, or use false or borrowed documents;</li>
      <li>run a taxi or delivery business, or earn a profit from rides;</li>
      <li>carry illegal goods or break any law;</li>
      <li>send anything that is obscene, defamatory, fraudulent, harmful to children, or that invades someone’s privacy or infringes their rights;</li>
      <li>threaten the security of India or public order, or spread information you know to be false;</li>
      <li>post false ratings or reports;</li>
      <li>use another person’s number, UPI ID or location for anything except the trip you share;</li>
      <li>copy the site’s data with automated tools, spread viruses, or try to get around its security.</li>
    </List>
  </>],
  ["safety", "Safety", <>
    <p>In an emergency, call 112. The SOS screen on a confirmed trip can call 112 or your emergency contact, and lets you send someone your location. Ridezy doesn’t monitor trips and isn’t an emergency service.</p>
    <p>If something feels wrong, don’t start the ride, or ask to be let out somewhere safe. You can report or block a co-rider from the trip in My Trips. If a crime has taken place, tell the police as well.</p>
    <p>After an accident, get medical help first, call 112 and tell the vehicle’s insurer. Then let us know.</p>
  </>],
  ["content", "Ratings and messages", <>
    <p>You are responsible for what you write. Rate people honestly, based on the ride you shared. You allow us to store what you post and show it to the people it is meant for, so that Ridezy can work.</p>
    <p>We may remove content that breaks these terms or the law. How we handle personal data is set out in our <Link to="/privacy" className={LINK}>privacy policy</Link>.</p>
  </>],
  ["close", "Suspending or closing accounts", <>
    <p>You can deactivate or delete your account at any time in Profile. If a ride is in progress or its payment isn’t settled, finish that before deleting.</p>
    <p>We may warn you, limit your account or close it if you break these terms, put others at risk, or if the law requires it. Where it is safe and lawful, we will tell you why and you can ask us to look again.</p>
  </>],
  ["liability", "Our responsibility to you", <>
    <p>We run Ridezy with reasonable care, but we can’t promise that it will always be available or free of errors, or that you will find a ride. Maps, arrival times, distances and routes come partly from other services and can be wrong.</p>
    <p>Hosts and passengers are responsible for their own actions and for any harm they cause. As far as the law allows, Ridezy is not responsible for:</p>
    <List>
      <li>what a host or passenger does or fails to do, before, during or after a ride;</li>
      <li>accidents, injury, delay, or lost or damaged belongings during a ride;</li>
      <li>payments between hosts and passengers;</li>
      <li>indirect losses, such as missed work, flights or appointments.</li>
    </List>
    <p>Nothing in these terms removes responsibility that the law doesn’t let us exclude, or takes away rights you have as a consumer.</p>
  </>],
  ["changes", "Changes to these terms", <p>We may update these terms as Ridezy or the law changes. The date at the top shows the latest version. We will tell you in the app or by email before a change that affects your rights or what you pay. If you keep using Ridezy after that, the new terms apply to you.</p>],
  ["law", "Law and disputes", <>
    <p>Indian law applies to these terms. If you have a problem with Ridezy, please write to us first so that we can try to settle it. If we can’t, either of us may go to a court or consumer commission in India that has authority to hear the matter.</p>
    <p>If a court finds that part of these terms can’t be enforced, the rest still applies.</p>
  </>],
  ["contact", "Questions and complaints", <>
    <Officer />
    <p>To complain about a person, a message or anything else on Ridezy, write to this address with the trip date and what happened. We will reply within 24 hours to say we have received it, and settle it within 7 days. Complaints about personal data are covered in the <Link to="/privacy" className={LINK}>privacy policy</Link>.</p>
  </>],
];

export default function TermsPage() {
  return <LegalPage title="Terms of use" updated={UPDATED} sections={SECTIONS} other={["/privacy", "privacy policy"]}
    intro="These are the rules for sharing rides on Ridezy. They cover who can join, what a seat costs, how payment works and what to do if something goes wrong." />;
}
