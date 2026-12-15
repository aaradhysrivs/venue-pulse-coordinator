import { ArrowRightLeft, Flame, Minus, MousePointerClick, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  LAMBDA_MAX,
  MAX_STAFF,
  MIN_STAFF,
  arrivalRate,
  capacity,
  lostRevenuePerMin,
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
  onTransferStaff: (fromId: string | null, toId: string, count?: number) => void;
  onLambda: (id: string, value: number) => void;
}

export function Inspector({
  state,
  stress,
  selectedId,
  onAdjustStaff,
  onTransferStaff,
  onLambda,
}: InspectorProps) {
  const node = state.nodes.find((n) => n.id === selectedId);
  if (!node) {
    return (
      <div className="flex items-center justify-between gap-3 border border-dashed border-border/80 bg-background/40 px-4 py-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-2.5">
          <MousePointerClick className="size-4 shrink-0 text-primary" />
          Select any sector node on the floorplan to inspect M/M/c metrics, adjust arrival rate (λ), or reallocate staff.
        </span>
        <span className="hidden font-mono text-[11px] uppercase tracking-wider text-primary sm:inline">
          Standby Pool: {state.pool}
        </span>
      </div>
    );
  }

  const value = stress.get(node.id) ?? 0;
  const meta = STATUS_META[statusFor(value)];
  const served = capacity(node);
  const live = arrivalRate(state, node);
  const burn = lostRevenuePerMin(node);

  // Find calmest available donor node with spare staff
  const donor = state.nodes
    .filter((other) => other.id !== node.id && other.staff > MIN_STAFF && (stress.get(other.id) ?? 100) < 55)
    .sort((a, b) => (stress.get(a.id) ?? 0) - (stress.get(b.id) ?? 0))[0];

  const stats = [
    { label: "Stress Index", value: String(value), tone: meta.text },
    { label: "Staff (c)", value: String(node.staff), tone: "text-foreground" },
    { label: "Queue", value: String(Math.round(node.queue)), tone: "text-foreground" },
    { label: "Est. Wait", value: `${waitMinutes(node).toFixed(1)}m`, tone: "text-foreground" },
    { label: "Load (λ/cμ)", value: `${Math.round((live / served) * 100)}%`, tone: "text-foreground" },
    {
      label: "Rev. Burn",
      value: burn > 0 ? `-₹${burn}/m` : "₹0/m",
      tone: burn > 0 ? "text-destructive" : "text-success",
    },
  ];

  return (
    <div className="border border-border/80 bg-background/60 p-3.5" data-testid="inspector">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <span className="border border-border bg-secondary/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {KIND_LABEL[node.kind]}
          </span>
          <h3 className="truncate text-base font-semibold tracking-tight">{node.name}</h3>
        </div>

        <div className="flex items-center gap-2">
          {burn > 0 && (
            <span className="inline-flex items-center gap-1 border border-destructive/40 bg-destructive/10 px-2 py-0.5 font-mono text-[11px] font-medium text-destructive">
              <Flame className="size-3" /> Balking Loss: ₹{burn}/min
            </span>
          )}
          <span className={cn("border px-2.5 py-0.5 font-mono text-[11px] font-medium uppercase", meta.soft, meta.text)}>
            {meta.label}
          </span>
        </div>
      </div>

      {/* Hairline Telemetry Strip */}
      <dl className="mt-3 grid grid-cols-3 divide-x divide-y divide-border/60 border border-border/60 bg-background/50 sm:grid-cols-6 sm:divide-y-0">
        {stats.map((stat) => (
          <div key={stat.label} className="px-3 py-2">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{stat.label}</dt>
            <dd className={cn("tabular mt-0.5 font-mono text-base font-semibold", stat.tone)}>{stat.value}</dd>
          </div>
        ))}
      </dl>

      {/* Controls: Arrival Slider + Tactical Reallocation */}
      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="arrival-rate" className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
              Inflow Rate (λ)
            </label>
            <span className="tabular font-mono text-xs text-primary">
              {node.lambda.toFixed(1)}/m base · {live.toFixed(1)}/m live · {served.toFixed(1)}/m cap
            </span>
          </div>
          <input
            id="arrival-rate"
            type="range"
            min={0}
            max={LAMBDA_MAX}
            step={0.5}
            value={node.lambda}
            onChange={(event) => onLambda(node.id, Number(event.target.value))}
            className="mt-2 h-1.5 w-full cursor-pointer accent-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {donor && node.staff < MAX_STAFF && (
            <Button
              size="sm"
              variant="secondary"
              className="rounded-none border border-primary/40 font-mono text-xs"
              onClick={() => onTransferStaff(donor.id, node.id, 1)}
            >
              <ArrowRightLeft className="mr-1.5 size-3.5 text-primary" />
              Pull +1 from {donor.name.split(" ")[0]}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="rounded-none font-mono text-xs"
            onClick={() => onAdjustStaff(node.id, -1)}
            disabled={node.staff <= MIN_STAFF}
          >
            <Minus className="mr-1 size-3.5" /> -1 Staff
          </Button>
          <Button
            size="sm"
            className="rounded-none font-mono text-xs"
            onClick={() => onAdjustStaff(node.id, 1)}
            disabled={node.staff >= MAX_STAFF}
          >
            <Plus className="mr-1 size-3.5" /> +1 Staff
          </Button>
        </div>
      </div>
    </div>
  );
}