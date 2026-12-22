import { toast } from "sonner";
import { Users } from "lucide-react";

export default function InviteBanner({ userId }) {
  if (!userId) return null;
  const link = `${window.location.origin}/?ref=${userId}`;
  const inviteText = `Join me on Ridezy — verified car & bike pooling with 100% contact privacy. ${link}`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Ridezy", text: inviteText });
      else {
        await navigator.clipboard.writeText(link);
        toast.success("Referral Link Copied!");
      }
    } catch {
      /* cancelled */
    }
  };
  return (
    <button
      type="button"
      onClick={share}
      className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/50 px-4 py-3 text-left transition-colors hover:bg-emerald-50"
    >
      <span className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-600/10 text-emerald-700">
          <Users className="h-4 w-4" />
        </span>
        <span>
          <span className="block text-[12.5px] font-semibold text-slate-900">Invite friends to Ridezy</span>
          <span className="block text-[11px] text-slate-500">Refer colleagues & classmates — 100% contact privacy.</span>
        </span>
      </span>
      <span className="shrink-0 text-[11px] font-semibold text-emerald-700">Share →</span>
    </button>
  );
}