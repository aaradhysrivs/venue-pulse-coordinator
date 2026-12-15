import type { LogLevel, NodeKind, NodeStatus } from "@/lib/crowd/simulation";

export const STATUS_META: Record<
  NodeStatus,
  { label: string; text: string; stroke: string; bg: string; soft: string }
> = {
  healthy: { label: "Healthy", text: "text-success", stroke: "stroke-success", bg: "bg-success", soft: "bg-success/10 border-success/30" },
  warning: { label: "Warning", text: "text-warning", stroke: "stroke-warning", bg: "bg-warning", soft: "bg-warning/10 border-warning/30" },
  critical: { label: "Critical", text: "text-destructive", stroke: "stroke-destructive", bg: "bg-destructive", soft: "bg-destructive/10 border-destructive/40" },
};

export const KIND_LABEL: Record<NodeKind, string> = {
  gate: "Entry gate",
  food: "Food stall",
  support: "Support desk",
};

export const LOG_META: Record<LogLevel, { label: string; text: string; dot: string }> = {
  info: { label: "INFO", text: "text-muted-foreground", dot: "bg-muted-foreground" },
  warn: { label: "WARN", text: "text-warning", dot: "bg-warning" },
  critical: { label: "SURGE", text: "text-destructive", dot: "bg-destructive" },
  action: { label: "DISPATCH", text: "text-primary", dot: "bg-primary" },
};
