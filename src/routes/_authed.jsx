import { useEffect, useRef } from "react";
import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AuthGateError, requireSignedIn } from "@/components/auth/AuthGate";
import Layout from "@/components/Layout";
import FeedPage from "@/components/pages/FeedPage";
import OfferPage from "@/components/pages/OfferPage";
import TripsPage from "@/components/pages/TripsPage";
import ProfilePage from "@/components/pages/ProfilePage";
import AdminPage from "@/components/pages/AdminPage";
import { useAuth } from "@/lib/AuthContext";
import { recordLogin, trackAppInstall, applyReferral } from "@/lib/account-fns";

export const Route = createFileRoute("/_authed")({
  ssr: false,
  head: () => ({ meta: [{ name: "robots", content: "noindex, nofollow" }] }),
  beforeLoad: requireSignedIn,
  errorComponent: AuthGateError,
  component: AuthedLayout,
});

function AuthedLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const role = user?.role;
  const isAdmin = ["admin", "verifier", "moderator"].includes(role);
  const loginFn = useServerFn(recordLogin);
  const installFn = useServerFn(trackAppInstall);
  const referFn = useServerFn(applyReferral);
  const loginRan = useRef(false);
  const installRan = useRef(false);

  // Each tab stays mounted; inactive ones are just hidden with CSS so switching
  // is instant (0ms) with no reload spinner. React Query keeps their data cached.
  useEffect(() => {
    if (pathname.startsWith("/trips")) queryClient.invalidateQueries({ queryKey: ["my-trips"] });
    else if (pathname.startsWith("/profile")) queryClient.invalidateQueries({ queryKey: ["profile"] });
    else if (pathname.startsWith("/admin")) queryClient.invalidateQueries({ queryKey: ["admin"] });
    else if (pathname === "/find") queryClient.invalidateQueries({ queryKey: ["rides"] });
  }, [pathname, queryClient]);

  // Once per login: record login (auto-reactivate a deactivated account + admin
  // signup alert), attribute a referral from ?ref=, and detect a PWA home-screen
  // install so the admin install counter reflects it.
  useEffect(() => {
    if (!user || loginRan.current) return;
    loginRan.current = true;
    (async () => {
      try {
        const res = await loginFn({ data: {} });
        if (res?.reactivated) {
          toast.success("Welcome back! Your account and saved details have been restored.");
        }
      } catch {}
      try {
        const ref = localStorage.getItem("ridezy_ref");
        if (ref) {
          await referFn({ data: { ref_code: ref } });
          localStorage.removeItem("ridezy_ref");
        }
      } catch {}
    })();

    const markInstall = () => {
      if (installRan.current) return;
      installRan.current = true;
      installFn({ data: {} }).catch(() => {});
    };
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
    if (standalone) markInstall();
    window.addEventListener("appinstalled", markInstall);
    return () => window.removeEventListener("appinstalled", markInstall);
  }, [user, loginFn, referFn, installFn]);

  const pages = [
    { path: "/find", active: pathname === "/find", node: <FeedPage /> },
    { path: "/offer", active: pathname.startsWith("/offer"), node: <OfferPage /> },
    { path: "/trips", active: pathname.startsWith("/trips"), node: <TripsPage /> },
    { path: "/profile", active: pathname.startsWith("/profile"), node: <ProfilePage /> },
  ];
  if (isAdmin) pages.push({ path: "/admin", active: pathname.startsWith("/admin"), node: <AdminPage role={role} /> });

  return (
    <Layout isAdmin={isAdmin}>
      {pages.map((p) => (
        <div key={p.path} className={p.active ? "" : "hidden"} aria-hidden={p.active ? undefined : true}>
          {p.node}
        </div>
      ))}
      <Outlet />
    </Layout>
  );
}