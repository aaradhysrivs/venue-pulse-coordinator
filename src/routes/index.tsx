import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";

const title = "CrowdPulse // LIVE OPS — Event command center";
const description =
  "Sign in to manage live events, dispatch staff, and review post-event reports.";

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
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        void navigate({
          to: data.session ? "/events" : "/login",
          replace: true,
        });
      })
      .catch(() => {
        if (!active) return;
        void navigate({ to: "/login", replace: true });
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-white flex items-center justify-center p-6">
      <p className="text-sm font-mono text-zinc-400">Loading CrowdPulse...</p>
    </div>
  );
}
