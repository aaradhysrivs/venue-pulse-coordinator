import { useCallback, useRef, useState, type PointerEvent } from "react";
import { Compass, GripVertical, Radio, Sparkles, Ticket } from "lucide-react";

const ORGANIZER_BARS = [
  { label: "Main Entry Gate", pct: 84, color: "bg-gradient-to-r from-orange-500 to-rose-500" },
  { label: "Food Court Central", pct: 68, color: "bg-gradient-to-r from-amber-400 to-orange-500" },
  { label: "Sponsor Expo Hall", pct: 29, color: "bg-gradient-to-r from-emerald-400 to-teal-400" },
] as const;

export function TwoWorldsSlider() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [split, setSplit] = useState(50);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = Math.round(((clientX - rect.left) / rect.width) * 100);
    setSplit(Math.min(88, Math.max(12, next)));
  }, []);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        style={{ touchAction: "pan-y" }}
        className="relative h-[340px] sm:h-[360px] w-full overflow-hidden rounded-2xl border border-white/12 shadow-2xl shadow-black/50 select-none"
      >
        {/* Right base layer: Attendee Sunlit Festival Glass */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#F2F8FC] via-[#E6F4FA] to-[#EDFDF7] p-6 sm:p-8 text-[#0F172A]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-teal-300/35 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/3 h-40 w-40 rounded-full bg-sky-300/30 blur-3xl"
          />

          <div className="relative flex h-full flex-col justify-between">
            <div className="flex items-center justify-end gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-white/80 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-700 backdrop-blur-md">
                <Compass className="h-3 w-3" />
                Attendee · Sunlit Festival Glass
              </span>
            </div>

            <div className="ml-auto w-full max-w-[330px] space-y-3">
              <div className="rounded-2xl border border-white/90 bg-white/80 p-4 shadow-lg shadow-teal-900/5 backdrop-blur-xl">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-700">
                  <Sparkles className="h-3 w-3" />
                  Smart Move Right Now
                </div>
                <p className="mt-1 text-base font-bold text-slate-900">Sponsor Expo Hall</p>
                <p className="text-xs text-slate-600">Walk right in · ~2m est. wait</p>
              </div>

              <div className="rounded-2xl border border-blue-200 bg-blue-50/90 p-4 shadow-md shadow-blue-900/5 backdrop-blur-xl">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                    <Ticket className="h-4 w-4 text-blue-600" />
                    Blue Voucher Offer
                  </span>
                  <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                    Slide to Claim
                  </span>
                </div>
                <p className="mt-1 text-xs text-blue-700/90">
                  Head toward Expo Hall stalls to ease Food Court queues.
                </p>
              </div>
            </div>

            <div className="text-right font-mono text-[10px] uppercase tracking-widest text-slate-500">
              Airy · Mobile-first · Guided
            </div>
          </div>
        </div>

        {/* Left clipped layer: Organizer Tactical Glass */}
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#090910] via-[#10101D] to-[#17122B] p-6 sm:p-8 text-white"
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 -top-16 h-52 w-52 rounded-full bg-violet-600/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/4 h-44 w-44 rounded-full bg-indigo-500/20 blur-3xl"
          />

          <div className="relative flex h-full flex-col justify-between">
            <div className="flex items-center justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-200 backdrop-blur-md">
                <Radio className="h-3 w-3 text-emerald-400" />
                Organizer · Tactical Glass
              </span>
            </div>

            <div className="w-full max-w-[330px] space-y-3 rounded-2xl border border-white/12 bg-black/35 p-4 backdrop-blur-xl">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-zinc-300">LIVE ZONE STRESS</span>
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                  Auto-Flow: On
                </span>
              </div>

              <div className="space-y-2.5">
                {ORGANIZER_BARS.map((bar) => (
                  <div key={bar.label}>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="text-zinc-200">{bar.label}</span>
                      <span className="font-mono text-zinc-400">{bar.pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${bar.color}`}
                        style={{ width: `${bar.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
              High-contrast · Mood-reactive · Ops-first
            </div>
          </div>
        </div>

        {/* Glowing vertical drag divider */}
        <div
          className="absolute inset-y-0 z-20 flex -translate-x-1/2 cursor-ew-resize items-center justify-center"
          style={{ left: `${split}%`, touchAction: "none" }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <div className="h-full w-[2px] bg-gradient-to-b from-violet-400 via-cyan-300 to-emerald-400 shadow-[0_0_16px_rgba(56,189,248,0.9)]" />
          <div className="absolute flex h-10 w-10 items-center justify-center rounded-full border border-white/60 bg-[#0D0D14]/90 text-white shadow-[0_0_24px_rgba(139,92,246,0.65)] backdrop-blur-md">
            <GripVertical className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Accessible keyboard range control */}
      <div className="flex items-center justify-between gap-4 px-1 text-xs text-zinc-400">
        <span>Organizer Console</span>
        <input
          type="range"
          min={12}
          max={88}
          value={split}
          onChange={(e) => setSplit(Number(e.target.value))}
          aria-label="Compare Organizer Console and Attendee Companion views"
          className="w-40 sm:w-56 accent-cyan-400 cursor-pointer"
        />
        <span>Attendee Companion</span>
      </div>
    </div>
  );
}
