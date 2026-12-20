import { useEffect, useMemo, useState } from "react";
import { RollingNumber } from "./RollingNumber";

export interface FlowZone {
  id: string;
  name: string;
  zone_type: string;
  staff_count: number;
  stress_index: number;
}

export interface RerouteBurst {
  id: string;
  fromZoneId: string;
  toZoneId: string;
  kind?: "transfer" | "voucher";
}

interface CrowdFlowMapProps {
  zones: FlowZone[];
  mode?: "organizer" | "attendee";
  activeZoneId?: string | null;
  rerouteBurst?: RerouteBurst | null;
  onSelectZone?: (zoneId: string) => void;
}

interface PositionedNode {
  zone: FlowZone;
  x: number;
  y: number;
}

function stressColor(stress: number, mode: "organizer" | "attendee"): string {
  if (stress >= 80) return mode === "attendee" ? "#DC2626" : "#EF4444";
  if (stress >= 60) return mode === "attendee" ? "#D97706" : "#F59E0B";
  if (stress >= 40) return mode === "attendee" ? "#0284C7" : "#38BDF8";
  return mode === "attendee" ? "#059669" : "#10B981";
}

function estimateWaitLabel(stress: number): string {
  if (stress >= 75) return "~14m";
  if (stress >= 55) return "~9m";
  if (stress >= 38) return "~5m";
  return "~2m";
}

function buildCurvePath(ax: number, ay: number, bx: number, by: number): string {
  const cx = (ax + bx) / 2;
  const cy = (ay + by) / 2;
  const pull = 0.28;
  const mx = cx + (300 - cx) * pull;
  const my = cy + (170 - cy) * pull;
  return `M ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
}

export function CrowdFlowMap({
  zones,
  mode = "organizer",
  activeZoneId = null,
  rerouteBurst = null,
  onSelectZone,
}: CrowdFlowMapProps) {
  const [activeBurst, setActiveBurst] = useState<RerouteBurst | null>(null);
  const isLight = mode === "attendee";

  useEffect(() => {
    if (!rerouteBurst) return;
    setActiveBurst(rerouteBurst);
    const timer = window.setTimeout(() => {
      setActiveBurst((curr) => (curr?.id === rerouteBurst.id ? null : curr));
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [rerouteBurst]);

  const width = 600;
  const height = 340;
  const cx = width / 2;
  const cy = height / 2;

  const nodes = useMemo<PositionedNode[]>(() => {
    const count = zones.length;
    if (count === 0) return [];
    if (count === 1) {
      const [only] = zones;
      return only ? [{ zone: only, x: cx, y: cy }] : [];
    }

    const rx = count <= 4 ? 195 : count <= 7 ? 215 : 225;
    const ry = count <= 4 ? 102 : count <= 7 ? 116 : 122;

    return zones.map((zone, index) => {
      // Balance 2-10+ zones symmetrically around the central hub ring.
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      return {
        zone,
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      };
    });
  }, [zones, cx, cy]);

  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.zone.id, n])),
    [nodes],
  );

  // Connect adjacent ring nodes plus key cross-links from busiest to calmest
  const links = useMemo(() => {
    const edges: Array<{ key: string; from: PositionedNode; to: PositionedNode; stress: number }> = [];
    const count = nodes.length;
    if (count < 2) return edges;

    for (let i = 0; i < count; i++) {
      const from = nodes[i];
      const to = nodes[(i + 1) % count];
      if (!from || !to) continue;
      edges.push({
        key: `${from.zone.id}-${to.zone.id}`,
        from,
        to,
        stress: Math.max(from.zone.stress_index, to.zone.stress_index),
      });
    }

    const sorted = [...nodes].sort((a, b) => a.zone.stress_index - b.zone.stress_index);
    const [calmest] = sorted;
    const busiest = sorted.at(-1);
    if (calmest && busiest && calmest.zone.id !== busiest.zone.id) {
      const exists = edges.some(
        (e) =>
          (e.from.zone.id === busiest.zone.id && e.to.zone.id === calmest.zone.id) ||
          (e.from.zone.id === calmest.zone.id && e.to.zone.id === busiest.zone.id),
      );
      if (!exists) {
        edges.push({
          key: `cross-${busiest.zone.id}-${calmest.zone.id}`,
          from: busiest,
          to: calmest,
          stress: busiest.zone.stress_index,
        });
      }
    }

    return edges;
  }, [nodes]);

  const burstFrom = activeBurst ? nodeMap.get(activeBurst.fromZoneId) : undefined;
  const burstTo = activeBurst ? nodeMap.get(activeBurst.toZoneId) : undefined;
  const burstPath =
    burstFrom && burstTo && burstFrom.zone.id !== burstTo.zone.id
      ? buildCurvePath(burstFrom.x, burstFrom.y, burstTo.x, burstTo.y)
      : null;

  if (zones.length === 0) {
    return (
      <div
        className={`rounded-2xl border p-8 text-center text-xs ${
          isLight
            ? "border-slate-200/80 bg-white/70 text-slate-600 backdrop-blur-xl"
            : "border-white/10 bg-[#141417]/70 text-zinc-400 backdrop-blur-xl"
        }`}
      >
        Add zones to illuminate the live crowd flow topology map.
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border overflow-hidden transition-colors duration-500 ${
        isLight
          ? "border-white/80 bg-white/75 backdrop-blur-xl shadow-lg shadow-slate-200/50"
          : "border-white/10 bg-[#111218]/75 backdrop-blur-xl shadow-2xl shadow-black/30"
      }`}
    >
      <div
        className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono ${
          isLight ? "border-slate-200/70 text-slate-600" : "border-white/10 text-zinc-400"
        }`}
      >
        <span className="uppercase tracking-widest flex items-center gap-2">
          <span
            className={`w-1.5 h-1.5 rounded-full animate-pulse ${
              isLight ? "bg-teal-500" : "bg-emerald-400"
            }`}
          />
          {isLight ? "Live Venue Radar" : "Living Crowd Flow Map"}
        </span>
        <span className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Calm
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-400" /> Steady
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-400" /> Busy
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-500" /> Surge
          </span>
        </span>
      </div>

      <div className="relative p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="cp-flow-map w-full h-auto block select-none"
          role="img"
          aria-label="Live crowd flow map across venue zones"
        >
          <defs>
            <filter id="cp-node-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle concentric radar rings */}
          <ellipse
            cx={cx}
            cy={cy}
            rx={110}
            ry={62}
            fill="none"
            stroke={isLight ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.05)"}
            strokeDasharray="4 6"
          />
          <ellipse
            cx={cx}
            cy={cy}
            rx={210}
            ry={116}
            fill="none"
            stroke={isLight ? "rgba(13,148,136,0.12)" : "rgba(139,92,246,0.14)"}
          />

          {/* Center hub label */}
          <g>
            <circle
              cx={cx}
              cy={cy}
              r={26}
              fill={isLight ? "rgba(13,148,136,0.10)" : "rgba(124,58,237,0.14)"}
              stroke={isLight ? "rgba(13,148,136,0.35)" : "rgba(139,92,246,0.40)"}
              strokeWidth="1.2"
            />
            <text
              x={cx}
              y={cy - 2}
              textAnchor="middle"
              fontSize="8.5"
              fontFamily="JetBrains Mono, monospace"
              fill={isLight ? "#0D9488" : "#C4B5FD"}
              fontWeight="600"
            >
              HUB
            </text>
            <text
              x={cx}
              y={cy + 9}
              textAnchor="middle"
              fontSize="8"
              fontFamily="JetBrains Mono, monospace"
              fill={isLight ? "#475569" : "#A1A1AA"}
            >
              {zones.length} zones
            </text>
          </g>

          {/* Curved edges with stress-reactive particle dots */}
          {links.map((edge) => {
            const pathD = buildCurvePath(edge.from.x, edge.from.y, edge.to.x, edge.to.y);
            const color = stressColor(edge.stress, mode);
            const durationSec = edge.stress >= 75 ? 1.9 : edge.stress >= 50 ? 2.8 : 4.2;
            const dotCount = edge.stress >= 70 ? 2 : 1;

            return (
              <g key={edge.key}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={isLight ? "rgba(15,23,42,0.10)" : "rgba(255,255,255,0.10)"}
                  strokeWidth="1.5"
                />
                {Array.from({ length: dotCount }).map((_, idx) => (
                  <circle
                    key={`${edge.key}-dot-${idx}`}
                    r={edge.stress >= 75 ? 3.2 : 2.5}
                    fill={color}
                    opacity={0.85}
                    className="cp-map-particle"
                    filter="url(#cp-node-glow)"
                  >
                    <animateMotion
                      dur={`${durationSec}s`}
                      begin={`${(idx * durationSec) / dotCount}s`}
                      repeatCount="indefinite"
                      path={pathD}
                    />
                  </circle>
                ))}
              </g>
            );
          })}

          {/* Reroute burst animation when Apply / dispatch / voucher fires */}
          {burstPath && activeBurst && (
            <g>
              <path
                d={burstPath}
                fill="none"
                stroke={activeBurst.kind === "voucher" ? "#3B82F6" : "#10B981"}
                strokeWidth="3"
                opacity="0.7"
                className="cp-burst-path"
              />
              {[0, 0.14, 0.28, 0.42].map((delay, idx) => (
                <circle
                  key={`${activeBurst.id}-burst-${idx}`}
                  r={4.2}
                  fill={activeBurst.kind === "voucher" ? "#60A5FA" : "#34D399"}
                  filter="url(#cp-node-glow)"
                  className="cp-map-particle"
                >
                  <animateMotion
                    dur="1.05s"
                    begin={`${delay}s`}
                    repeatCount="1"
                    fill="freeze"
                    path={burstPath}
                  />
                </circle>
              ))}
            </g>
          )}

          {/* Zone nodes */}
          {nodes.map(({ zone, x, y }) => {
            const color = stressColor(zone.stress_index, mode);
            const radius = 14 + (zone.stress_index / 100) * 10;
            const isSelected = activeZoneId === zone.id;
            const shortName =
              zone.name.length > 16 ? `${zone.name.slice(0, 15)}…` : zone.name;
            const pulseDur = zone.stress_index >= 75 ? "1.6s" : "3s";

            return (
              <g
                key={zone.id}
                data-flow-node="true"
                transform={`translate(${x}, ${y})`}
                onClick={() => onSelectZone?.(zone.id)}
                className={`${onSelectZone ? "cursor-pointer" : ""} outline-none focus:outline-none focus-visible:outline-none select-none`}
                style={{ outline: "none", WebkitTapHighlightColor: "transparent" }}
                role={onSelectZone ? "button" : undefined}
                tabIndex={onSelectZone ? 0 : undefined}
                aria-label={`${zone.name}: ${zone.stress_index}% load`}
                onMouseDown={(e) => {
                  if (onSelectZone) e.preventDefault();
                }}
                onKeyDown={(e) => {
                  if (onSelectZone && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelectZone(zone.id);
                  }
                }}
              >
                {/* Pulsing aura ring */}
                <circle
                  r={radius + 6}
                  fill="none"
                  stroke={color}
                  strokeWidth="1.5"
                  opacity="0.35"
                  className="cp-map-pulse outline-none focus:outline-none focus-visible:outline-none"
                  style={{ animationDuration: pulseDur, outline: "none", WebkitTapHighlightColor: "transparent" }}
                />
                {isSelected && (
                  <circle
                    r={radius + 11}
                    fill="none"
                    stroke={isLight ? "#0F172A" : "#FFFFFF"}
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    opacity="0.65"
                    style={{ outline: "none" }}
                  />
                )}
                {/* Node body */}
                <circle
                  r={radius}
                  fill={isLight ? "#FFFFFF" : "#161722"}
                  stroke={color}
                  strokeWidth="2.5"
                  className="outline-none focus:outline-none focus-visible:outline-none"
                  style={{ outline: "none", WebkitTapHighlightColor: "transparent" }}
                  filter={zone.stress_index >= 70 ? "url(#cp-node-glow)" : undefined}
                />
                <text
                  y={3.5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fill={color}
                >
                  {zone.stress_index}%
                </text>

                {/* Label pill */}
                <rect
                  x={-56}
                  y={radius + 6}
                  width={112}
                  height={26}
                  rx={7}
                  fill={isLight ? "rgba(255,255,255,0.92)" : "rgba(13,13,18,0.88)"}
                  stroke={isLight ? "rgba(226,232,240,0.95)" : "rgba(255,255,255,0.12)"}
                />
                <text
                  y={radius + 17.5}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="600"
                  fill={isLight ? "#0F172A" : "#FFFFFF"}
                >
                  {shortName}
                </text>
                <text
                  y={radius + 27.5}
                  textAnchor="middle"
                  fontSize="7.8"
                  fontFamily="JetBrains Mono, monospace"
                  fill={isLight ? "#475569" : "#A1A1AA"}
                >
                  {estimateWaitLabel(zone.stress_index)} · {zone.staff_count} staff
                </text>
              </g>
            );
          })}
        </svg>

        {!isLight && (
          <div className="px-2 pb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
            <span>Click any node to jump to its zone card.</span>
            <span className="font-mono">
              Peak load: <RollingNumber value={Math.max(...zones.map((z) => z.stress_index))} suffix="%" className="text-white font-semibold" />
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
