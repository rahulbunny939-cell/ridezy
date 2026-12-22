import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Flag, ShieldCheck, UserCheck, UserX, X } from "lucide-react";
import {
  listPendingVerifications,
  reviewVerification,
  listReportsForAdmin,
  confirmGender,
  listNoShowUsers,
} from "@/lib/server-fns";
import AdminCounters from "@/components/admin/AdminCounters";
import SupportInbox from "@/components/support/SupportInbox";
import SignupsFeed from "@/components/support/SignupsFeed";
import ApkConfig from "@/components/admin/ApkConfig";

// Four-tier role access:
//  - Verifier: ID verification queue only (approve/reject + confirm gender).
//  - Moderator: ID verification queue + support tickets.
//  - Admin (Owner): everything — verifications, reports, tickets, roles, no-show flags.
export default function AdminPage({ role = "user" }) {
  const [tab, setTab] = useState("verifications");
  const queryClient = useQueryClient();
  const pendingFn = useServerFn(listPendingVerifications);
  const reportsFn = useServerFn(listReportsForAdmin);
  const noShowFn = useServerFn(listNoShowUsers);
  const reviewFn = useServerFn(reviewVerification);
  const confirmGenderFn = useServerFn(confirmGender);

  const { data: pending = { items: [] }, isLoading: loadingV } = useQuery({
    queryKey: ["admin", "pending"],
    queryFn: () => pendingFn({ data: {} }),
  });
  const { data: reports = { items: [] }, isLoading: loadingR } = useQuery({
    queryKey: ["admin", "reports"],
    queryFn: () => reportsFn({ data: {} }),
  });
  const { data: noShow = { items: [] } } = useQuery({
    queryKey: ["admin", "noshows"],
    queryFn: () => noShowFn({ data: {} }),
  });

  const review = useMutation({
    mutationFn: (vars) => reviewFn({ data: vars }),
    onSuccess: (res, vars) => {
      if (res.ok) toast.success(vars.action === "approve" ? "Verification approved." : "Verification rejected.");
      else toast.error("Could not update verification.");
      queryClient.invalidateQueries({ queryKey: ["admin", "pending"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "counters"] });
    },
    onError: () => toast.error("Could not update verification."),
  });

  const confirmG = useMutation({
    mutationFn: (vars) => confirmGenderFn({ data: vars }),
    onSuccess: (res) => {
      if (res.ok) toast.success("Gender confirmed from ID.");
      else toast.error("Could not confirm gender.");
      queryClient.invalidateQueries({ queryKey: ["admin", "pending"] });
    },
    onError: () => toast.error("Could not confirm gender."),
  });

  const items = pending.items ?? [];
  const isAdmin = role === "admin";
  const TABS = isAdmin
    ? [
        { id: "verifications", label: "Verifications" },
        { id: "reports", label: "Reports" },
        { id: "tickets", label: "Support Tickets" },
        { id: "signups", label: "Signups & Roles" },
        { id: "noshows", label: "No-Show Flags" },
      ]
    : role === "moderator"
      ? [
          { id: "verifications", label: "ID Verification Queue" },
          { id: "tickets", label: "Support Tickets" },
        ]
      : [{ id: "verifications", label: "ID Verification Queue" }];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="rz-page-head mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700">
          {isAdmin ? "Admin panel" : role === "moderator" ? "Moderator panel" : "Verifier panel"}
        </p>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight text-slate-900 md:text-[30px]">
          {isAdmin ? "Verification, support & reports" : "ID verification queue"}
        </h1>
        <p className="mt-1.5 text-[13px] text-slate-500">
          {isAdmin
            ? "Approve documents, reply to support tickets, manage roles and review reports."
            : "Review and approve/reject Driving Licences, Vehicle RCs and College/Company IDs, and confirm ID-backed gender."}
        </p>
      </div>

      <div className="mb-5">
        <AdminCounters />
      </div>

      {isAdmin && (
        <div className="mb-5 rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h2 className="font-heading text-[14px] font-semibold text-slate-900">PWA & Install</h2>
          <p className="mt-1 text-[11.5px] text-slate-500">
            Set the Android APK download URL shown on the Install banner. Saved to the shared config and live for all visitors.
          </p>
          <ApkConfig />
          <p className="mt-2 text-[10.5px] leading-relaxed text-slate-400">
            For full-screen Android TWA builds, add your Google Play app-signing SHA-256 fingerprint under Dashboard → Mobile app → Google Play — Base44 serves it at /.well-known/assetlinks.json automatically.
          </p>
        </div>
      )}

      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-2 text-[12.5px] font-semibold transition-colors ${
              tab === t.id ? "bg-emerald-600 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "verifications" &&
        (loadingV ? (
          <div className="h-40 animate-pulse rounded-[24px] border border-slate-200/70 bg-white/70" />
        ) : items.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-slate-100">
              <ShieldCheck className="h-5 w-5 text-slate-400" />
            </span>
            <p className="mt-3 text-[13px] text-slate-500">No documents pending review.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((p) => (
              <li key={p.id} className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-heading text-[14.5px] font-semibold text-slate-900">{p.name}</p>
                    <p className="truncate text-[11.5px] text-slate-500">{p.email || "—"}</p>
                    <p className="mt-1 text-[11px] text-slate-500">Office / College: {p.office_name || "—"}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Gender (self): <span className="font-medium text-slate-700">{p.gender || "—"}</span>
                      {p.gender_verified ? (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
                          <UserCheck className="h-3 w-3" /> Verified
                        </span>
                      ) : null}
                    </p>
                    <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-500">
                      <p>DL: {p.driving_licence_number || "—"}</p>
                      <p>RC: {p.vehicle_rc_number || "—"}</p>
                      <p>ID: {p.id_card_type === "college" ? "College" : "Company"} card {p.id_card_uri ? "uploaded" : "—"}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-[10.5px] font-semibold text-amber-700 ring-1 ring-amber-100">
                    Pending review
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => review.mutate({ profile_id: p.id, action: "approve" })}
                    disabled={review.isPending}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => review.mutate({ profile_id: p.id, action: "reject" })}
                    disabled={review.isPending}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-4 py-2 text-[12px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmG.mutate({ profile_id: p.id })}
                    disabled={confirmG.isPending || p.gender_verified}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-[12px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    {p.gender_verified ? "Gender confirmed" : "Confirm gender from ID"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ))}

      {tab === "reports" &&
        (loadingR ? (
          <div className="h-40 animate-pulse rounded-[24px] border border-slate-200/70 bg-white/70" />
        ) : (reports.items ?? []).length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-slate-100">
              <Flag className="h-5 w-5 text-slate-400" />
            </span>
            <p className="mt-3 text-[13px] text-slate-500">No reported users.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {(reports.items ?? []).map((r) => (
              <li key={r.id} className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <p className="font-heading text-[14px] font-semibold text-slate-900">{r.reported_name || "Reported user"}</p>
                <p className="mt-1 text-[11.5px] text-slate-500">Reason: {r.reason || "—"}</p>
                <p className="mt-1 text-[11px] text-slate-400">Blocked: {r.blocked ? "Yes" : "No"}</p>
              </li>
            ))}
          </ul>
        ))}

      {tab === "tickets" && <SupportInbox />}
      {tab === "signups" && <SignupsFeed />}

      {tab === "noshows" &&
        ((noShow.items ?? []).length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-slate-100">
              <UserX className="h-5 w-5 text-slate-400" />
            </span>
            <p className="mt-3 text-[13px] text-slate-500">No accounts flagged for no-shows (3+).</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {(noShow.items ?? []).map((p) => (
              <li key={p.id} className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <p className="font-heading text-[14px] font-semibold text-slate-900">{p.name}</p>
                <p className="truncate text-[11.5px] text-slate-500">{p.email || "—"}</p>
                <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-[10.5px] font-semibold text-rose-700 ring-1 ring-rose-100">
                  <UserX className="h-3.5 w-3.5" />
                  {Number(p.no_show_count) || 0} no-shows reported
                </p>
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}