import { createFileRoute } from "@tanstack/react-router";
import TermsPage from "@/components/pages/TermsPage";

const TITLE = "Terms of use | Ridezy";
const DESCRIPTION = "The rules for offering and joining rides on Ridezy: cost sharing, payments, cancelling, safety and complaints.";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:url", content: "https://ridezy.live/terms" },
    ],
    links: [{ rel: "canonical", href: "https://ridezy.live/terms" }],
  }),
  component: TermsPage,
});
