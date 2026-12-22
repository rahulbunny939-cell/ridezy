import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Inbox } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listSupportTickets, replySupportTicket } from "@/lib/support-fns";

const STATUS_LABEL = { open: "Open", in_progress: "In Progress", resolved: "Resolved" };
const STATUS_STYLE = {
  open: "bg-amber-50 text-amber-700 ring-amber-100",
  in_progress: "bg-blue-50 text-blue-700 ring-blue-100",
  resolved: "bg-emerald-50 text-emerald-700 ring-emerald-100",
};
const CAT_LABEL = {
  ride_issue: "Ride Issue",
  payment: "Payment",
  verification: "Verification",
  safety: "Safety",
  feedback: "Feedback",
};

export default function SupportInbox() {
  const qc = useQueryClient();
  const listFn = useServerFn(listSupportTickets);
  const replyFn = useServerFn(replySupportTicket);
  const [drafts, setDrafts] = useState({});
  const { data = { items: [] }, isLoading } = useQuery({
    queryKey: ["admin", "tickets"],
    queryFn: () => listFn({ data: {} }),
  });
  const reply = useMutation({
    mutationFn: (vars) => replyFn({ data: vars }),
    onSuccess: (res, vars) => {
      if (res.ok) {
        toast.success("Reply sent.");
        setDrafts((d) => ({ ...d, [vars.ticket_id]: { text: "", status: "in_progress" } }));
        qc.invalidateQueries({ queryKey: ["admin", "tickets"] });
      } else toast.error("Could not reply.");
    },
    onError: () => toast.error("Could not reply."),
  });
  const items = data.items ?? [];
  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="h-40 animate-pulse rounded-[24px] border border-slate-200/70 bg-white/70" />
      ) : items.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
          <Inbox className="mx-auto h-5 w-5 text-slate-400" />
          <p className="mt-3 text-[13px] text-slate-500">No support tickets yet.</p>
        </div>
      ) : (
        items.map((t) => {
          const draft = drafts[t.id] || { text: "", status: t.status || "in_progress" };
          return (
            <div key={t.id} className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-heading text-[14px] font-semibold text-slate-900">{t.subject}</p>
                  <p className="truncate text-[11.5px] text-slate-500">
                    {t.user_name} · {t.user_email || "—"} · {CAT_LABEL[t.category] || t.category}
                  </p>
                  {t.description && <p className="mt-1.5 text-[12px] text-slate-600">{t.description}</p>}
                  {t.admin_reply && (
                    <p className="mt-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] text-slate-600 ring-1 ring-slate-100">
                      <span className="font-semibold text-slate-700">Support:</span> {t.admin_reply}
                    </p>
                  )}
                </div>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[10.5px] font-semibold ring-1 ${
                    STATUS_STYLE[t.status] || STATUS_STYLE.open
                  }`}
                >
                  {STATUS_LABEL[t.status] || t.status}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Textarea
                  value={draft.text}
                  onChange={(e) => setDrafts((d) => ({ ...d, [t.id]: { ...draft, text: e.target.value } }))}
                  placeholder="Type a reply…"
                  rows={2}
                  className="min-h-[60px] flex-1"
                />
                <Select
                  value={draft.status}
                  onValueChange={(v) => setDrafts((d) => ({ ...d, [t.id]: { ...draft, status: v } }))}
                >
                  <SelectTrigger className="h-9 w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
                <button
                  type="button"
                  onClick={() =>
                    reply.mutate({ ticket_id: t.id, status: draft.status, reply: draft.text })
                  }
                  disabled={reply.isPending}
                  className="rounded-full bg-emerald-700 px-4 py-2 text-[12px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  Send
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}