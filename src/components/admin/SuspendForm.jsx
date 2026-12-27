import { useState } from "react";
import { Field, TextBox } from "@/components/ui/big-input";
import { setSuspended } from "@/lib/support-fns";
import { firstName } from "@/lib/waiting-view";
import { Answers, Note, useStaffAction } from "./parts";

export default function SuspendForm({ person, reason, hint, onBack, onDone }) {
  const who = firstName(person);
  const [why, setWhy] = useState(reason || "");
  const suspend = useStaffAction(setSuspended, () => `${who} is suspended.`, onDone);
  return <>
    <Field label={`Why are you suspending ${who}?`} hint={hint}><TextBox value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} /></Field>
    <Note>{who} is locked out at once and sees this. Upcoming trips are cancelled and the other people are told.</Note>
    <Answers danger busy={suspend.isPending} yes={["Suspend", () => suspend.mutate({ user_id: person.id, reason: why.trim() }), why.trim().length < 3]} no={["Go back", onBack]} />
  </>;
}
