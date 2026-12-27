import { Link, useRouterState } from "@tanstack/react-router";
import { Plus, Search, Shield, User, Users } from "lucide-react";
import { Brand, ThemeToggle } from "./Identity";
import AlertsPrompt from "@/components/notifications/AlertsPrompt";
import NotificationBell from "@/components/notifications/NotificationBell";
import InstallApp from "@/components/pwa/InstallApp";

const TABS = [
  { to: "/find", label: "Find a Ride", icon: Search },
  { to: "/offer", label: "Offer a Ride", icon: Plus },
  { to: "/trips", label: "My Trips", icon: Users },
];

export default function Layout({ children, isAdmin = false }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isActive = (to) => (to === "/find" ? pathname === "/find" : pathname.startsWith(to));

  const adminTab = { to: "/admin", label: "Admin", icon: Shield };
  const desktopTabs = isAdmin ? [...TABS, adminTab] : TABS;
  const mobileTabs = isAdmin ? [...TABS, { to: "/profile", label: "Profile", icon: User }, adminTab] : [...TABS, { to: "/profile", label: "Profile", icon: User }];

  return (
    <div className="rz-app min-h-screen">
      <header className="safe-top sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Brand to="/find"/>

          <nav className="hidden items-center gap-1 md:flex">
            {desktopTabs.map((tab) => {
              const active = isActive(tab.to);
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-all duration-200 ${
                    active
                      ? "bg-white text-emerald-700 ring-1 ring-emerald-200"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                  }`}
                >
                  <tab.icon className={`h-4 w-4 ${active ? "text-emerald-600" : ""}`} strokeWidth={2} />
                  {tab.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle/><NotificationBell />
            <Link
              to="/profile"
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${
                isActive("/profile")
                  ? "border-emerald-300 bg-white text-emerald-700"
                  : "border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
              }`}
            >
              <User className="h-4 w-4" strokeWidth={2} />
              <span className="hidden sm:inline">Profile</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 md:pt-10">
        {children}
        <InstallApp canHide className="mt-8 md:hidden" />
        <AlertsPrompt />
      </main>

      <nav className="rz-dock fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <div className={`mx-auto grid max-w-md ${isAdmin ? "grid-cols-5" : "grid-cols-4"}`}>
          {mobileTabs.map((tab) => {
            const active = isActive(tab.to);
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                  active ? "text-emerald-600" : "text-slate-400"
                }`}
              >
                <tab.icon className={tab.to==="/offer"?"rz-plus":"h-5 w-5"} strokeWidth={active ? 2.4 : 1.9} />
                {tab.to==="/find"?"Find":tab.to==="/offer"?"Offer":tab.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}