import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/auth/LoginPage";

export const Route = createFileRoute("/register")({
  ssr: false,
  head: () => ({ meta: [{ title: "Sign up — Ridezy" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: LoginPage,
});