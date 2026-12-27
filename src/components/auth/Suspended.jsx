import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { COMPANY } from "@/lib/company";
import { AuthLayout } from "./AuthLayout";

// All a suspended person sees after logging in.
export function Suspended({ reason }) {
  const { logout } = useAuth();
  return (
    <AuthLayout title="Your account is suspended" subtitle="You can't book or offer rides for now.">
      {reason && <p className="mt-6 [overflow-wrap:anywhere]"><strong className="block">Reason</strong>{reason}</p>}
      <p className="my-6 leading-normal text-hint">Think this is a mistake, or want your account deleted? Write to <a className="font-semibold text-jade underline underline-offset-4" href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.</p>
      <Button variant="quiet" size="xl" className="w-full" onClick={() => logout()}>Sign out</Button>
    </AuthLayout>
  );
}
