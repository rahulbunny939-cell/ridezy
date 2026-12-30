import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useMemo, useEffect, useRef } from "react";
import { sessionUser, supabase, checked, configured } from "./supabase";
import { currentPath } from "./authReturnTo";
import { disconnectDevice } from "./ride-alerts";


export const authQuery = queryOptions({
  queryKey: ["auth","me"],
  queryFn: async () => ({user: await sessionUser()}),
  staleTime: 60000, retry: false,
});

const AuthContext = createContext(null);

/**
 * Client-side session state. The server renders every page anonymously and the
 * query only runs in the browser after hydration, so the first client render
 * matches the server markup. Gate user-specific UI on `isLoadingAuth`.
 */
export function AuthProvider({ children }) {
  const afterLogout = useRef("/");
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(authQuery);

  useEffect(() => {
    if (!configured) return;
    const currentId = data?.user?.id;
    const { data: subscriptionData } = supabase().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (currentId && session && currentId !== session.user.id)) {
        queryClient.clear();
        window.location.replace(event === "SIGNED_OUT" ? afterLogout.current : "/login");
      }
    });
    return () => subscriptionData.subscription.unsubscribe();
  }, [queryClient, data?.user?.id]);

  const value = useMemo(
    () => ({
      user: data?.user ?? null,
      isAuthenticated: !!data?.user,
      isLoadingAuth: isPending,
      authError: data?.error ?? (error ? { type: "unknown", message: error.message ?? "Failed to load session" } : null),
      refresh: () => queryClient.fetchQuery({ ...authQuery, staleTime: 0 }),
      // The next person on this device must not get this person's alerts.
      logout: async (options) => {
        await disconnectDevice();
        afterLogout.current = options?.staffLogin === true ? "/login?returnTo=%2Fadmin" : "/";
        try { return await checked(supabase().auth.signOut({scope:"local"})); }
        catch (error) { afterLogout.current = "/"; throw error; }
      },
      navigateToLogin: () => window.location.assign("/login?returnTo=" + encodeURIComponent(currentPath())),
    }),
    [data, error, isPending, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
