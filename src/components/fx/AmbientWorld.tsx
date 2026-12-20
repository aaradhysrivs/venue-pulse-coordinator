import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export type AppThemeMode = "organizer" | "attendee";

interface AmbientWorldContextValue {
  theme: AppThemeMode;
  peakStress: number;
  setPeakStress: (value: number) => void;
}

const AmbientWorldContext = createContext<AmbientWorldContextValue>({
  theme: "organizer",
  peakStress: 0,
  setPeakStress: () => {},
});

export function AmbientWorldProvider({
  theme,
  children,
}: {
  theme: AppThemeMode;
  children: ReactNode;
}) {
  const [peakStress, setPeakStress] = useState(0);

  const value = useMemo(
    () => ({ theme, peakStress, setPeakStress }),
    [theme, peakStress],
  );

  return (
    <AmbientWorldContext.Provider value={value}>
      <AmbientWorld theme={theme} peakStress={peakStress} />
      {children}
    </AmbientWorldContext.Provider>
  );
}

export function useAmbientWorld() {
  return useContext(AmbientWorldContext);
}

function organizerAuraColors(stress: number): { left: string; right: string; edge: string } {
  if (stress >= 85) {
    return {
      left: "rgba(249, 115, 22, 0.14)",
      right: "rgba(239, 68, 68, 0.12)",
      edge: "rgba(239, 68, 68, 0.16)",
    };
  }
  if (stress >= 70) {
    return {
      left: "rgba(99, 102, 241, 0.16)",
      right: "rgba(245, 158, 11, 0.13)",
      edge: "rgba(245, 158, 11, 0.12)",
    };
  }
  return {
    left: "rgba(124, 58, 237, 0.17)",
    right: "rgba(79, 70, 229, 0.14)",
    edge: "rgba(124, 58, 237, 0.12)",
  };
}

export function AmbientWorld({
  theme,
  peakStress,
}: {
  theme: AppThemeMode;
  peakStress: number;
}) {
  const aura = organizerAuraColors(peakStress);

  if (theme === "attendee") {
    return (
      <div
        aria-hidden="true"
        className="cp-ambient-layer fixed inset-0 -z-10 overflow-hidden pointer-events-none print:hidden bg-[#F2F8FC]"
      >
        <div
          className="cp-orb cp-orb-1"
          style={{
            background: "radial-gradient(circle, rgba(13,148,136,0.22) 0%, transparent 70%)",
          }}
        />
        <div
          className="cp-orb cp-orb-2"
          style={{
            background: "radial-gradient(circle, rgba(56,189,248,0.24) 0%, transparent 70%)",
          }}
        />
        <div
          className="cp-orb cp-orb-3"
          style={{
            background: "radial-gradient(circle, rgba(129,140,248,0.18) 0%, transparent 70%)",
          }}
        />
        <div className="absolute inset-0 cp-grid-light opacity-50" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="cp-ambient-layer fixed inset-0 -z-10 overflow-hidden pointer-events-none print:hidden bg-[#09090D]"
    >
      <div
        className="cp-orb cp-orb-1 transition-[background] duration-[1800ms]"
        style={{
          background: `radial-gradient(circle, ${aura.left} 0%, transparent 70%)`,
        }}
      />
      <div
        className="cp-orb cp-orb-2 transition-[background] duration-[1800ms]"
        style={{
          background: `radial-gradient(circle, ${aura.right} 0%, transparent 70%)`,
        }}
      />
      <div
        className="absolute inset-0 transition-shadow duration-[1800ms]"
        style={{
          boxShadow: `inset 0 0 140px ${aura.edge}`,
        }}
      />
      <div className="absolute inset-0 cp-grid-dark opacity-60" />
      {/* Ultra-faint inline SVG film grain */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.03]" xmlns="http://www.w3.org/2000/svg">
        <filter id="cp-noise-filter">
          <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#cp-noise-filter)" />
      </svg>
    </div>
  );
}
