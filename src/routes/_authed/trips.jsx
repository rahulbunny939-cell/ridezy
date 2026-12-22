import { createFileRoute } from "@tanstack/react-router";

// The page is rendered by the _authed layout (kept mounted via hidden toggle);
// this route only owns the URL + head metadata.
export const Route = createFileRoute("/_authed/trips")({
  component: () => null,
  head: () => ({
    meta: [
      { title: "My trips — Ridezy" },
      { name: "description", content: "Manage seat requests on rides you offer, and track the rides you have booked." },
    ],
  }),
});