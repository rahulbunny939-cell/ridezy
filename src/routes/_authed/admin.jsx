import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

// Admin-only route; the page is rendered by the _authed layout for admins only.
export const Route = createFileRoute("/_authed/admin")({
  component: StaffAccess,
  head: () => ({
    meta: [
      { title: "Admin panel — Ridezy" },
      { name: "description", content: "Review verification submissions and reported users." },
    ],
  }),
});

function StaffAccess() {
  const { user, logout, isLoadingAuth } = useAuth();
  if (isLoadingAuth || ["admin", "moderator", "verifier"].includes(user?.role)) return null;
  return <section className="mx-auto mt-8 max-w-md rounded-2xl border bg-white p-6">
    <h1 className="font-heading text-2xl font-bold">Staff account required</h1>
    <p className="mt-3 break-words text-hint">You’re signed in as {user?.email}. This account doesn’t have access to document reviews.</p>
    <Button type="button" variant="brand" size="xl" className="mt-5 w-full"
      onClick={() => logout({ staffLogin: true }).catch(() => toast.error("Could not sign out. Please try again."))}>
      Sign out and switch accounts
    </Button>
    <a className="mt-4 block text-center font-bold text-jade" href="/profile">Back to profile</a>
  </section>;
}
