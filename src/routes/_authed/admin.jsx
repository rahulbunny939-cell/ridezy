import { createFileRoute } from "@tanstack/react-router";

// Admin-only route; the page is rendered by the _authed layout for admins only.
export const Route = createFileRoute("/_authed/admin")({
  component: () => null,
  head: () => ({
    meta: [
      { title: "Admin panel — Ridezy" },
      { name: "description", content: "Review verification submissions and reported users." },
    ],
  }),
});