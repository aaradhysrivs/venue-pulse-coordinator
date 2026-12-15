import { motion } from "framer-motion";
import { DoorOpen, LifeBuoy, Signal, Ticket, Utensils, Wifi, X } from "lucide-react";
import { formatClock, statusFor, waitMinutes, type OpsState } from "@/lib/crowd/simulation";
import { cn } from "@/lib/utils";
import { STATUS_META } from "./status";

interface PhonePreviewProps {
  state: OpsState;
  stress: Map<string, number>;
  onClose: () => void;
}

const QR_CELLS = Array.from({ length: 49 }, (_, i) => {
  const row = Math.floor(i / 7);
  const col = i % 7;
  const corner = (row < 2 || row > 4) && (col < 2 || col > 4) && !(row > 4 && col > 4);
  return corner || (row * 5 + col * 3 + row * col) % 3 === 0;
});

export function PhonePreview({ state, stress, onClose }: PhonePreviewProps) {
  const byWait = (a: OpsState["nodes"][number], b: OpsState["nodes"][number]) => waitMinutes(a) - waitMinutes(b);
  const food = state.nodes.filter((n) => n.kind === "food").sort(byWait);
  const gates = state.nodes.filter((n) => n.kind === "gate").sort(byWait);
  const support = state.nodes.filter((n) => n.kind === "support").sort(byWait);
  const bestGate = gates[0];
  const voucher = state.diversions.find((d) => state.nodes.find((n) => n.id === d.fromId)?.kind === "food");
  const voucherAt = voucher ? state.nodes.find((n) => n.id === voucher.toId) : undefined;
  const voucherFrom = voucher ? state.nodes.find((n) => n.id === voucher.fromId) : undefined;

  return (
    <motion.aside
      initial={{ opacity: 0, x: 60, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 60, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className="fixed right-4 bottom-4 z-50 w-[300px] max-w-[calc(100vw-2rem)] sm:right-6 sm:bottom-6"
      role="dialog"
      aria-label="Attendee mobile sync preview"
    >
      <div className="rounded-[2.5rem] border border-border bg-background p-2.5 shadow-glow">
        <div className="relative overflow-hidden rounded-[2rem] border border-border bg-card">
          <div className="absolute top-2 left-1/2 h-5 w-24 -translate-x-1/2 rounded-full bg-background" />
          <div className="tabular flex items-center justify-between px-5 pt-3 text-[11px] text-muted-foreground">
            <span>{formatClock(state.tick).slice(0, 5)}</span>
            <span className="flex items-center gap-1">
              <Signal className="size-3" />
              <Wifi className="size-3" />
            </span>
          </div>

          <div className="max-h-[70vh] space-y-3 overflow-y-auto px-4 pt-6 pb-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-base font-semibold">CrowdPulse</p>
                <p className="flex items-center gap-1.5 text-[11px] text-success">
                  <span className="telemetry-dot size-1.5 rounded-full bg-success" /> Synced with live ops
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close attendee preview"
                className="rounded-full border border-border p-1.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>

            {voucherAt && voucherFrom && voucher ? (
              <div className="rounded-xl border border-primary/40 bg-primary/10 p-3" data-testid="phone-voucher">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                  <Ticket className="size-3.5" /> Flash voucher
                </p>
                <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">20% off at {voucherAt.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Skip the queue at {voucherFrom.name}. Ends in{" "}
                      <span className="tabular">{Math.ceil(voucher.ticksLeft / 2)}</span> min.
                    </p>
                  </div>
                  <div className="grid size-14 shrink-0 grid-cols-7 gap-px rounded-md bg-foreground p-1" aria-hidden>
                    {QR_CELLS.map((on, i) => (
                      <span key={i} className={on ? "bg-background" : "bg-foreground"} />
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-secondary/40 p-3 text-[11px] text-muted-foreground">
                No flash vouchers right now. Deals appear here when ops approves a dispatch.
              </div>
            )}

            <PhoneList icon={<Utensils className="size-3.5" />} title="Shortest food queues" nodes={food} stress={stress} />

            {bestGate && (
              <div className="rounded-xl border border-border bg-secondary/40 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <DoorOpen className="size-3.5" /> Fastest entry
                </p>
                <p className="mt-1 text-sm font-semibold">{bestGate.name}</p>
                <p className="tabular text-[11px] text-muted-foreground">
                  about {Math.max(1, Math.round(waitMinutes(bestGate)))} min · show your QR pass
                </p>
              </div>
            )}

            <PhoneList icon={<LifeBuoy className="size-3.5" />} title="Help & medical" nodes={support} stress={stress} />
          </div>
        </div>
      </div>
    </motion.aside>
  );
}

function PhoneList({
  icon,
  title,
  nodes,
  stress,
}: {
  icon: React.ReactNode;
  title: string;
  nodes: OpsState["nodes"];
  stress: Map<string, number>;
}) {
  return (
    <div className="rounded-xl border border-border bg-secondary/40 p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {icon} {title}
      </p>
      <ul className="mt-2 space-y-1.5">
        {nodes.map((node) => {
          const meta = STATUS_META[statusFor(stress.get(node.id) ?? 0)];
          return (
            <li key={node.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-sm">
              <span className={cn("size-2 rounded-full", meta.bg)} />
              <span className="truncate">{node.name}</span>
              <span className={cn("tabular text-xs", meta.text)}>{Math.max(1, Math.round(waitMinutes(node)))} min</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
