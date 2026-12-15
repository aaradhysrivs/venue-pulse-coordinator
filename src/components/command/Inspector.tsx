import { Minus, MousePointerClick, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  LAMBDA_MAX,
  MAX_STAFF,
  MIN_STAFF,
  arrivalRate,
  capacity,
  statusFor,
  waitMinutes,
  type OpsState,
} from "@/lib/crowd/simulation";
import { cn } from "@/lib/utils";
import { KIND_LABEL, STATUS_META } from "./status";

interface InspectorProps {
  state: OpsState;
  stress: Map<string, number>;
  selectedId: string | null;
  onAdjustStaff: (id: string, delta: number) => void;
  onLambda: (id: string, value: number) => void;
}

export function Inspector({ state, stress, selectedId, onAdjustStaff, onLambda }: InspectorProps) {
  const node = state.nodes.find((n) => n.id === selectedId);
  if (!node) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
        <MousePointerClick className="size-4 shrink-0 text-primary" />
        Select a node on the map to inspect it, change its arrival rate or override staffing.
      </div>
    );
  }

  const value = stress.get(node.id) ?? 0;
  const meta = STATUS_META[statusFor(value)];
  const served = capacity(node);
  const live = arrivalRate(state, node);
  const stats = [
    { label: "Stress Index", value: String(value), tone: meta.text },
    { label: "Staff (c)", value: String(node.staff), tone: "text-foreground" },
    { label: "Queue", value: String(Math.round(node.queue)), tone: "text-foreground" },
    { label: "Wait", value: `${waitMinutes(node).toFixed(1)} min`, tone: "text-foreground" },
    { label: "Load (λ / cμ)", value: `${Math.round((live / served) * 100)}%`, tone: "text-foreground" },
  ];

  return (
    <div className="rounded-lg border border-border bg-secondary/40 p-4" data-testid="inspector">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">{KIND_LABEL[node.kind]}</p>
          <h3 className="truncate text-lg font-semibold">{node.name}</h3>
        </div>
        <span className={cn("rounded-full border px-2.5 py-1 text-xs font-medium", meta.soft, meta.text)}>
          {meta.label}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-md border border-border bg-background/50 px-3 py-2">
            <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{stat.label}</dt>
            <dd className={cn("tabular mt-1 text-lg font-semibold", stat.tone)}>{stat.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="arrival-rate" className="text-sm font-medium">
              Arrival rate (λ)
            </label>
            <span className="tabular text-sm text-primary">{node.lambda.toFixed(1)} / min</span>
          </div>
          <input
            id="arrival-rate"
            type="range"
            min={0}
            max={LAMBDA_MAX}
            step={0.5}
            value={node.lambda}
            onChange={(event) => onLambda(node.id, Number(event.target.value))}
            className="mt-3 h-2 w-full cursor-pointer accent-primary"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Live arrivals <span className="tabular">{live.toFixed(1)}</span> / min · staff can serve{" "}
            <span className="tabular">{served.toFixed(1)}</span> / min
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => onAdjustStaff(node.id, -1)}
            disabled={node.staff <= MIN_STAFF}
          >
            <Minus /> -1 Staff
          </Button>
          <Button onClick={() => onAdjustStaff(node.id, 1)} disabled={node.staff >= MAX_STAFF}>
            <Plus /> +1 Staff
          </Button>
        </div>
      </div>
    </div>
  );
}
