import { createFileRoute } from "@tanstack/react-router";
import PrivacyPage from "@/components/pages/PrivacyPage";

const TITLE = "Privacy policy | Ridezy";
const DESCRIPTION = "What Ridezy collects, who can see it, how long it is kept and how to delete it.";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:url", content: "https://ridezy.live/privacy" },
    ],
    links: [{ rel: "canonical", href: "https://ridezy.live/privacy" }],
  }),
  component: PrivacyPage,
});
