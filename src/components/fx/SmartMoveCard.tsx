import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Sparkles, Ticket } from "lucide-react";
import { RollingNumber } from "./RollingNumber";

interface SmartMoveCardProps {
  calmestZoneName: string;
  calmestStress: number;
  busiestZoneName?: string | undefined;
  hasVoucher: boolean;
  onJumpToZone?: (() => void) | undefined;
}

function approxWait(stress: number): number {
  if (stress >= 71) return 15;
  if (stress >= 40) return 7;
  return 2;
}

export function SmartMoveCard({
  calmestZoneName,
  calmestStress,
  busiestZoneName,
  hasVoucher,
  onJumpToZone,
}: SmartMoveCardProps) {
  const waitMins = approxWait(calmestStress);

  return (
    <section className="relative overflow-hidden rounded-2xl border border-teal-200/90 bg-white/80 p-5 shadow-lg shadow-teal-900/5 backdrop-blur-xl">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-teal-300/25 blur-2xl"
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${calmestZoneName}-${hasVoucher ? "v" : "n"}`}
          initial={{ opacity: 0.4, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25 }}
          className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1.5 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#0D9488] font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Smart Move Right Now
            </p>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A]">
              Head to {calmestZoneName}
            </h2>
            <p className="text-xs text-[#475569] leading-relaxed">
              {busiestZoneName && busiestZoneName !== calmestZoneName
                ? `${busiestZoneName} is busier right now. `
                : ""}
              Lowest crowd load across the venue.
            </p>
            {hasVoucher && (
              <span className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-0.5 rounded-full border border-blue-200 bg-blue-50 text-[11px] font-medium text-blue-700">
                <Ticket className="w-3 h-3" /> Active Voucher available below
              </span>
            )}
          </div>

          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
            <div className="text-right">
              <p className="text-[10px] font-mono uppercase text-[#475569]">Est. wait</p>
              <p className="text-3xl font-bold tracking-tight text-[#059669]">
                <RollingNumber value={waitMins} prefix="~" suffix="m" />
              </p>
            </div>
            {onJumpToZone && (
              <button
                type="button"
                onClick={onJumpToZone}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D9488] hover:bg-[#059669] text-white px-3.5 py-1.5 text-xs font-semibold transition shadow-sm"
              >
                Jump <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
