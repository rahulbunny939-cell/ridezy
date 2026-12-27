import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BigInput, Choices, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { formatRideDate, shortLocation } from "@/lib/format";
import { offerAlerts } from "@/lib/ride-alerts";
import { createPillionRequest, getPillionBroadcastStatus } from "@/lib/server-fns";

const URGENCY = [["daily", "Work or college"], ["urgent", "It's urgent"], ["missed", "Missed my bus or metro"]];
const NEEDS = [["standard", "Just a seat"], ["bag", "Room for a bag"], ["helmet", "A spare helmet"]];
const CAP = 2;

export default function PillionRequestModal({ prefill = {}, onClose }) {
  const qc = useQueryClient();
  const [pickup, setPickup] = useState(prefill.pickup_junction || "");
  const [time, setTime] = useState(prefill.departure_time || "");
  const [urgency, setUrgency] = useState("daily");
  const [needs, setNeeds] = useState("standard");
  const [preferred, setPreferred] = useState("");
  const getStatus = useServerFn(getPillionBroadcastStatus);
  const create = useServerFn(createPillionRequest);
  const { data: status } = useQuery({
    queryKey: ["pillion-broadcast-status"],
    queryFn: () => getStatus({ data: {} }),
  });
  const loaded = typeof status?.used === "number";
  const used = loaded ? status.used : 0;
  const capped = loaded && used >= CAP;
  const remaining = Math.max(0, CAP - used);

  const mutation = useMutation({
    mutationFn: (vars) => create({ data: vars }),
    onSuccess: (res) => {
      if (res.status === "limit") toast.error("You've asked twice today. Try again tomorrow.");
      else if (res.status === "created") {
        toast.success("Sent to verified hosts on this route.");
        qc.invalidateQueries({ queryKey: ["pillion-broadcast-status"] });
        onClose();
        offerAlerts("booked");
      } else toast.error("Could not ask hosts. Try again.");
    },
    onError: () => toast.error("Could not ask hosts. Try again."),
  });
  const submit = (e) => {
    e.preventDefault();
    if (capped) {
      toast.error("You've asked twice today. Try again tomorrow.");
      return;
    }
    if (!prefill.from_location || !prefill.to_location || !prefill.date) {
      toast.error("Choose both places and a date first.");
      return;
    }
    if (!pickup.trim()) {
      toast.error("Add where they should pick you up.");
      return;
    }
    mutation.mutate({
      from_location: prefill.from_location,
      to_location: prefill.to_location,
      date: prefill.date,
      departure_time: time,
      pickup_junction: pickup,
      urgency,
      co_rider_needs: needs,
      preferred_route: preferred,
    });
  };
  return (
    <Popup title="Ask hosts on this route" note={`${shortLocation(prefill.from_location)} to ${shortLocation(prefill.to_location)}, ${formatRideDate(prefill.date)}`} onClose={onClose}
      footer={<>
        <Button type="submit" form="ask-hosts" variant="brand" size="xl" className="w-full" disabled={mutation.isPending || capped || !loaded}>{mutation.isPending ? "Sending…" : "Ask hosts"}</Button>
        <p aria-live="polite" className="mt-2 text-center text-[15px] text-hint">
          {!loaded ? "Checking today's limit…" : capped ? "You've asked twice today. Try again tomorrow." : remaining === 1 ? "You can ask once more today." : `You can ask ${remaining} times a day.`}
        </p>
      </>}>
      <form id="ask-hosts" onSubmit={submit}>
        <Field label="Where they pick you up"><BigInput value={pickup} maxLength={120} onChange={(e) => setPickup(e.target.value)} placeholder="Paradise Junction" /></Field>
        <Field label="When you want to leave"><BigInput type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Choices label="Why you need it" options={URGENCY} value={urgency} onChange={setUrgency} />
        <Choices label="What you need" options={NEEDS} value={needs} onChange={setNeeds} />
        <Field label="Road you prefer (optional)"><BigInput value={preferred} maxLength={200} onChange={(e) => setPreferred(e.target.value)} placeholder="Via NH 65" /></Field>
      </form>
    </Popup>
  );
}
