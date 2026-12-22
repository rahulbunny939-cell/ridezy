import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ShieldAlert } from "lucide-react";
import { submitReport } from "@/lib/server-fns";

export default function ReportBlockModal({ reportedUserId, reportedName, onClose }) {
  const [reason, setReason] = useState("");
  const [blocked, setBlocked] = useState(false);
  const queryClient = useQueryClient();
  const submit = useServerFn(submitReport);
  const mutation = useMutation({
    mutationFn: () => submit({ data: { reported_user_id: reportedUserId, reported_name: reportedName, reason, blocked } }),
    onSuccess: () => {
      toast.success(blocked ? "Reported and user blocked." : "Report submitted. Our team will review it.");
      queryClient.invalidateQueries({ queryKey: ["my-trips"] });
      onClose();
    },
    onError: () => toast.error("Could not submit the report. Try again."),
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-emerald-600/60 px-4 py-6 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-50 ring-1 ring-rose-100">
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </span>
          <div>
            <p className="font-heading text-[15px] font-semibold text-slate-900">Report / Block</p>
            <p className="text-[11px] text-slate-500">{reportedName}</p>
          </div>
        </div>
        <p className="mt-3 text-[11.5px] text-slate-500">
          Tell us what went wrong with {reportedName}. Your report is private and reviewed by Ridezy.
        </p>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          placeholder="Describe the issue…"
          className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12.5px] placeholder:text-slate-400 focus-visible:ring-emerald-600/30"
        />
        <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <input
            type="checkbox"
            checked={blocked}
            onChange={(e) => setBlocked(e.target.checked)}
            className="h-4 w-4 accent-rose-600"
          />
          <span className="text-[12px] font-medium text-slate-700">Block this user from booking my rides</span>
        </label>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-slate-200 bg-white py-2.5 text-[12.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
            className="flex-1 rounded-full bg-rose-600 py-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
          >
            {mutation.isPending ? "Submitting…" : "Submit report"}
          </button>
        </div>
      </div>
    </div>
  );
}