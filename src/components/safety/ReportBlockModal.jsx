import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { TextBox } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { ToggleRow } from "@/components/ui/toggle-row";
import { COMPANY } from "@/lib/company";
import { submitReport } from "@/lib/server-fns";

export default function ReportBlockModal({ reportedUserId, reportedName, bookingId, onClose }) {
  const [reason, setReason] = useState("");
  const [blocked, setBlocked] = useState(false);
  const queryClient = useQueryClient();
  const submit = useServerFn(submitReport);
  const mutation = useMutation({
    mutationFn: () => submit({ data: { reported_user_id: reportedUserId, reported_name: reportedName, booking_id: bookingId, reason, blocked } }),
    onSuccess: (res) => {
      if (!res.ok) return toast.error(res.reason === "limit" ? `You've sent a lot of reports today. Email ${COMPANY.email}, or call 112 if you're in danger.` : "This person has left Ridezy.");
      if (!res.sent && reason.trim()) toast.success(`${reportedName || "This person"} is blocked. You've sent a lot of reports today, so email ${COMPANY.email} about this one.`);
      else toast.success(blocked ? `Report sent. ${reportedName || "This person"} is blocked.` : "Report sent. Our team will look into it.");
      for (const key of ["my-trips", "blocked-people", "rides", "pillion-requests", "pillions-along"])
        queryClient.invalidateQueries({ queryKey: [key] });
      onClose();
    },
    onError: () => toast.error("Could not send the report. Try again."),
  });

  const first = reportedName?.split(" ")[0] || "them";
  return (
    <Popup title={`Report ${reportedName || "this person"}`} note={`Only the Ridezy team sees this, not ${first}.`} onClose={onClose}>
      <TextBox aria-label="What went wrong" placeholder="What went wrong?" value={reason} onChange={(e) => setReason(e.target.value)} />
      <ToggleRow title={`Block ${first} too`} checked={blocked} onChange={setBlocked} className="mt-4 border-b">
        Neither of you can book with the other. A ride you already booked stays until you cancel it. You can unblock them in Profile.
      </ToggleRow>
      <Button type="button" variant="danger" size="xl" className="mt-5 w-full" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
        {mutation.isPending ? "Sending…" : blocked ? "Report and block" : "Send report"}
      </Button>
    </Popup>
  );
}
