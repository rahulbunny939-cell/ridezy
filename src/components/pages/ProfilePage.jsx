import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, Fuel, LogOut, MapPin, Route as RouteIcon, ScrollText, UserX } from "lucide-react";
import { getProfile } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { initials } from "@/lib/format";
import ProfileForm from "@/components/profile/ProfileForm";
import TrustScore from "@/components/rides/TrustScore";
import SupportDesk from "@/components/support/SupportDesk";
import ReferralCard from "@/components/referral/ReferralCard";
import DeactivateModal from "@/components/account/DeactivateModal";
import ForgotPasswordLink from "@/components/account/ForgotPasswordLink";
import ImpactCard from "@/components/profile/ImpactCard";
import TermsModal from "@/components/profile/TermsModal";
import RideAlertsCard from "@/components/profile/RideAlertsCard";

export default function ProfilePage() {
  const { logout, user } = useAuth();
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const fetchProfile = useServerFn(getProfile);
  const { data, isLoading } = useQuery({
    queryKey: ["profile"],
    queryFn: () => fetchProfile({ data: {} }),
  });

  const profile = data?.profile;
  const displayName = profile?.name || data?.fallbackName || "Commuter";
  const verified = profile?.verification_status === "verified";
  const pending = profile?.verification_status === "pending_review";

  return (
    <div className="mx-auto max-w-2xl">
      <div className="rz-profile mb-6 flex items-center gap-4 rounded-[24px] bg-emerald-600 p-5 text-white md:p-6">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-emerald-400/15 font-heading text-lg font-semibold text-emerald-300 ring-1 ring-emerald-300/25">
          {initials(displayName) || "R"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-[24px] font-semibold">{displayName}</p>
          <p className="truncate text-[11.5px] text-white/85">{data?.email || "Signed in"}</p>
          <span
            className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ring-1 ${
              verified
                ? "bg-emerald-400/15 text-emerald-200 ring-emerald-300/30"
                : pending
                  ? "bg-amber-400/15 text-amber-200 ring-amber-300/30"
                  : "bg-white/5 text-white/85 ring-white/10"
            }`}
          >
            <BadgeCheck className="h-3.5 w-3.5" />
            {verified ? "Tier 3 host" : pending ? "Pending review" : profile?.person_verified ? "Tier 2 verified" : profile?.mobile_verified ? "Tier 1 verified" : "Verification pending"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => logout()}
          className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[11.5px] font-medium text-white/70 transition-colors hover:border-white/30 hover:text-white sm:inline-flex"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <div className="h-64 animate-pulse rounded-[24px] border border-slate-200/70 bg-white/70" />
          <div className="h-40 animate-pulse rounded-[24px] border border-slate-200/70 bg-white/70" />
        </div>
      ) : (
        <>
          <nav className="rz-jump" aria-label="Profile shortcuts"><a href="#profile-details">Details & verification</a><a href="#profile-support">Support</a><a href="#profile-account">Account</a></nav>
          <TrustAndHistory stats={data?.stats} />
          <ImpactCard stats={data?.stats} />
          <div id="profile-details"><ProfileForm profile={profile} fallbackName={data?.fallbackName} /></div>
          <div className="mt-5">
            <ReferralCard userId={user?.id} friendsReferred={Number(profile?.friends_referred) || 0} />
          </div>
          <div id="profile-support" className="mt-5">
            <SupportDesk />
          </div>
          <RideAlertsCard />
          <section id="profile-account" className="mt-5 rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
            <h2 className="font-heading text-[15px] font-semibold text-slate-900">Account</h2>
            <p className="mt-1 text-[11.5px] text-slate-500">Reset your password or temporarily deactivate your account.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ForgotPasswordLink email={data?.email} />
              <button
                type="button"
                onClick={() => setTermsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
              >
                <ScrollText className="h-3.5 w-3.5" />
                Terms, Privacy & Cost-Sharing Rules
              </button>
              <button
                type="button"
                onClick={() => setDeactivateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50"
              >
                <UserX className="h-3.5 w-3.5" />
                Deactivate / Delete Account
              </button>
            </div>
          </section>
        </>
      )}

      <button
        type="button"
        onClick={() => logout()}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-[13px] font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:text-rose-600 sm:hidden"
      >
        <LogOut className="h-4 w-4" />
        Sign out
      </button>

      <DeactivateModal
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        onDeactivated={() => {
          setDeactivateOpen(false);
          logout();
        }}
      />
      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
    </div>
  );
}

function TrustAndHistory({ stats }) {
  if (!stats) return null;
  const low = stats.completedRides > 0 && stats.cancellations <= 1;
  const items = [
    { icon: RouteIcon, label: "Completed rides", value: stats.completedRides },
    { icon: MapPin, label: "Distance shared", value: `${stats.totalDistanceKm} km` },
    { icon: Fuel, label: "Est. fuel saved", value: `₹${stats.fuelSaved}` },
  ];
  return (
    <section className="mb-5 rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-[15px] font-semibold text-slate-900">Ridezy Trust Score & Ride History</h2>
          <p className="mt-1 text-[11.5px] text-slate-500">Built from your completed rides and cancellations.</p>
        </div>
      </div>
      <div className="mt-3">
        <TrustScore rating={stats.rating} completedRides={stats.completedRides} lowCancellation={low} size="lg" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {items.map((it) => (
          <div key={it.label} className="rounded-2xl bg-slate-50/70 p-3 text-center ring-1 ring-slate-100">
            <it.icon className="mx-auto h-4 w-4 text-emerald-700" />
            <p className="mt-1.5 font-heading text-[16px] font-semibold text-slate-900">{it.value}</p>
            <p className="text-[10.5px] text-slate-500">{it.label}</p>
          </div>
        ))}
      </div>
      {stats.cancellations > 0 && (
        <p className="mt-3 text-[11px] text-slate-400">{stats.cancellations} cancellation{stats.cancellations === 1 ? "" : "s"} on record.</p>
      )}
    </section>
  );
}