import { useCallback, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { CheckCircle2, ChevronRight, Ticket } from "lucide-react";

interface HoloVoucherCardProps {
  id: string;
  originZone?: string | undefined;
  details: string | null;
  createdAt: string;
  claimedCode?: string | undefined;
  claiming?: boolean | undefined;
  onClaim: () => void;
}

const SPARK_ANGLES = [0, 36, 72, 108, 144, 180, 216, 252, 288, 324];

export function HoloVoucherCard({
  originZone,
  details,
  createdAt,
  claimedCode,
  claiming = false,
  onClaim,
}: HoloVoucherCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const [dragProgress, setDragProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [showSparks, setShowSparks] = useState(false);

  // 3D pointer tilt springs
  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);
  const rotateY = useSpring(useTransform(mouseX, [0, 1], [-8, 8]), {
    stiffness: 220,
    damping: 22,
  });
  const rotateX = useSpring(useTransform(mouseY, [0, 1], [6, -6]), {
    stiffness: 220,
    damping: 22,
  });
  const sheenPos = useSpring(useTransform(mouseX, [0, 1], [0, 100]), {
    stiffness: 180,
    damping: 24,
  });

  const triggerClaim = useCallback(() => {
    setShowSparks(true);
    window.setTimeout(() => setShowSparks(false), 750);
    onClaim();
  }, [onClaim]);

  const handleCardMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    mouseX.set(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
    mouseY.set(Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)));
  };

  const handleCardLeave = () => {
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  const updateSlide = (clientX: number): number => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const usable = Math.max(1, rect.width - 44);
    const pct = Math.max(0, Math.min(1, (clientX - rect.left - 22) / usable));
    setDragProgress(pct);
    return pct;
  };

  const handleThumbDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (claiming || claimedCode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateSlide(e.clientX);
  };

  const handleThumbMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!dragging) return;
    const pct = updateSlide(e.clientX);
    if (pct >= 0.88) {
      setDragging(false);
      setDragProgress(1);
      e.currentTarget.releasePointerCapture(e.pointerId);
      triggerClaim();
    }
  };

  const handleThumbUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (dragProgress >= 0.82) {
      setDragProgress(1);
      triggerClaim();
    } else {
      setDragProgress(0);
    }
  };

  return (
    <div style={{ perspective: "900px", touchAction: "pan-y" }} className="relative">
      {/* Radial CSS/SVG spark burst on claim */}
      {showSparks && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-visible"
        >
          {SPARK_ANGLES.map((angle) => (
            <span
              key={angle}
              className="cp-spark"
              style={{ transform: `rotate(${angle}deg)` }}
            />
          ))}
        </div>
      )}

      <motion.div
        ref={cardRef}
        onPointerMove={handleCardMove}
        onPointerLeave={handleCardLeave}
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        className="cp-holo-card relative overflow-hidden rounded-2xl border border-blue-200/90 bg-blue-50/90 p-4 shadow-md shadow-blue-200/40 backdrop-blur-xl"
      >
        {/* Sliding holographic foil sheen */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            background: useTransform(
              sheenPos,
              (pos) =>
                `linear-gradient(115deg, transparent ${pos - 26}%, rgba(255,255,255,0.75) ${pos}%, rgba(56,189,248,0.35) ${pos + 12}%, transparent ${pos + 32}%)`,
            ),
          }}
        />

        <div className="relative z-10 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-blue-800 font-semibold">
                <Ticket className="w-3.5 h-3.5 text-blue-600" />
                Voucher Offer{originZone ? ` · ${originZone}` : ""}
              </p>
              <p className="text-sm font-medium text-[#0F172A]">
                {details ?? "Fast-track venue offer available now."}
              </p>
              <p className="text-[11px] font-mono text-slate-600">
                Issued {new Date(createdAt).toLocaleTimeString()}
              </p>
            </div>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {claimedCode ? (
              <motion.div
                key="claimed"
                initial={{ opacity: 0, scale: 0.96, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ type: "spring", stiffness: 280, damping: 24 }}
                className="relative rounded-xl border border-dashed border-blue-400 bg-white/95 px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-[10px] font-mono uppercase text-blue-700 font-semibold">
                      Claimed Pass
                    </p>
                    <p className="text-xs text-slate-600">Show this stamp at the counter</p>
                  </div>
                </div>
                <span className="font-mono text-base font-bold tracking-widest text-blue-900">
                  {claimedCode}
                </span>
              </motion.div>
            ) : (
              <motion.div
                key="unclaimed"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                className="space-y-2"
              >
                {/* Slide-to-Claim track */}
                <div
                  ref={trackRef}
                  className="relative h-11 rounded-full border border-blue-300/80 bg-white/85 p-1 flex items-center overflow-hidden shadow-inner"
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-blue-600/15 transition-all duration-75"
                    style={{ width: `${Math.max(12, dragProgress * 100)}%` }}
                  />
                  <span className="relative z-0 w-full text-center text-xs font-semibold text-blue-800 pointer-events-none select-none pl-7">
                    {claiming ? "Claiming voucher..." : "Slide to claim Voucher"}
                  </span>
                  <button
                    type="button"
                    disabled={claiming}
                    style={{
                      touchAction: "none",
                      transform: `translateX(${dragProgress * ((trackRef.current?.clientWidth ?? 240) - 46)}px)`,
                    }}
                    onPointerDown={handleThumbDown}
                    onPointerMove={handleThumbMove}
                    onPointerUp={handleThumbUp}
                    onPointerCancel={handleThumbUp}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        triggerClaim();
                      }
                    }}
                    aria-label="Slide to claim voucher or press Enter"
                    className="absolute left-1 z-10 h-9 w-9 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-md cursor-grab active:cursor-grabbing disabled:opacity-60"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={claiming}
                    onClick={triggerClaim}
                    className="text-[11px] font-medium text-blue-700 hover:underline disabled:opacity-50"
                  >
                    Tap to claim instead
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
