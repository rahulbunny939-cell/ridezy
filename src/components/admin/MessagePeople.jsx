import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BigInput, Choices, Field, TextBox } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { deliverMessage, messageAudience, sendMessage, testMessage } from "@/lib/admin-fns";
import ListState from "./ListState";
import { Answers, Facts, Heading, Note, Quote, Tick, useStaffAction } from "./parts";

const GROUPS = [["everyone", "Everyone"], ["hosts", "Hosts"], ["passengers", "Passengers"], ["unverified", "Not verified"]];
const EMPTY = { title: "", body: "" };
const people = (n) => `${n.toLocaleString("en-IN")} ${n === 1 ? "person" : "people"}`;

export default function MessagePeople() {
  const cache = useQueryClient(), load = useServerFn(messageAudience), mail = useServerFn(deliverMessage);
  const audience = useQuery({ queryKey: ["admin", "audience"], queryFn: () => load({ data: {} }) });
  const { sizes = {}, emailReady, unsent } = audience.data ?? {};
  const [group, setGroup] = useState("everyone");
  const [text, setText] = useState(EMPTY);
  const [wantsEmail, setEmail] = useState(true);
  // The message's own id. Sending the same id again never reaches people twice.
  const [id, setId] = useState(null);
  const [mailing, setMailing] = useState(false);
  const email = wantsEmail && !!emailReady, size = sizes[group] ?? 0, ready = text.title.trim() && text.body.trim();

  async function deliver(messageId) {
    setMailing(true);
    try {
      let left;
      do {
        ({ left } = await mail({ data: { id: messageId } }));
        if (left) await new Promise((next) => setTimeout(next, 2000));
      } while (left);
      toast.success("Everyone has it.");
    } catch { toast.error("It didn't reach everyone. Open Message everyone to send the rest."); }
    setMailing(false);
    cache.invalidateQueries({ queryKey: ["admin", "audience"] });
  }
  const send = useStaffAction(sendMessage, (_, res) => `Sent to ${people(res.people)}.`, (vars, res) => { setId(null); setText(EMPTY); if (res.more) deliver(vars.id); });
  const test = useStaffAction(testMessage, () => (email ? "Test sent. Check your alerts and email." : "Test sent. Check your alerts."));
  const message = { title: text.title.trim(), body: text.body.trim(), email };

  if (id) return <>
    <Heading title="Check your message" />
    <p className="mt-4 text-[15px] font-bold">How it looks</p>
    <div className="mt-2 flex gap-3.5 rounded-[14px] border border-rule p-4">
      <img src="/favicon.svg" alt="" width={40} height={40} className="h-10 w-10 shrink-0" />
      <div className="min-w-0 [overflow-wrap:anywhere]"><strong className="block">{message.title}</strong><span className="block whitespace-pre-wrap text-hint">{message.body}</span></div>
    </div>
    <Facts facts={[["Goes to", `${GROUPS.find(([g]) => g === group)[1]}, ${people(size)}`], ["Sent by", email ? "Alert in the app, and email" : "Alert in the app"]]} />
    <Quote>You can&apos;t take it back once it&apos;s sent.</Quote>
    <Answers busy={send.isPending} yes={[`Send to ${size.toLocaleString("en-IN")}`, () => send.mutate({ ...message, id, audience: group }), !size]} no={["Go back", () => setId(null)]} />
  </>;
  return <>
    <Heading title="Message everyone" sub="In the app and by email" />
    <ListState query={audience} items={[1]}>
      {mailing ? <Quote>Sending. Keep this page open.</Quote> : unsent && <>
        <Quote>An earlier message hasn&apos;t reached everyone yet.</Quote>
        <Button type="button" variant="quiet" size="xl" className="mt-3 w-full text-base" onClick={() => deliver(unsent)}>Send them now</Button>
      </>}
      <Choices label="Who gets it?" options={GROUPS} value={group} onChange={setGroup} />
      <Field label="Title"><BigInput value={text.title} maxLength={60} onChange={(e) => setText({ ...text, title: e.target.value })} /></Field>
      <Field label="Message" hint={text.body.length > 240 ? `${300 - text.body.length} characters left` : undefined}><TextBox value={text.body} maxLength={300} rows={4} onChange={(e) => setText({ ...text, body: e.target.value })} /></Field>
      <Tick checked={email} disabled={!emailReady} onChange={setEmail}>Email it too, to people who have email alerts on</Tick>
      <Note>{emailReady ? "Use this for news about the service. People haven't agreed to get offers or adverts." : "Email isn't set up yet, so this goes out in the app only."}</Note>
      <Answers busy={test.isPending} yes={["Check message", () => setId(crypto.randomUUID()), !ready || mailing]} no={["Send me a test", () => test.mutate(message), !ready]} />
    </ListState>
  </>;
}
