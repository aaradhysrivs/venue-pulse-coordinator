import { createFileRoute } from "@tanstack/react-router";
import { CommandCenter } from "@/components/command/CommandCenter";

const title = "CrowdPulse // LIVE OPS — Crowd-rebalancing command center";
const description =
  "Watch every gate, food stall and help desk live, catch surges early and dispatch staff and flash vouchers in one click.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <CommandCenter />;
}
