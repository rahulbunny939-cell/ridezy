import { createFileRoute } from "@tanstack/react-router";

// The page is rendered by the _authed layout (kept mounted via hidden toggle);
// this route only owns the URL + head metadata.
export const Route = createFileRoute("/_authed/offer")({
  component: () => null,
  head: () => ({
    meta: [
      { title: "Offer a ride — Ridezy" },
      { name: "description", content: "Publish a car or bike pool for your commute or intercity trip and share the fuel cost." },
    ],
  }),
});