import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  FileBarChart,
  MapPin,
  Megaphone,
  Pause,
  Play,
  Search,
  Volume2,
  VolumeX,
} from "lucide-react";

export interface PaletteAction {
  id: string;
  label: string;
  group: string;
  hint?: string;
  icon: "zone" | "autoflow" | "broadcast" | "report" | "sound" | "events";
  onSelect: () => void;
}

interface OpsCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  zones: Array<{ id: string; name: string; stress_index: number }>;
  autoFlowActive: boolean;
  canAutoFlow: boolean;
  soundOn: boolean;
  onJumpToZone: (zoneId: string) => void;
  onToggleAutoFlow: () => void;
  onFocusBroadcast: () => void;
  onOpenReport: () => void;
  onToggleSound: () => void;
  onBackToEvents: () => void;
}

export function OpsCommandPalette({
  open,
  onOpenChange,
  zones,
  autoFlowActive,
  canAutoFlow,
  soundOn,
  onJumpToZone,
  onToggleAutoFlow,
  onFocusBroadcast,
  onOpenReport,
  onToggleSound,
  onBackToEvents,
}: OpsCommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const actions = useMemo<PaletteAction[]>(() => {
    const items: PaletteAction[] = [];

    if (canAutoFlow) {
      items.push({
        id: "toggle-autoflow",
        label: autoFlowActive ? "Pause Auto-Flow simulation" : "Resume Auto-Flow simulation",
        group: "Controls",
        hint: autoFlowActive ? "Active" : "Paused",
        icon: "autoflow",
        onSelect: onToggleAutoFlow,
      });
    }

    items.push(
      {
        id: "focus-broadcast",
        label: "Open Broadcast composer",
        group: "Controls",
        icon: "broadcast",
        onSelect: onFocusBroadcast,
      },
      {
        id: "toggle-sound",
        label: soundOn ? "Mute Sound FX" : "Enable Sound FX",
        group: "Preferences",
        hint: soundOn ? "On" : "Muted",
        icon: "sound",
        onSelect: onToggleSound,
      },
      {
        id: "open-report",
        label: "Open Event Review Report",
        group: "Navigate",
        icon: "report",
        onSelect: onOpenReport,
      },
      {
        id: "back-events",
        label: "Back to Events Hub",
        group: "Navigate",
        icon: "events",
        onSelect: onBackToEvents,
      },
    );

    for (const z of zones) {
      items.push({
        id: `zone-${z.id}`,
        label: `Jump to ${z.name}`,
        group: "Zones",
        hint: `${z.stress_index}% load`,
        icon: "zone",
        onSelect: () => onJumpToZone(z.id),
      });
    }

    return items;
  }, [
    zones,
    autoFlowActive,
    canAutoFlow,
    soundOn,
    onJumpToZone,
    onToggleAutoFlow,
    onFocusBroadcast,
    onOpenReport,
    onToggleSound,
    onBackToEvents,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.hint ?? "").toLowerCase().includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChange(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) =>
          filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === "Enter") {
        const picked = filtered[activeIndex];
        if (picked) {
          e.preventDefault();
          onOpenChange(false);
          picked.onSelect();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, activeIndex, onOpenChange]);

  const renderIcon = (icon: PaletteAction["icon"]) => {
    switch (icon) {
      case "zone":
        return <MapPin className="w-4 h-4 text-emerald-400" />;
      case "autoflow":
        return autoFlowActive ? (
          <Pause className="w-4 h-4 text-emerald-400" />
        ) : (
          <Play className="w-4 h-4 text-amber-400" />
        );
      case "broadcast":
        return <Megaphone className="w-4 h-4 text-[#C4B5FD]" />;
      case "report":
        return <FileBarChart className="w-4 h-4 text-[#C4B5FD]" />;
      case "sound":
        return soundOn ? (
          <Volume2 className="w-4 h-4 text-sky-400" />
        ) : (
          <VolumeX className="w-4 h-4 text-zinc-400" />
        );
      case "events":
        return <ArrowLeft className="w-4 h-4 text-zinc-300" />;
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => onOpenChange(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-sm print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Ops Command Palette"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#12131A]/95 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
              <Search className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to zone, pause Auto-Flow, open report..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
              <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                ESC
              </kbd>
            </div>

            <div className="max-h-72 overflow-y-auto p-2 space-y-0.5">
              {filtered.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No matching commands.
                </p>
              ) : (
                filtered.map((item, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onOpenChange(false);
                        item.onSelect();
                      }}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition ${
                        selected
                          ? "bg-[#8B5CF6]/20 text-white border border-[#8B5CF6]/40"
                          : "text-zinc-300 border border-transparent hover:bg-white/5"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {renderIcon(item.icon)}
                        <span className="truncate font-medium">{item.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                        {item.hint ?? item.group}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
