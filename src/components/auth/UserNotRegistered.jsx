import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { AuthLayout } from "./AuthLayout";

// Signed in to Base44, but not a user of this app (invite-only apps).
export function UserNotRegistered() {
  const { logout } = useAuth();
  return (
    <AuthLayout title="Access not granted" subtitle="Your account is not registered for this app.">
      <p className="my-6 leading-normal text-hint">Ask the app owner for an invitation, or sign in with a different account.</p>
      <Button variant="quiet" size="xl" className="w-full" onClick={logout}>
        Sign out
      </Button>
    </AuthLayout>
  );
}
