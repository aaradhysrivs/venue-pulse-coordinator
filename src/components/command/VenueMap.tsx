import { motion } from "framer-motion";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  VENUE_EDGES,
  statusFor,
  waitMinutes,
  type OpsState,
} from "@/lib/crowd/simulation";
import { cn } from "@/lib/utils";
import { STATUS_META } from "./status";

const RING = 30;
const CIRCUMFERENCE = 2 * Math.PI * RING;

const LANDMARKS = [
  { label: "MAIN STAGE", x: 640, y: 50, w: 190, h: 100 },
  { label: "HACKATHON HALL", x: 30, y: 300, w: 150, h: 90 },
  { label: "EXPO LAWN", x: 610, y: 330, w: 150, h: 80 },
];

interface VenueMapProps {
  state: OpsState;
  stress: Map<string, number>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function VenueMap({ state, stress, selectedId, onSelect }: VenueMapProps) {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const recentTransfers = state.transfers.filter((t) => t.fromId && state.tick - t.tick < 3);

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        className="h-auto w-full min-w-[640px]"
        role="group"
        aria-label="Venue topology map"
      >
        <defs>
          <pattern id="venue-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" className="fill-none stroke-border/40" strokeWidth={1} />
          </pattern>
        </defs>
        <rect width={MAP_WIDTH} height={MAP_HEIGHT} rx={16} className="fill-background/60" />
        <rect width={MAP_WIDTH} height={MAP_HEIGHT} rx={16} fill="url(#venue-grid)" />

        {LANDMARKS.map((mark) => (
          <g key={mark.label}>
            <rect
              x={mark.x}
              y={mark.y}
              width={mark.w}
              height={mark.h}
              rx={10}
              className="fill-secondary/50 stroke-border"
              strokeDasharray="6 6"
            />
            <text
              x={mark.x + mark.w / 2}
              y={mark.y + mark.h / 2 + 4}
              textAnchor="middle"
              className="fill-muted-foreground/70 font-mono text-[11px] tracking-[0.2em]"
            >
              {mark.label}
            </text>
          </g>
        ))}

        {VENUE_EDGES.map(([fromId, toId], index) => {
          const from = byId.get(fromId);
          const to = byId.get(toId);
          if (!from || !to) return null;
          const path = `M${from.x} ${from.y}L${to.x} ${to.y}`;
          const hot = (stress.get(fromId) ?? 0) > 70 || (stress.get(toId) ?? 0) > 70;
          return (
            <g key={`${fromId}-${toId}`}>
              <path d={path} className="fill-none stroke-secondary" strokeWidth={14} strokeLinecap="round" />
              <path d={path} className="fill-none stroke-border" strokeWidth={1.5} strokeDasharray="3 8" />
              {[0, 1, 2].map((dot) => (
                <circle
                  key={dot}
                  r={3.5}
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

        {state.diversions.map((diversion) => {
          const from = byId.get(diversion.fromId);
          const to = byId.get(diversion.toId);
          if (!from || !to) return null;
          const path = `M${from.x} ${from.y}L${to.x} ${to.y}`;
          return (
            <g key={diversion.id}>
              <path d={path} className="fill-none stroke-success/60" strokeWidth={3} strokeDasharray="10 8" />
              <circle r={6} className="flow-dot fill-success">
                <animateMotion dur="1.8s" repeatCount="indefinite" path={path} />
              </circle>
            </g>
          );
        })}

        {recentTransfers.map((transfer) => {
          const from = transfer.fromId ? byId.get(transfer.fromId) : undefined;
          const to = byId.get(transfer.toId);
          if (!from || !to) return null;
          return (
            <motion.circle
              key={transfer.id}
              r={9}
              className="fill-cobalt stroke-foreground"
              strokeWidth={2}
              initial={{ cx: from.x, cy: from.y, opacity: 1 }}
              animate={{ cx: to.x, cy: to.y, opacity: [1, 1, 0] }}
              transition={{ duration: 1.8, ease: "easeInOut" }}
            />
          );
        })}

        {state.nodes.map((node) => {
          const value = stress.get(node.id) ?? 0;
          const status = statusFor(value);
          const meta = STATUS_META[status];
          const selected = node.id === selectedId;
          return (
            <g
              key={node.id}
              role="button"
              tabIndex={0}
              aria-label={`Select ${node.name}`}
              aria-pressed={selected}
              onClick={() => onSelect(node.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(node.id);
                }
              }}
              className="group cursor-pointer outline-hidden"
            >
              {status === "critical" && (
                <motion.circle
                  cx={node.x}
                  cy={node.y}
                  className="fill-none stroke-destructive"
                  strokeWidth={2.5}
                  initial={{ r: RING + 2, opacity: 0.8 }}
                  animate={{ r: RING + 26, opacity: 0 }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
                />
              )}
              <circle
                cx={node.x}
                cy={node.y}
                r={RING + 12}
                className={cn(
                  "fill-none stroke-primary transition-opacity group-focus-visible:opacity-100",
                  selected ? "opacity-100" : "opacity-0 group-hover:opacity-50",
                )}
                strokeWidth={1.5}
                strokeDasharray="4 6"
              />
              <circle cx={node.x} cy={node.y} r={RING} className="fill-card stroke-border" strokeWidth={7} />
              <circle
                cx={node.x}
                cy={node.y}
                r={RING}
                className={cn("fill-none transition-[stroke-dasharray] duration-700", meta.stroke)}
                strokeWidth={7}
                strokeLinecap="round"
                strokeDasharray={`${(CIRCUMFERENCE * value) / 100} ${CIRCUMFERENCE}`}
                transform={`rotate(-90 ${node.x} ${node.y})`}
              />
              <text
                x={node.x}
                y={node.y + 7}
                textAnchor="middle"
                className={cn("font-mono text-[20px] font-semibold", meta.text, "fill-current")}
              >
                {value}
              </text>
              <text
                x={node.x}
                y={node.y + RING + 26}
                textAnchor="middle"
                className="fill-foreground stroke-background text-[15px] font-semibold [paint-order:stroke]"
                strokeWidth={5}
              >
                {node.name}
              </text>
              <text
                x={node.x}
                y={node.y + RING + 46}
                textAnchor="middle"
                className="fill-muted-foreground stroke-background font-mono text-[13px] [paint-order:stroke]"
                strokeWidth={5}
              >
                {`c ${node.staff} · Q ${Math.round(node.queue)} · ${waitMinutes(node).toFixed(1)}m`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
