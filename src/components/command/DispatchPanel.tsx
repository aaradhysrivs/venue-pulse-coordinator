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
    <section className="glass-panel p-4" aria-labelledby="dispatch-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="dispatch-heading" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest">
          <Sparkles className="size-4 text-primary" /> AI Dispatch Recommendations
        </h2>
        <span className="tabular rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
          {recommendations.length} open
        </span>
      </div>

      <ul className="mt-4 space-y-3">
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
              className="rounded-lg border border-destructive/40 bg-destructive/10 p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wider text-destructive">
                  <span className="telemetry-dot size-2 shrink-0 rounded-full bg-destructive" />
                  <span className="truncate">Surge · {nodeNames.get(rec.nodeId) ?? rec.nodeId}</span>
                </span>
                <span className="tabular shrink-0 text-sm font-semibold text-destructive">Stress {rec.stress}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed">{rec.message}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => onApprove(rec.nodeId)} className="shadow-glow">
                  <Send /> Approve &amp; Dispatch
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onDismiss(rec.nodeId)}>
                  <X /> Dismiss
                </Button>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {recommendations.length === 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success/10 px-4 py-4 text-sm">
          <ShieldCheck className="size-5 shrink-0 text-success" />
          <span>No surges right now. Every node is at Stress 70 or below, or already being handled.</span>
        </div>
      )}
    </section>
  );
}

export function LiveLog({ log }: { log: LogEntry[] }) {
  return (
    <section className="glass-panel flex min-h-0 flex-col p-4" aria-labelledby="log-heading">
      <h2 id="log-heading" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest">
        <CheckCircle2 className="size-4 text-primary" /> Live Log
      </h2>
      <ol className="mt-3 max-h-[420px] space-y-1 overflow-y-auto pr-1" data-testid="live-log">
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
                className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-md px-2 py-1.5 hover:bg-secondary/50"
              >
                <span className="tabular text-xs leading-5 text-muted-foreground">{formatClock(entry.tick)}</span>
                <span className="min-w-0 text-sm leading-5">
                  <span className={cn("tabular mr-2 text-[10px] font-semibold tracking-wider", meta.text)}>
                    {meta.label}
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
