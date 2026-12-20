import { useState, type PointerEvent } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import {
  Bell,
  CheckCircle2,
  ChevronRight,
  Command,
  FileBarChart,
  Flame,
  Radar,
  Smile,
  Sparkles,
  Ticket,
  Volume2,
  Wind,
} from "lucide-react";
import { RollingNumber } from "@/components/fx/RollingNumber";
import { SpotlightCard } from "@/components/fx/SpotlightCard";

interface LocalBubble {
  id: number;
  label: string;
  color: string;
  x: number;
}

const VIBE_OPTIONS = [
  { id: "chill", label: "Chill", icon: Wind, color: "bg-emerald-500/25 border-emerald-400/50 text-emerald-200" },
  { id: "vibing", label: "Vibing", icon: Smile, color: "bg-cyan-500/25 border-cyan-400/50 text-cyan-200" },
  { id: "packed", label: "Packed", icon: Flame, color: "bg-orange-500/25 border-orange-400/50 text-orange-200" },
] as const;

export function LandingBento() {
  const [waitFast, setWaitFast] = useState(false);
  const [voucherClaimed, setVoucherClaimed] = useState(false);
  const [bubbles, setBubbles] = useState<LocalBubble[]>([]);
  const [bubbleId, setBubbleId] = useState(0);

  // 3D tilt for holographic blue voucher preview
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rotateY = useSpring(useTransform(mx, [0, 1], [-9, 9]), { stiffness: 260, damping: 24 });
  const rotateX = useSpring(useTransform(my, [0, 1], [9, -9]), { stiffness: 260, damping: 24 });
  const sheenX = useTransform(mx, [0, 1], ["0%", "100%"]);

  const handleTiltMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - rect.left) / rect.width);
    my.set((e.clientY - rect.top) / rect.height);
  };

  const handleTiltLeave = () => {
    mx.set(0.5);
    my.set(0.5);
  };

  const spawnVibe = (label: string, color: string) => {
    const id = bubbleId + 1;
    setBubbleId(id);
    const x = 14 + (id * 23) % 62;
    setBubbles((prev) => [...prev.slice(-7), { id, label, color, x }]);
    window.setTimeout(() => {
      setBubbles((prev) => prev.filter((b) => b.id !== id));
    }, 1950);
  };

  return (
    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {/* 1. Live Flow Radar */}
      <SpotlightCard className="lp-radar-card rounded-2xl border border-white/10 bg-[#11111A]/80 p-6 backdrop-blur-xl">
        <div className="relative mb-4 flex h-24 items-center justify-center overflow-hidden rounded-xl border border-white/8 bg-[#0A0A12]">
          <span className="lp-radar-ring absolute h-12 w-12 rounded-full border border-cyan-400/50" />
          <span className="lp-radar-ring-delay absolute h-12 w-12 rounded-full border border-emerald-400/45" />
          <span className="absolute h-20 w-20 rounded-full border border-white/10" />
          <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-cyan-400/50 bg-cyan-500/15">
            <Radar className="h-5 w-5 text-cyan-300" />
          </span>
        </div>
        <h3 className="text-base font-semibold text-white">Live Flow Radar</h3>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Hover to pulse the venue topology — spot rising pressure across gates, stages, and food
          courts before queues spill over.
        </p>
      </SpotlightCard>

      {/* 2. Rolling Wait Times */}
      <SpotlightCard className="rounded-2xl border border-white/10 bg-[#11111A]/80 p-6 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => setWaitFast((v) => !v)}
          onMouseEnter={() => setWaitFast(true)}
          onMouseLeave={() => setWaitFast(false)}
          className="mb-4 flex h-24 w-full flex-col items-center justify-center rounded-xl border border-white/8 bg-[#0A0A12] transition hover:border-emerald-400/40"
        >
          <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
            {waitFast ? "After rebalancing" : "Peak queue wait"}
          </span>
          <span
            className={`mt-1 text-4xl font-bold tracking-tight ${
              waitFast ? "text-emerald-300" : "text-orange-300"
            }`}
          >
            <RollingNumber value={waitFast ? 4 : 18} suffix="m" />
          </span>
        </button>
        <h3 className="text-base font-semibold text-white">Rolling Wait Times</h3>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Hover or tap the meter to watch vertical odometer digits glide between surge load and
          balanced flow.
        </p>
      </SpotlightCard>

      {/* 3. 3D-Tilt Holographic Blue Voucher Preview */}
      <SpotlightCard className="rounded-2xl border border-blue-500/25 bg-[#0F1320]/85 p-6 backdrop-blur-xl">
        <div
          className="relative mb-4 [perspective:700px]"
          onPointerMove={handleTiltMove}
          onPointerLeave={handleTiltLeave}
        >
          <motion.div
            style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
            className="relative overflow-hidden rounded-xl border border-blue-400/40 bg-gradient-to-br from-blue-600/30 via-sky-500/20 to-indigo-700/30 p-3.5"
          >
            <motion.div
              aria-hidden="true"
              style={{ left: sheenX }}
              className="pointer-events-none absolute -inset-y-8 w-16 -translate-x-1/2 rotate-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
            />
            <div className="relative flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-100">
                <Ticket className="h-4 w-4 text-blue-300" />
                Food Court Voucher
              </span>
              <span className="rounded-full bg-blue-500/25 px-2 py-0.5 font-mono text-[10px] text-blue-200">
                PASS
              </span>
            </div>

            <button
              type="button"
              onClick={() => setVoucherClaimed((c) => !c)}
              className={`mt-3 flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                voucherClaimed
                  ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-100"
                  : "border-blue-300/40 bg-blue-600 text-white hover:bg-blue-500"
              }`}
            >
              {voucherClaimed ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Claimed · Tap to replay
                  </span>
                  <span className="font-mono text-[10px]">CP-4821</span>
                </>
              ) : (
                <>
                  <span>Slide / Click to Claim</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </motion.div>
        </div>
        <h3 className="text-base font-semibold text-white">Holographic Blue Vouchers</h3>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Tilt-reactive blue passes nudge attendees toward quieter stalls with a tactile
          Slide-to-Claim interaction.
        </p>
      </SpotlightCard>

      {/* 4. Live Vibe Bubbles */}
      <SpotlightCard className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#11111A]/80 p-6 backdrop-blur-xl">
        {/* Local floating bubbles container */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-16 top-0 overflow-hidden"
        >
          {bubbles.map((b) => (
            <span
              key={b.id}
              style={{ left: `${b.x}%` }}
              className={`lp-local-bubble absolute bottom-2 rounded-full border px-2.5 py-0.5 font-mono text-[10px] backdrop-blur-md ${b.color}`}
            >
              {b.label}
            </span>
          ))}
        </div>

        <div className="mb-4 flex h-24 items-end justify-center gap-2 rounded-xl border border-white/8 bg-[#0A0A12] p-3">
          {VIBE_OPTIONS.map((vibe) => {
            const Icon = vibe.icon;
            return (
              <button
                key={vibe.id}
                type="button"
                onClick={() => spawnVibe(vibe.label, vibe.color)}
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-cyan-400/50 hover:bg-white/10 hover:text-white active:scale-95"
              >
                <Icon className="h-3 w-3" />
                {vibe.label}
              </button>
            );
          })}
        </div>
        <h3 className="text-base font-semibold text-white">Live Vibe Bubbles</h3>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Tap a reaction above to preview ephemeral floor energy bubbles shared over Realtime
          broadcast with zero database writes.
        </p>
      </SpotlightCard>

      {/* 5. Mandatory Broadcasts & PDF Reports */}
      <SpotlightCard className="rounded-2xl border border-white/10 bg-[#11111A]/80 p-6 backdrop-blur-xl">
        <div className="mb-4 flex h-24 flex-col justify-center gap-2 rounded-xl border border-white/8 bg-[#0A0A12] p-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Bell className="h-3.5 w-3.5 shrink-0" />
              Gate B now open for fast entry
            </span>
            <span className="shrink-0 rounded-full border border-sky-300/40 bg-sky-500/20 px-1.5 py-0.5 font-mono text-[9px] uppercase">
              Mandatory
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-1 font-mono text-[10px] text-zinc-400">
            <FileBarChart className="h-3.5 w-3.5 text-emerald-400" />
            Unclipped multi-page PDF audit ready
          </div>
        </div>
        <h3 className="text-base font-semibold text-white">Mandatory Alerts &amp; Audit PDFs</h3>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Pin non-dismissible info announcements straight to attendee screens and export full,
          print-safe post-event reports.
        </p>
      </SpotlightCard>

      {/* 6. Ctrl+K Ops & Web Audio Alerts */}
      <SpotlightCard className="rounded-2xl border border-white/10 bg-[#11111A]/80 p-6 backdrop-blur-xl">
        <div className="mb-4 flex h-24 flex-col justify-center gap-2 rounded-xl border border-white/8 bg-[#0A0A12] p-3">
          <div className="flex items-center justify-between rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-1.5 text-xs text-violet-100">
            <span className="inline-flex items-center gap-1.5">
              <Command className="h-3.5 w-3.5 text-violet-300" />
              Jump to Food Court
            </span>
            <kbd className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
              Ctrl+K
            </kbd>
          </div>
          <div className="flex items-center justify-between px-1 font-mono text-[10px] text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Volume2 className="h-3.5 w-3.5 text-cyan-300" />
              Web Audio sonar cues
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Sparkles className="h-3 w-3" />
              Muted by default
            </span>
          </div>
        </div>
        <h3 className="text-base font-semibold text-white">Ctrl+K Ops &amp; Audio Cues</h3>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Navigate zones, toggle Auto-Flow, open broadcasts, and enable subtle synthesized alerts
          without leaving the keyboard.
        </p>
      </SpotlightCard>
    </div>
  );
}
