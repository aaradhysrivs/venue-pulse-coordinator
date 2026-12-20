import { useCallback, useRef, type PointerEvent, type ReactNode } from "react";

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  tone?: "dark" | "light";
  shimmer?: boolean;
  id?: string;
}

export function SpotlightCard({
  children,
  className = "",
  tone = "dark",
  shimmer = false,
  id,
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }, []);

  const handlePointerLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.removeProperty("--mx");
    el.style.removeProperty("--my");
  }, []);

  return (
    <div
      ref={ref}
      id={id}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`cp-spotlight relative rounded-xl ${
        tone === "light" ? "cp-spotlight-light" : "cp-spotlight-dark"
      } ${shimmer ? "cp-shimmer-border" : ""} ${className}`}
    >
      {children}
    </div>
  );
}
