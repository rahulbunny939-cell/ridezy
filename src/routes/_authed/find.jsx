import { createFileRoute } from "@tanstack/react-router";

// The page is rendered by the _authed layout (kept mounted via hidden toggle);
// this route only owns the URL + head metadata.
export const Route = createFileRoute("/_authed/find")({
  component: () => null,
  head: () => ({
    meta: [
      { title: "Find a ride — Ridezy" },
      {
        name: "description",
        content: "Browse verified car and bike pools for your city commute or intercity trip across India.",
      },
    ],
  }),
});