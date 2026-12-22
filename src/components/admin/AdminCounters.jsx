import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, ShieldCheck, Users, Smartphone } from "lucide-react";
import { getAdminCounters } from "@/lib/support-fns";

export default function AdminCounters() {
  const fn = useServerFn(getAdminCounters);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "counters"],
    queryFn: () => fn({ data: {} }),
  });
  const cards = [
    { icon: Users, label: "Registered users", value: data?.totalUsers ?? "—" },
    { icon: ShieldCheck, label: "Active commuters (7d)", value: data?.activeCommuters7d ?? "—" },
    { icon: Smartphone, label: "App installs (home screen)", value: data?.appInstalls ?? "—" },
    { icon: Download, label: "Pending ID reviews", value: data?.pendingReviews ?? "—" },
  ];
  return (
    <div className="rz-metrics grid grid-cols-2 gap-3 md:grid-cols-4">
      {cards.map((c) => (
        <div
          key={c.label}
          className="rounded-[20px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-600/10 text-emerald-700">
            <c.icon className="h-4 w-4" />
          </span>
          <p className="mt-3 font-heading text-[28px] font-semibold leading-none text-slate-900">
            {isLoading ? "—" : c.value}
          </p>
          <p className="mt-1.5 text-[13px] leading-tight text-slate-500">{c.label}</p>
        </div>
      ))}
    </div>
  );
}