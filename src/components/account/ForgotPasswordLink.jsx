import { useState } from "react";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";
import { requestReset } from "@/lib/supabase";

export default function ForgotPasswordLink({ email }) {
  const [sent, setSent] = useState(false);
  const send = async () => {
    if (!email) {
      toast.error("Use the 'Forgot password?' link on the login screen, or add your email to your profile first.");
      return;
    }
    try {
      await requestReset(email);
      setSent(true);
      toast.success("Password reset link sent to your email.");
    } catch {
      toast.error("Could not send the reset link. Try again later.");
    }
  };
  return (
    <button
      type="button"
      onClick={send}
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-emerald-200 hover:text-emerald-700"
    >
      <KeyRound className="h-3.5 w-3.5" />
      {sent ? "Reset link sent" : "Forgot / Reset Password"}
    </button>
  );
}