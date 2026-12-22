import { createFileRoute } from "@tanstack/react-router";

// The page is rendered by the _authed layout (kept mounted via hidden toggle);
// this route only owns the URL + head metadata.
export const Route = createFileRoute("/_authed/profile")({
  component: () => null,
  head: () => ({
    meta: [
      { title: "Your profile — Ridezy" },
      { name: "description", content: "Manage your contact details, UPI ID and commuter verification." },
    ],
  }),
});