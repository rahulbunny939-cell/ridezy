import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BadgeCheck, Clock, UserCog } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listSignupsActivity, adminAssignRole } from "@/lib/support-fns";

const STATUS_STYLE = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  deactivated: "bg-slate-100 text-slate-500 ring-slate-200",
};

export default function SignupsFeed() {
  const qc = useQueryClient();
  const listFn = useServerFn(listSignupsActivity);
  const roleFn = useServerFn(adminAssignRole);
  const { data = { items: [] }, isLoading } = useQuery({
    queryKey: ["admin", "signups"],
    queryFn: () => listFn({ data: {} }),
  });
  const assign = useMutation({
    mutationFn: (vars) => roleFn({ data: vars }),
    onSuccess: (res) => {
      if (res.ok) toast.success("Role updated.");
      else toast.error("Could not update the role.");
      qc.invalidateQueries({ queryKey: ["admin", "signups"] });
    },
    onError: () => toast.error("Could not update the role."),
  });
  const items = data.items ?? [];
  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="h-40 animate-pulse rounded-[24px] border border-slate-200/70 bg-white/70" />
      ) : items.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
          <UserCog className="mx-auto h-5 w-5 text-slate-400" />
          <p className="mt-3 text-[13px] text-slate-500">No recent signups.</p>
        </div>
      ) : (
        items.map((u) => (
          <div
            key={u.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-slate-900">
                {u.full_name || "Commuter"}
                {u.verification_status === "verified" && <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />}
              </p>
              <p className="truncate text-[11.5px] text-slate-500">{u.email || "—"}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-400">
                <Clock className="h-3 w-3" />
                {u.last_login_at ? `Last login ${new Date(u.last_login_at).toLocaleString()}` : "Not logged in yet"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${
                  STATUS_STYLE[u.account_status] || STATUS_STYLE.active
                }`}
              >
                {u.account_status === "deactivated" ? "Deactivated" : "Active"}
              </span>
              <Select
                value={u.role}
                onValueChange={(v) => assign.mutate({ user_id: u.id, role: v })}
              >
                <SelectTrigger className="h-8 w-[130px] text-[11.5px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="verifier">Verifier</SelectItem>
                  <SelectItem value="moderator">Moderator</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        ))
      )}
    </div>
  );
}