import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Send, ShieldCheck, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatClock, type LogEntry, type Recommendation } from "@/lib/crowd/simulation";
import { cn } from "@/lib/utils";
import { LOG_META } from "./status";

interface DispatchPanelProps {
  recommendations: Recommendation[];
  nodeNames: Map<string, string>;
  onApprove: (nodeId: string) => void;
  onDismiss: (nodeId: string) => void;
}

export function DispatchPanel({ recommendations, nodeNames, onApprove, onDismiss }: DispatchPanelProps) {
  return (
    <section className="border border-border/80 bg-card/85 p-3.5 backdrop-blur-md" aria-labelledby="dispatch-heading">
      <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-2">
        <h2 id="dispatch-heading" className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-widest">
          <Sparkles className="size-3.5 text-primary" /> Predictive Dispatch Queue
        </h2>
        <span className="tabular border border-border bg-background/60 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
          {recommendations.length} OPEN
        </span>
      </div>

      {recommendations.length > 0 ? (
        <ul className="mt-2.5 space-y-2.5">
          <AnimatePresence initial={false} mode="popLayout">
            {recommendations.map((rec) => (
              <motion.li
                key={rec.nodeId}
                layout
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 24 }}
                transition={{ duration: 0.25 }}
                data-testid="recommendation"
                className="border border-destructive/50 bg-destructive/10 p-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-destructive">
                    <span className="telemetry-dot size-2 shrink-0 rounded-full bg-destructive" />
                    <span className="truncate">Surge · {nodeNames.get(rec.nodeId) ?? rec.nodeId}</span>
                  </span>
                  <span className="tabular shrink-0 font-mono text-xs font-bold text-destructive">
                    STRESS {rec.stress}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-foreground/95">{rec.message}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => onApprove(rec.nodeId)}
                    className="rounded-none font-mono text-xs shadow-glow"
                  >
                    <Send className="mr-1.5 size-3.5" /> Approve &amp; Dispatch
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onDismiss(rec.nodeId)}
                    className="rounded-none font-mono text-xs"
                  >
                    <X className="mr-1 size-3.5" /> Dismiss
                  </Button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <div className="mt-2.5 flex items-center gap-2.5 border border-success/35 bg-success/10 px-3 py-2.5 text-xs">
          <ShieldCheck className="size-4 shrink-0 text-success" />
          <span>All sectors nominal (Stress ≤ 70). No active surge interventions required.</span>
        </div>
      )}
    </section>
  );
}

export function LiveLog({ log }: { log: LogEntry[] }) {
  return (
    <section
      className="flex min-h-0 flex-1 flex-col border border-border/80 bg-card/85 p-3.5 backdrop-blur-md"
      aria-labelledby="log-heading"
    >
      <div className="flex items-center justify-between border-b border-border/60 pb-2">
        <h2 id="log-heading" className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-widest">
          <CheckCircle2 className="size-3.5 text-primary" /> Ops Audit Log
        </h2>
        <span className="font-mono text-[10px] text-muted-foreground">IST TIMESTAMPS</span>
      </div>
      <ol className="mt-2 max-h-[240px] space-y-1 overflow-y-auto pr-1" data-testid="live-log">
        <AnimatePresence initial={false}>
          {log.map((entry) => {
            const meta = LOG_META[entry.level];
            return (
              <motion.li
                key={entry.id}
                layout
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 border-b border-border/30 px-1.5 py-1.5 last:border-b-0 hover:bg-secondary/40"
              >
                <span className="tabular font-mono text-[11px] leading-5 text-muted-foreground">
                  {formatClock(entry.tick)}
                </span>
                <span className="min-w-0 text-xs leading-5">
                  <span className={cn("tabular mr-2 font-mono text-[10px] font-bold tracking-wider", meta.text)}>
                    [{meta.label}]
                  </span>
                  {entry.message}
                </span>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </section>
  );
}