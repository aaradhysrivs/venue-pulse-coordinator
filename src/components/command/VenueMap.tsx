import { motion } from "framer-motion";
import { ArrowRightLeft, UserPlus } from "lucide-react";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  VENUE_EDGES,
  lostRevenuePerMin,
  statusFor,
  waitMinutes,
  type OpsState,
} from "@/lib/crowd/simulation";
import { cn } from "@/lib/utils";
import { STATUS_META } from "./status";

const RING = 28;
const CIRCUMFERENCE = 2 * Math.PI * RING;

const ZONES = [
  { label: "SECTOR A // MAIN STAGE PERIMETER", x: 635, y: 28, w: 225, h: 105 },
  { label: "SECTOR B // HACKATHON ARENA", x: 24, y: 268, w: 175, h: 92 },
  { label: "SECTOR C // EXPO & SPONSOR LAWN", x: 605, y: 298, w: 185, h: 82 },
];

interface VenueMapProps {
  state: OpsState;
  stress: Map<string, number>;
  selectedId: string | null;
  transferSourceId: string | "pool" | null;
  onSelect: (id: string) => void;
  onStartTransfer: (sourceId: string | "pool" | null) => void;
  onCompleteTransfer: (targetId: string) => void;
}

export function VenueMap({
  state,
  stress,
  selectedId,
  transferSourceId,
  onSelect,
  onStartTransfer,
  onCompleteTransfer,
}: VenueMapProps) {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const recentTransfers = state.transfers.filter((t) => state.tick - t.tick < 3);

  const handleNodeClick = (nodeId: string) => {
    if (transferSourceId && transferSourceId !== nodeId) {
      onCompleteTransfer(nodeId);
      return;
    }
    onSelect(nodeId);
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Direct Tactical Dispatch Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-border/80 bg-background/80 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Direct Map Dispatch:
          </span>
          <button
            type="button"
            disabled={state.pool < 1}
            onClick={() => onStartTransfer(transferSourceId === "pool" ? null : "pool")}
            className={cn(
              "inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[11px] transition-colors disabled:opacity-40",
              transferSourceId === "pool"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-secondary/40 text-foreground hover:border-primary/60",
            )}
          >
            <UserPlus className="size-3.5" />
            Standby Pool ({state.pool})
          </button>

          {selectedId && (
            <button
              type="button"
              onClick={() => onStartTransfer(transferSourceId === selectedId ? null : selectedId)}
              className={cn(
                "inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[11px] transition-colors",
                transferSourceId === selectedId
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-secondary/40 text-foreground hover:border-primary/60",
              )}
            >
              <ArrowRightLeft className="size-3.5" />
              Reallocate from {byId.get(selectedId)?.name.split(" ")[0]}
            </button>
          )}
        </div>

        <span className="font-mono text-[11px] text-primary">
          {transferSourceId
            ? "TARGET MODE: Click any destination node on the grid to deploy +1 staff"
            : "Click any node to inspect or dispatch staff"}
        </span>
      </div>

      {/* Architectural SVG Floorplan */}
      <div className="overflow-x-auto border border-border/80 bg-background/70">
        <svg
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          className="h-auto max-h-[430px] w-full min-w-[640px]"
          role="group"
          aria-label="Venue topology map"
        >
          <defs>
            <pattern id="venue-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0H0V40" className="fill-none stroke-border/35" strokeWidth={1} />
            </pattern>
            <pattern id="venue-subgrid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M10 0H0V10" className="fill-none stroke-border/15" strokeWidth={0.5} />
            </pattern>
          </defs>

          <rect width={MAP_WIDTH} height={MAP_HEIGHT} className="fill-background/80" />
          <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#venue-subgrid)" />
          <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#venue-grid)" />

          {/* Corner Tactical Crosshairs */}
          <path d="M16 32V16H32 M984 32V16H968 M16 548V564H32 M984 548V564H968" className="fill-none stroke-primary/50" strokeWidth={1.5} />

          {/* Architectural Sector Zones */}
          {ZONES.map((zone) => (
            <g key={zone.label}>
              <rect
                x={zone.x}
                y={zone.y}
                width={zone.w}
                height={zone.h}
                className="fill-secondary/25 stroke-border"
                strokeDasharray="4 4"
              />
              <text
                x={zone.x + 10}
                y={zone.y + 18}
                className="fill-muted-foreground/75 font-mono text-[10px] tracking-[0.14em]"
              >
                {zone.label}
              </text>
            </g>
          ))}

          {/* Walkways & Crowd Flow Vectors */}
          {VENUE_EDGES.map(([fromId, toId], index) => {
            const from = byId.get(fromId);
            const to = byId.get(toId);
            if (!from || !to) return null;
            const path = `M${from.x} ${from.y}L${to.x} ${to.y}`;
            const hot = (stress.get(fromId) ?? 0) > 70 || (stress.get(toId) ?? 0) > 70;
            return (
              <g key={`${fromId}-${toId}`}>
                <path d={path} className="fill-none stroke-secondary/70" strokeWidth={10} />
                <path d={path} className="fill-none stroke-border" strokeWidth={1} strokeDasharray="3 6" />
                {[0, 1, 2].map((dot) => (
                  <circle
                    key={dot}
                    r={3}
                    className={cn("flow-dot", hot ? "fill-warning" : "fill-primary")}
                  >
                    <animateMotion
                      dur={`${4 + (index % 3)}s`}
                      begin={`${-(dot * (4 + (index % 3))) / 3}s`}
                      repeatCount="indefinite"
                      path={path}
                    />
                  </circle>
                ))}
              </g>
            );
          })}

          {/* Active Flash-Voucher / Gate Diversions */}
          {state.diversions.map((diversion) => {
            const from = byId.get(diversion.fromId);
            const to = byId.get(diversion.toId);
            if (!from || !to) return null;
            const path = `M${from.x} ${from.y}L${to.x} ${to.y}`;
            return (
              <g key={diversion.id}>
                <path d={path} className="fill-none stroke-success/75" strokeWidth={2.5} strokeDasharray="8 6" />
                <circle r={5.5} className="flow-dot fill-success">
                  <animateMotion dur="1.6s" repeatCount="indefinite" path={path} />
                </circle>
              </g>
            );
          })}

          {/* Animated Staff Reallocation Pulses */}
          {recentTransfers.map((transfer) => {
            const from = transfer.fromId ? byId.get(transfer.fromId) : { x: 500, y: 18 };
            const to = byId.get(transfer.toId);
            if (!from || !to) return null;
            return (
              <motion.circle
                key={transfer.id}
                r={8}
                className="fill-primary stroke-background"
                strokeWidth={2}
                initial={{ cx: from.x, cy: from.y, opacity: 1 }}
                animate={{ cx: to.x, cy: to.y, opacity: [1, 1, 0] }}
                transition={{ duration: 1.6, ease: "easeInOut" }}
              />
            );
          })}

          {/* Venue Nodes */}
          {state.nodes.map((node) => {
            const value = stress.get(node.id) ?? 0;
            const status = statusFor(value);
            const meta = STATUS_META[status];
            const selected = node.id === selectedId;
            const isTransferTarget = Boolean(transferSourceId && transferSourceId !== node.id);
            const burn = lostRevenuePerMin(node);

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`Select ${node.name}`}
                aria-pressed={selected}
                onClick={() => handleNodeClick(node.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    handleNodeClick(node.id);
                  }
                }}
                className="group cursor-pointer outline-hidden"
              >
                {status === "critical" && (
                  <motion.circle
                    cx={node.x}
                    cy={node.y}
                    className="fill-none stroke-destructive"
                    strokeWidth={2}
                    initial={{ r: RING + 2, opacity: 0.85 }}
                    animate={{ r: RING + 24, opacity: 0 }}
                    transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
                  />
                )}

                {/* Selection / Transfer Target Reticle */}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={RING + 11}
                  className={cn(
                    "fill-none transition-opacity",
                    isTransferTarget
                      ? "stroke-success opacity-90"
                      : selected
                        ? "stroke-primary opacity-100"
                        : "stroke-primary opacity-0 group-hover:opacity-60",
                  )}
                  strokeWidth={1.5}
                  strokeDasharray={isTransferTarget ? "3 3" : "5 5"}
                />

                <circle cx={node.x} cy={node.y} r={RING} className="fill-card stroke-border" strokeWidth={6} />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={RING}
                  className={cn("fill-none transition-[stroke-dasharray] duration-700", meta.stroke)}
                  strokeWidth={6}
                  strokeLinecap="butt"
                  strokeDasharray={`${(CIRCUMFERENCE * value) / 100} ${CIRCUMFERENCE}`}
                  transform={`rotate(-90 ${node.x} ${node.y})`}
                />

                {/* Stress Index Score */}
                <text
                  x={node.x}
                  y={node.y + 6}
                  textAnchor="middle"
                  className={cn("font-mono text-[19px] font-bold", meta.text, "fill-current")}
                >
                  {value}
                </text>

                {/* Revenue Burn Warning Badge for Overloaded Food Stalls */}
                {burn > 0 && (
                  <g transform={`translate(${node.x + 24}, ${node.y - 32})`}>
                    <rect x={0} y={0} width={78} height={18} className="fill-destructive/90" />
                    <text x={39} y={12} textAnchor="middle" className="fill-destructive-foreground font-mono text-[10px] font-bold">
                      -₹{burn}/min
                    </text>
                  </g>
                )}

                {/* Node Title & Telemetry Subline */}
                <text
                  x={node.x}
                  y={node.y + RING + 22}
                  textAnchor="middle"
                  className="fill-foreground stroke-background text-[14px] font-semibold [paint-order:stroke]"
                  strokeWidth={4}
                >
                  {node.name}
                </text>
                <text
                  x={node.x}
                  y={node.y + RING + 40}
                  textAnchor="middle"
                  className="fill-muted-foreground stroke-background font-mono text-[12px] [paint-order:stroke]"
                  strokeWidth={4}
                >
                  {`c:${node.staff} · Q:${Math.round(node.queue)} · ${waitMinutes(node).toFixed(1)}m`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}