import { useEffect, useRef, useState } from "react";
import { AlertCircle, Flame, Smile, Users } from "lucide-react";
import { supabase } from "@/lib/supabase";

type VibeKind = "chill" | "vibing" | "packed" | "help";

interface VibeBubble {
  id: string;
  kind: VibeKind;
  xOffset: number;
}

interface LiveVibeStreamProps {
  eventId: string;
  mode?: "organizer" | "attendee";
  showDock?: boolean;
}

const VIBE_META: Record<
  VibeKind,
  { label: string; icon: typeof Smile; dark: string; light: string; bubble: string }
> = {
  chill: {
    label: "Chill",
    icon: Smile,
    dark: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    light: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
    bubble: "bg-emerald-500/85 text-white",
  },
  vibing: {
    label: "Vibing",
    icon: Flame,
    dark: "border-violet-500/30 bg-violet-500/10 text-violet-300",
    light: "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
    bubble: "bg-indigo-500/85 text-white",
  },
  packed: {
    label: "Packed",
    icon: Users,
    dark: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    light: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
    bubble: "bg-amber-500/90 text-white",
  },
  help: {
    label: "Need Help",
    icon: AlertCircle,
    dark: "border-red-500/30 bg-red-500/10 text-red-300",
    light: "border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
    bubble: "bg-red-500/90 text-white",
  },
};

const MAX_BUBBLES = 10;

export function LiveVibeStream({
  eventId,
  mode = "attendee",
  showDock = true,
}: LiveVibeStreamProps) {
  const [bubbles, setBubbles] = useState<VibeBubble[]>([]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const isLight = mode === "attendee";

  const spawnBubble = (kind: VibeKind) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const xOffset = Math.round(Math.random() * 68);
    setBubbles((prev) => [...prev.slice(-(MAX_BUBBLES - 1)), { id, kind, xOffset }]);
    window.setTimeout(() => {
      setBubbles((prev) => prev.filter((b) => b.id !== id));
    }, 2600);
  };

  useEffect(() => {
    const channel = supabase
      .channel(`event-vibes:${eventId}`, {
        config: { broadcast: { self: true } },
      })
      .on("broadcast", { event: "vibe" }, (msg) => {
        const kind = (msg["payload"] as { kind?: VibeKind } | null)?.kind;
        if (kind && kind in VIBE_META) {
          spawnBubble(kind);
        }
      })
      .subscribe();

    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [eventId]);

  const sendVibe = (kind: VibeKind) => {
    const channel = channelRef.current;
    if (!channel) {
      spawnBubble(kind);
      return;
    }
    void channel
      .send({
        type: "broadcast",
        event: "vibe",
        payload: { kind },
      })
      .catch(() => {
        spawnBubble(kind);
      });
  };

  return (
    <>
      {/* Floating ephemeral reaction bubbles along screen edge (zero DB writes) */}
      <div
        aria-hidden="true"
        className="cp-vibe-layer fixed bottom-20 right-4 z-40 w-36 h-64 pointer-events-none overflow-hidden print:hidden"
      >
        {bubbles.map((b) => {
          const meta = VIBE_META[b.kind];
          const Icon = meta.icon;
          return (
            <div
              key={b.id}
              className={`cp-vibe-bubble absolute bottom-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur-md ${meta.bubble}`}
              style={{ right: `${b.xOffset}px` }}
            >
              <Icon className="w-3 h-3" />
              {meta.label}
            </div>
          );
        })}
      </div>

      {/* Compact reaction dock for attendees */}
      {showDock && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-full border px-2 py-1.5 shadow-xl backdrop-blur-xl print:hidden ${
            isLight
              ? "border-white/90 bg-white/80 shadow-slate-300/60"
              : "border-white/15 bg-[#12131A]/85 shadow-black/50"
          }`}
          role="group"
          aria-label="Live crowd vibe reactions"
        >
          {(Object.keys(VIBE_META) as VibeKind[]).map((kind) => {
            const meta = VIBE_META[kind];
            const Icon = meta.icon;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => sendVibe(kind)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap active:scale-95 transition ${
                  isLight ? meta.light : meta.dark
                }`}
              >
                <Icon className="w-3 h-3" />
                <span className="hidden sm:inline">{meta.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
