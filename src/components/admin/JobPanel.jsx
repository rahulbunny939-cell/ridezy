import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Choices, Field, TextBox } from "@/components/ui/big-input";
import { closeReport, decidePayment, warnMissed } from "@/lib/admin-fns";
import { replySupportTicket } from "@/lib/support-fns";
import { idPhotos, reviewVerification } from "@/lib/verification-fns";
import { firstName, jobView } from "@/lib/waiting-view";
import IdPhotos from "./IdPhotos";
import { Answers, Facts, Heading, Note, Quote, useStaffAction } from "./parts";
import SecondStep from "./SecondStep";
import SuspendForm from "./SuspendForm";

const canSuspend = (job) => job.person && job.person.role === "user";

function Safety({ job, onDone }) {
  const [sure, setSure] = useState(false), who = firstName(job.person);
  const close = useStaffAction(closeReport, () => "Report closed.", onDone);
  if (sure) return <SuspendForm person={job.person} hint="Use your own words. Copying the report could show who sent it." onBack={() => setSure(false)} onDone={onDone} />;
  return <>
    {!canSuspend(job) && <Note>{job.person ? `${who} is on staff. Change their role to User in People to suspend them.` : "This person deleted their account."}</Note>}
    <Answers danger busy={close.isPending} yes={[`Suspend ${job.person ? who : ""}`.trim(), () => setSure(true), !canSuspend(job)]} no={["Close, no action", () => close.mutate({ id: job.id })]} />
  </>;
}

function Missed({ job, onDone }) {
  const [sure, setSure] = useState(false), who = firstName(job.person);
  const warn = useStaffAction(warnMissed, () => `${who} was warned.`, onDone);
  if (sure) return <SuspendForm person={job.person} reason={`Missed ${job.count} pickups`} onBack={() => setSure(false)} onDone={onDone} />;
  return <>
    <p className="mt-4">A warning tells {who} that two more missed pickups means a suspension.</p>
    <Answers busy={warn.isPending} yes={["Send a warning", () => warn.mutate({ id: job.id })]} no={[`Suspend ${who}`, () => setSure(true), !canSuspend(job)]} />
  </>;
}

function Money({ job, onDone }) {
  const decide = useStaffAction(decidePayment, ({ paid }) => (paid ? "Marked as paid. Both were told." : "Marked as not paid. Both were told."), onDone);
  const emails = [job.host, job.passenger].map((p) => p?.email).filter(Boolean);
  // Both are hidden from each other.
  const write = `mailto:?bcc=${emails.map(encodeURIComponent).join(",")}&subject=${encodeURIComponent(`Your ₹${job.amount} Ridezy payment`)}&body=${encodeURIComponent("Please reply with a screenshot of the payment, or of your UPI history for that day.")}`;
  return <>
    <p className="mt-4">Not sure? Ask both for a screenshot first. They&apos;re alerted when you decide, and it can&apos;t be changed later.</p>
    <Answers busy={decide.isPending} yes={["It was paid", () => decide.mutate({ id: job.id, paid: true })]} no={["It wasn't paid", () => decide.mutate({ id: job.id, paid: false })]} />
    {emails.length > 0 && <a href={write} className="mt-2 inline-flex min-h-11 items-center font-bold text-jade underline underline-offset-4">Write to both</a>}
  </>;
}

const WHYS = ["Blurry or cut off", "Name doesn't match", "Not the same person", "Out of date", "It's an Aadhaar card"];
function Papers({ job, onDone }) {
  const load = useServerFn(idPhotos), s = job.submission, who = firstName(job.person);
  // Asked for again before the photo links run out.
  const photos = useQuery({ queryKey: ["admin", "photos", job.id, s?.id], queryFn: () => load({ data: { profile_id: job.id } }), staleTime: 4 * 60000, refetchInterval: 4 * 60000 });
  const [setup, setSetup] = useState(false);
  const [broken, setBroken] = useState("");
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState(WHYS[0]);
  const review = useStaffAction(reviewVerification, ({ action }) => (action === "approve" ? `${who} is approved.` : `${who} was asked for new photos.`), onDone);
  const about = { profile_id: job.id, submission_id: s?.id }, links = photos.data?.links ?? [];
  if (setup) return <SecondStep onBack={() => setSetup(false)} onDone={() => setSetup(false)} />;
  if (photos.data?.secondStep) return <>
    <p className="mt-4">ID photos open only after a second login step, so a stolen email account can&apos;t reach them.</p>
    <Answers yes={["Set it up", () => setSetup(true)]} no={["Try again", () => photos.refetch()]} />
  </>;
  return <>
    {s && (photos.isLoading ? <div role="status" aria-label="Loading photos" className="mt-4 h-[clamp(150px,30vw,320px)] animate-pulse rounded-[14px] bg-hover" /> : <IdPhotos tier={s.tier} links={links} onBroken={setBroken} />)}
    <Facts facts={jobView(job).facts} />
    {asking ? <>
      <Choices label="What's wrong with the photos?" options={WHYS.map((w) => [w, w])} value={why} onChange={setWhy} />
      <Note>{who} sees this and can send new ones. These photos are deleted.</Note>
      <Answers busy={review.isPending} yes={["Send", () => review.mutate({ ...about, action: "reject", reason: why })]} no={["Go back", () => setAsking(false)]} />
    </> : <>
      <p className="mt-4">{s ? <>Check that {s.tier === 3 ? "both are in date and match these details" : "it is the same person, the name matches and the ID is in date"}, and that neither is an Aadhaar card.</> : "These photos were sent before the current checks. Ask for new ones."}</p>
      <Answers busy={review.isPending} yes={["Approve", () => review.mutate({ ...about, action: "approve", screened: true }), links.length !== 2 || !links.every(Boolean) || links.includes(broken)]} no={["Ask for new photos", () => setAsking(true)]} />
    </>}
  </>;
}

function Help({ job, onDone }) {
  const [text, setText] = useState(""), empty = !text.trim();
  const reply = useStaffAction(replySupportTicket, () => "Reply sent.", () => { setText(""); onDone(); });
  const send = (close) => reply.mutate({ ticket_id: job.id, reply: text.trim(), close });
  return <>
    <Field label="Your reply" hint="They get it as an alert, and by email if email alerts are on."><TextBox value={text} maxLength={2000} rows={4} placeholder={`Write to ${firstName(job.person)}`} onChange={(e) => setText(e.target.value)} /></Field>
    <Answers busy={reply.isPending} yes={["Send and close", () => send(true), empty]} no={["Send, keep open", () => send(false), empty]} />
  </>;
}

const ACTIONS = { safety: Safety, missed: Missed, pay: Money, id: Papers, help: Help };
// Everything about one waiting item, and what staff can do with it.
export default function JobPanel({ job, onDone }) {
  const view = jobView(job), Actions = ACTIONS[job.kind];
  return <>
    <Heading title={view.heading} sub={view.sub} />
    {view.quote && <Quote>{view.quote}</Quote>}
    {job.kind !== "id" && <Facts facts={view.facts} />}
    <Actions job={job} onDone={onDone} />
  </>;
}
