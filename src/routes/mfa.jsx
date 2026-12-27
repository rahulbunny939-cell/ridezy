import { createFileRoute } from "@tanstack/react-router";
import { MfaPage } from "@/components/auth/MfaPage";

export const Route = createFileRoute("/mfa")({
  ssr: false,
  head: () => ({ meta: [{ title: "Two-step verification — Ridezy" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: MfaPage,
});