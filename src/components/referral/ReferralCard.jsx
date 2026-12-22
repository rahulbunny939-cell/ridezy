import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Mail, MessageCircle, Share2, Users } from "lucide-react";
import Facebook from "@/components/referral/FacebookIcon";
import { Input } from "@/components/ui/input";
import { sendReferralInvite } from "@/lib/account-fns";

export default function ReferralCard({ userId, friendsReferred = 0 }) {
  const [email, setEmail] = useState("");
  const link = `${window.location.origin}/?ref=${userId}`;
  const inviteText = `Join me on Ridezy — verified car & bike pooling with 100% contact privacy. ${link}`;
  const fn = useServerFn(sendReferralInvite);
  const m = useMutation({
    mutationFn: () => fn({ data: { email, link } }),
    onSuccess: () => {
      toast.success("Invitation email sent.");
      setEmail("");
    },
    onError: () => toast.error("Enter a valid email to send the invite."),
  });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Referral Link Copied!");
    } catch {
      toast.error("Could not copy the link.");
    }
  };
  const more = async () => {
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
    <section className="rounded-[24px] border border-emerald-200/70 bg-emerald-50/40 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-emerald-700" />
        <h2 className="font-heading text-[15px] font-semibold text-slate-900">Invite & refer colleagues / classmates</h2>
      </div>
      <p className="mt-1 text-[11.5px] text-slate-500">
        Share your referral link. When someone joins Ridezy via it, they'll be counted here.
      </p>
      <div className="mt-3 flex items-center gap-2">
        <Input readOnly value={link} className="h-9 bg-white text-[11.5px]" />
        <button
          type="button"
          onClick={copy}
          className="shrink-0 rounded-full bg-emerald-600 px-3 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          Copy
        </button>
      </div>
      <p className="mt-3 text-[11.5px] font-semibold text-emerald-800">Friends referred: {friendsReferred}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(inviteText)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#25D366] px-3 py-2 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90"
        >
          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
        </a>
        <a
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}&quote=${encodeURIComponent(inviteText)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1877F2] px-3 py-2 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90"
        >
          <Facebook className="h-3.5 w-3.5" /> Facebook
        </a>
        <button
          type="button"
          onClick={more}
          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-[11.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
        >
          <Share2 className="h-3.5 w-3.5" /> More Apps
        </button>
        <div className="flex gap-1.5">
          <Input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="friend@email.com"
            inputMode="email"
            className="h-9 min-w-0 bg-white text-[11.5px]"
          />
          <button
            type="button"
            onClick={() => email && m.mutate()}
            disabled={m.isPending}
            className="shrink-0 rounded-full bg-emerald-600 px-3 py-2 text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
            aria-label="Send invite email"
          >
            <Mail className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}