import { useState } from "react";
import { Flame, Sparkles } from "lucide-react";
import { RollingNumber } from "@/components/fx/RollingNumber";

interface DemoZone {
  id: string;
  label: string;
  x: number;
  y: number;
  stress: number;
  wait: number;
}

const BALANCED_ZONES: readonly DemoZone[] = [
  { id: "gate", label: "Main Gate", x: 240, y: 54, stress: 34, wait: 3 },
  { id: "food", label: "Food Court", x: 404, y: 120, stress: 42, wait: 5 },
  { id: "stage", label: "Stage A", x: 356, y: 244, stress: 29, wait: 2 },
  { id: "expo", label: "Expo Hall", x: 124, y: 244, stress: 26, wait: 2 },
  { id: "help", label: "Help Desk", x: 76, y: 120, stress: 31, wait: 3 },
];

const RUSH_ZONES: readonly DemoZone[] = [
  { id: "gate", label: "Main Gate", x: 240, y: 54, stress: 91, wait: 19 },
  { id: "food", label: "Food Court", x: 404, y: 120, stress: 78, wait: 14 },
  { id: "stage", label: "Stage A", x: 356, y: 244, stress: 32, wait: 3 },
  { id: "expo", label: "Expo Hall", x: 124, y: 244, stress: 22, wait: 2 },
  { id: "help", label: "Help Desk", x: 76, y: 120, stress: 64, wait: 9 },
];

const FLOW_PATHS = [
  { id: "gate-food", d: "M 240 54 Q 312 100 404 120" },
  { id: "food-stage", d: "M 404 120 Q 350 176 356 244" },
  { id: "stage-expo", d: "M 356 244 Q 240 220 124 244" },
  { id: "expo-help", d: "M 124 244 Q 126 176 76 120" },
  { id: "help-gate", d: "M 76 120 Q 168 100 240 54" },
] as const;

const REROUTE_PATHS = [
  "M 240 54 Q 270 150 356 244",
  "M 240 54 Q 210 150 124 244",
  "M 404 120 Q 260 156 124 244",
] as const;

function nodeColor(stress: number): string {
  if (stress >= 80) return "#FB7185";
  if (stress >= 60) return "#F97316";
  if (stress >= 40) return "#38BDF8";
  return "#10B981";
}

export function HeroFlowPlayground() {
  const [phase, setPhase] = useState<"steady" | "rush" | "balanced">("steady");
  const [burstTick, setBurstTick] = useState(0);

  const zones = phase === "rush" ? RUSH_ZONES : BALANCED_ZONES;
  const gateZone = zones[0];
  const avgWait = Math.round(
    zones.reduce((sum, z) => sum + z.wait, 0) / Math.max(zones.length, 1),
  );

  const handleRush = () => {
    setPhase("rush");
  };

  const handleBalance = () => {
    setPhase("balanced");
    setBurstTick((t) => t + 1);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#0D0D14]/80 p-4 backdrop-blur-xl shadow-2xl shadow-black/50">
      {/* Header strip */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5 font-mono text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-2 uppercase tracking-widest">
          <span
            className={`h-2 w-2 rounded-full telemetry-dot ${
              phase === "rush" ? "bg-rose-400" : "bg-emerald-400"
            }`}
          />
          {phase === "rush" ? "Surge Detected" : "Interactive Playground"}
        </span>
        <span className="text-zinc-300">
          Main Gate:{" "}
          <RollingNumber
            value={gateZone?.wait ?? 3}
            suffix="m wait"
            className={phase === "rush" ? "font-semibold text-rose-300" : "font-semibold text-emerald-300"}
          />
        </span>
      </div>

      {/* Local-state animated SVG venue map (zero focus boxes, zero DB calls) */}
      <svg
        viewBox="0 0 480 296"
        className="cp-flow-map block h-auto w-full select-none pointer-events-none"
        aria-label="Interactive crowd flow simulation preview"
        role="img"
      >
        <defs>
          <filter id="hfp-glow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="4.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <ellipse
          cx={240}
          cy={152}
          rx={92}
          ry={54}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeDasharray="4 6"
        />
        <ellipse
          cx={240}
          cy={152}
          rx={164}
          ry={96}
          fill="none"
          stroke={phase === "rush" ? "rgba(249,115,22,0.22)" : "rgba(139,92,246,0.2)"}
        />

        {/* Ambient ring links */}
        {FLOW_PATHS.map((link, idx) => {
          const isRushEdge = phase === "rush" && (idx === 0 || idx === 4);
          const color = isRushEdge ? "#F97316" : phase === "rush" ? "#FB7185" : "#34D399";
          const dur = isRushEdge ? 1.1 : phase === "rush" ? 2.1 : 3.2;
          const count = isRushEdge ? 3 : 1;

          return (
            <g key={link.id}>
              <path
                d={link.d}
                fill="none"
                stroke={isRushEdge ? "rgba(249,115,22,0.32)" : "rgba(255,255,255,0.12)"}
                strokeWidth={isRushEdge ? 2 : 1.4}
              />
              {Array.from({ length: count }).map((_, dotIdx) => (
                <circle
                  key={`${link.id}-${dotIdx}-${phase}`}
                  r={isRushEdge ? 3.4 : 2.5}
                  fill={color}
                  className="cp-map-particle"
                  filter="url(#hfp-glow)"
                >
                  <animateMotion
                    dur={`${dur}s`}
                    begin={`${(dotIdx * dur) / count}s`}
                    repeatCount="indefinite"
                    path={link.d}
                  />
                </circle>
              ))}
            </g>
          );
        })}

        {/* Auto-Balance reroute burst */}
        {burstTick > 0 &&
          phase === "balanced" &&
          REROUTE_PATHS.map((d, pIdx) => (
            <g key={`burst-${burstTick}-${pIdx}`}>
              <path
                d={d}
                fill="none"
                stroke={pIdx === 2 ? "#3B82F6" : "#10B981"}
                strokeWidth="2.4"
                opacity="0.45"
              />
              {[0, 0.14, 0.28].map((delay, bIdx) => (
                <circle
                  key={`${burstTick}-${pIdx}-${bIdx}`}
                  r={3.8}
                  fill={pIdx === 2 ? "#60A5FA" : "#34D399"}
                  className="cp-map-particle"
                  filter="url(#hfp-glow)"
                >
                  <animateMotion
                    dur="1s"
                    begin={`${delay}s`}
                    repeatCount="1"
                    fill="freeze"
                    path={d}
                  />
                </circle>
              ))}
            </g>
          ))}

        {/* Central Hub */}
        <circle
          cx={240}
          cy={152}
          r={24}
          fill="rgba(124,58,237,0.16)"
          stroke={phase === "rush" ? "rgba(251,113,133,0.55)" : "rgba(139,92,246,0.45)"}
          strokeWidth="1.4"
        />
        <text
          x={240}
          y={149}
          textAnchor="middle"
          fontSize="8"
          fontFamily="JetBrains Mono, monospace"
          fill="#E4E4E7"
          fontWeight="600"
        >
          AVG
        </text>
        <text
          x={240}
          y={161}
          textAnchor="middle"
          fontSize="9"
          fontFamily="JetBrains Mono, monospace"
          fill={phase === "rush" ? "#FDBA74" : "#6EE7B7"}
          fontWeight="700"
        >
          {avgWait}m
        </text>

        {/* Zone Nodes */}
        {zones.map((node) => {
          const color = nodeColor(node.stress);
          const radius = 14 + (node.stress / 100) * 9;
          return (
            <g
              key={node.id}
              data-flow-node="true"
              transform={`translate(${node.x}, ${node.y})`}
              style={{ outline: "none", WebkitTapHighlightColor: "transparent" }}
            >
              <circle
                r={radius + 6}
                fill="none"
                stroke={color}
                strokeWidth="1.4"
                opacity="0.4"
                className="cp-map-pulse"
                style={{ animationDuration: node.stress >= 75 ? "1.3s" : "2.8s" }}
              />
              <circle
                r={radius}
                fill="#14141F"
                stroke={color}
                strokeWidth="2.3"
                style={{ outline: "none" }}
              />
              <text
                y={3.5}
                textAnchor="middle"
                fontSize="8.8"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill={color}
              >
                {node.stress}%
              </text>
              <text
                y={radius + 14}
                textAnchor="middle"
                fontSize="8.8"
                fontWeight="600"
                fill="#F4F4F5"
              >
                {node.label}
              </text>
              <text
                y={radius + 24}
                textAnchor="middle"
                fontSize="7.4"
                fontFamily="JetBrains Mono, monospace"
                fill="#A1A1AA"
              >
                ~{node.wait}m wait
              </text>
            </g>
          );
        })}
      </svg>

      {/* Action buttons */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRush}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              phase === "rush"
                ? "border-orange-400/70 bg-gradient-to-r from-orange-500/25 to-rose-500/25 text-orange-100 shadow-lg shadow-orange-950/40"
                : "border-white/12 bg-white/5 text-zinc-200 hover:border-orange-400/50 hover:text-white"
            }`}
          >
            <Flame className="h-3.5 w-3.5 text-orange-400" />
            Simulate Rush
          </button>

          <button
            type="button"
            onClick={handleBalance}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              phase === "balanced"
                ? "border-emerald-400/70 bg-gradient-to-r from-emerald-500/25 to-cyan-500/25 text-emerald-100 shadow-lg shadow-emerald-950/40"
                : "border-emerald-500/35 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400 hover:bg-emerald-500/20"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
            Auto-Balance
          </button>
        </div>

        <span className="font-mono text-[10px] text-zinc-500">
          local preview · no database
        </span>
      </div>
    </div>
  );
}
