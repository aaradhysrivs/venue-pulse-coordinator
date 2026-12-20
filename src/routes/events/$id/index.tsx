import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUp,
  CheckCircle2,
  Copy,
  FileBarChart,
  IndianRupee,
  Lock,
  Megaphone,
  MessageSquareWarning,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AuthControls } from "@/components/AuthControls";
import { useAmbientWorld } from "@/components/fx/AmbientWorld";
import { CrowdFlowMap, type RerouteBurst } from "@/components/fx/CrowdFlowMap";
import { LiveVibeStream } from "@/components/fx/LiveVibeStream";
import { OpsCommandPalette } from "@/components/fx/OpsCommandPalette";
import { RollingNumber } from "@/components/fx/RollingNumber";
import { SpotlightCard } from "@/components/fx/SpotlightCard";
import {
  REPORT_TYPE_META,
  SEVERITY_META,
  deleteEventWithDependents,
  isDemoEvent,
  type AnnouncementSeverity,
  type CrowdReport,
  type CrowdReportStatus,
  type CrowdReportType,
  type EventAnnouncement,
  type EventStatus,
} from "@/lib/crowdTypes";
import {
  isSoundEnabled,
  playDispatchTick,
  playSurgePing,
  setSoundEnabled,
} from "@/lib/soundFx";
import { supabase } from "../../../lib/supabase";

type DbZoneType = "gate" | "food" | "stage" | "helpdesk" | "expo" | "merch";
type ZoneType = DbZoneType | "custom";

const ZONE_PRESETS: Array<{ label: string; zone_type: DbZoneType; staff: string }> = [
  { label: "Main Entry Gate", zone_type: "gate", staff: "5" },
  { label: "Auditorium / Stage", zone_type: "stage", staff: "6" },
  { label: "Food Court", zone_type: "food", staff: "5" },
  { label: "Expo Hall", zone_type: "expo", staff: "4" },
  { label: "Help Desk", zone_type: "helpdesk", staff: "3" },
];

const SIM_PULSE_MESSAGES: Array<{ type: CrowdReportType; note: string }> = [
  { type: "queue_packed", note: "Line picked up quickly over the last few minutes." },
  { type: "needs_water_ac", note: "Attendees asking for extra water or cooling near the queue." },
  { type: "moving_fast", note: "Queue moving smoothly right now." },
  { type: "gate_issue", note: "Scanner lane briefly slowed — checking backup handheld." },
];

interface EventInfo {
  id: string;
  title: string;
  venue: string;
  status: EventStatus;
  start_time: string;
  end_time: string | null;
  expected_attendance: number;
  volunteer_join_code: string;
}

interface ZoneRow {
  id: string;
  event_id: string;
  name: string;
  zone_type: string;
  staff_count: number;
  stress_index: number;
}

interface LogRow {
  id: string;
  event_id: string;
  zone_id: string | null;
  action_type: string;
  details: string | null;
  recovered_revenue_inr: number;
  created_at: string;
}

interface RecommendedAction {
  id: string;
  kind: "transfer" | "voucher";
  title: string;
  detail: string;
  targetZoneId: string;
  sourceZoneId?: string;
}

function clampStress(value: number, min = 5, max = 98): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function stressTone(stress: number) {
  if (stress >= 71) {
    return {
      label: "SURGE",
      bar: "bg-red-500",
      badge: "bg-red-500/15 text-red-400 border-red-500/30",
    };
  }
  if (stress >= 40) {
    return {
      label: "WARNING",
      bar: "bg-amber-500",
      badge: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    };
  }
  return {
    label: "HEALTHY",
    bar: "bg-emerald-500",
    badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  };
}

export const Route = createFileRoute("/events/$id/")({
  component: () => {
    const { id } = Route.useParams();
    return <EventCommandPage eventId={id} />;
  },
});

function EventCommandPage({ eventId }: { eventId: string }) {
  const navigate = useNavigate();
  const { setPeakStress } = useAmbientWorld();

  const [event, setEvent] = useState<EventInfo | null>(null);
  const [zones, setZones] = useState<ZoneRow[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [reports, setReports] = useState<CrowdReport[]>([]);
  const [announcements, setAnnouncements] = useState<EventAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [liveSync, setLiveSync] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<"organizer" | "attendee">("organizer");

  // Command palette & sound FX
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [rerouteBurst, setRerouteBurst] = useState<RerouteBurst | null>(null);
  const broadcastInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Auto-Flow simulation state
  const [autoFlowEnabled, setAutoFlowEnabled] = useState(false);
  const [autoFlowBanner, setAutoFlowBanner] = useState<string | null>(null);
  const [zoneTrends, setZoneTrends] = useState<Record<string, "up" | "down">>({});
  const [highlightedZones, setHighlightedZones] = useState<Record<string, number>>({});
  const [dismissedRecIds, setDismissedRecIds] = useState<string[]>([]);
  const autoFlowInitRef = useRef(false);

  // Refs for stable interval callbacks (prevents resetting the 13.5s timer every 3.8s)
  const eventRef = useRef<EventInfo | null>(null);
  const zonesRef = useRef<ZoneRow[]>([]);
  const reportsRef = useRef<CrowdReport[]>([]);
  const userIdRef = useRef<string | null>(null);
  const inFlightDriftRef = useRef(false);
  const inFlightActionRef = useRef(false);
  const driftCursorRef = useRef(0);
  const actionToggleRef = useRef(0);

  useEffect(() => {
    setSoundOn(isSoundEnabled());
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        playDispatchTick();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Push peak stress to the Organizer AmbientWorld mood-reactive aura.
  useEffect(() => {
    const peak = zones.length > 0 ? Math.max(...zones.map((z) => z.stress_index)) : 0;
    setPeakStress(peak);
    return () => setPeakStress(0);
  }, [zones, setPeakStress]);

  useEffect(() => {
    eventRef.current = event;
  }, [event]);
  useEffect(() => {
    zonesRef.current = zones;
  }, [zones]);
  useEffect(() => {
    reportsRef.current = reports;
  }, [reports]);
  useEffect(() => {
    userIdRef.current = currentUserId;
  }, [currentUserId]);

  // Broadcast composer state
  const [broadcastMsg, setBroadcastMsg] = useState("");
  const [broadcastSeverity, setBroadcastSeverity] = useState<AnnouncementSeverity>("info");

  // Transfer bar state
  const [fromZoneId, setFromZoneId] = useState("");
  const [toZoneId, setToZoneId] = useState("");

  // Inline add zone form
  const [showAddZone, setShowAddZone] = useState(false);
  const [newZoneName, setNewZoneName] = useState("");
  const [newZoneType, setNewZoneType] = useState<ZoneType>("expo");
  const [newCustomLabel, setNewCustomLabel] = useState("");
  const [newZoneStaff, setNewZoneStaff] = useState("3");

  const triggerReroute = (fromZoneIdVal: string, toZoneIdVal: string, kind: "transfer" | "voucher") => {
    setRerouteBurst({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fromZoneId: fromZoneIdVal,
      toZoneId: toZoneIdVal,
      kind,
    });
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) playDispatchTick();
  };

  const handleJumpToZone = (zoneId: string) => {
    setSelectedZoneId(zoneId);
    const el = document.getElementById(`zone-card-${zoneId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const stamp = Date.now();
    setHighlightedZones((prev) => ({ ...prev, [zoneId]: stamp }));
    window.setTimeout(() => {
      setHighlightedZones((prev) => {
        if (prev[zoneId] !== stamp) return prev;
        const copy = { ...prev };
        delete copy[zoneId];
        return copy;
      });
    }, 1600);
  };

  useEffect(() => {
    let active = true;
    autoFlowInitRef.current = false;
    async function load() {
      setErrorMsg(null);
      const [evRes, zRes, lRes, rRes, aRes] = await Promise.all([
        supabase.from("events").select("*").eq("id", eventId).maybeSingle(),
        supabase.from("zones").select("*").eq("event_id", eventId).order("name"),
        supabase
          .from("dispatch_logs")
          .select("*")
          .eq("event_id", eventId)
          .order("created_at", { ascending: false }),
        supabase
          .from("crowd_reports")
          .select("*")
          .eq("event_id", eventId)
          .order("created_at", { ascending: false }),
        supabase
          .from("event_announcements")
          .select("*")
          .eq("event_id", eventId)
          .eq("is_active", true)
          .order("created_at", { ascending: false }),
      ]);

      if (!active) return;

      const err = evRes.error || zRes.error || lRes.error;
      if (err) setErrorMsg(err.message);

      if (evRes.data) {
        const loadedEvent = evRes.data as EventInfo;
        setEvent(loadedEvent);
        if (!autoFlowInitRef.current) {
          autoFlowInitRef.current = true;
          setAutoFlowEnabled(loadedEvent.status === "live" && isDemoEvent(loadedEvent));
        }
      }
      if (zRes.data) {
        const list = zRes.data as ZoneRow[];
        setZones(list);
        const [first, second] = list;
        if (first && second) {
          setFromZoneId(first.id);
          setToZoneId(second.id);
        }
      }
      if (lRes.data) setLogs(lRes.data as LogRow[]);
      if (!rRes.error && rRes.data) setReports(rRes.data as CrowdReport[]);
      if (!aRes.error && aRes.data) setAnnouncements(aRes.data as EventAnnouncement[]);
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [eventId]);

  useEffect(() => {
    const channel = supabase
      .channel(`event-ops-${eventId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "events",
          filter: `id=eq.${eventId}`,
        },
        (payload) => {
          const next = payload.new as EventInfo;
          setEvent(next);
          if (next.status === "ended") {
            setAutoFlowEnabled(false);
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "zones",
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new as ZoneRow;
            setZones((prev) =>
              prev.some((z) => z.id === row.id)
                ? prev
                : [...prev, row].sort((a, b) => a.name.localeCompare(b.name)),
            );
          } else if (payload.eventType === "UPDATE") {
            const row = payload.new as ZoneRow;
            setZones((prev) => {
              const oldRow = prev.find((z) => z.id === row.id);
              if (oldRow && oldRow.stress_index !== row.stress_index) {
                setZoneTrends((t) => ({
                  ...t,
                  [row.id]: row.stress_index > oldRow.stress_index ? "up" : "down",
                }));
              }
              return prev.map((z) => (z.id === row.id ? row : z));
            });
          } else if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string } | null)?.id;
            if (deletedId) {
              setZones((prev) => prev.filter((z) => z.id !== deletedId));
            }
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "dispatch_logs",
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          const row = payload.new as LogRow;
          setLogs((prev) =>
            prev.some((l) => l.id === row.id) ? prev : [row, ...prev],
          );
          if (row.zone_id) {
            const sorted = [...zonesRef.current].sort((a, b) => a.stress_index - b.stress_index);
            const [calmest] = sorted;
            if (calmest && calmest.id !== row.zone_id) {
              triggerReroute(
                row.zone_id,
                calmest.id,
                row.action_type === "FLASH_VOUCHER" ? "voucher" : "transfer",
              );
            }
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "crowd_reports",
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new as CrowdReport;
            setReports((prev) =>
              prev.some((r) => r.id === row.id) ? prev : [row, ...prev],
            );
            if (row.report_type === "queue_packed" || row.report_type === "gate_issue") {
              playSurgePing();
            }
          } else if (payload.eventType === "UPDATE") {
            const row = payload.new as CrowdReport;
            setReports((prev) => prev.map((r) => (r.id === row.id ? row : r)));
          } else if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string } | null)?.id;
            if (deletedId) {
              setReports((prev) => prev.filter((r) => r.id !== deletedId));
            }
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "event_announcements",
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new as EventAnnouncement;
            if (!row.is_active) return;
            setAnnouncements((prev) =>
              prev.some((a) => a.id === row.id) ? prev : [row, ...prev],
            );
          } else if (payload.eventType === "UPDATE") {
            const row = payload.new as EventAnnouncement;
            setAnnouncements((prev) =>
              row.is_active
                ? prev.some((a) => a.id === row.id)
                  ? prev.map((a) => (a.id === row.id ? row : a))
                  : [row, ...prev]
                : prev.filter((a) => a.id !== row.id),
            );
          } else if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string } | null)?.id;
            if (deletedId) {
              setAnnouncements((prev) => prev.filter((a) => a.id !== deletedId));
            }
          }
        },
      )
      .subscribe((status) => {
        setLiveSync(status === "SUBSCRIBED");
      });

    return () => {
      setLiveSync(false);
      supabase.removeChannel(channel);
    };
  }, [eventId]);

  useEffect(() => {
    let active = true;
    const readRole = (metadata: Record<string, unknown> | undefined) =>
      metadata?.["role"] === "attendee" ? "attendee" : "organizer";

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setIsAuthenticated(Boolean(data.session));
        setCurrentUserId(data.session?.user?.id ?? null);
        setUserRole(readRole(data.session?.user?.user_metadata));
      })
      .catch(() => {
        if (active) {
          setIsAuthenticated(false);
          setCurrentUserId(null);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setIsAuthenticated(Boolean(session));
      setCurrentUserId(session?.user?.id ?? null);
      setUserRole(readRole(session?.user?.user_metadata));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Auto-Flow simulation loop (strictly signed-in non-attendees on live events)
  useEffect(() => {
    if (!autoFlowEnabled || !currentUserId || userRole === "attendee") return;
    if (event?.status !== "live") return;

    const markHighlight = (zoneId: string) => {
      const stamp = Date.now();
      setHighlightedZones((prev) => ({ ...prev, [zoneId]: stamp }));
      window.setTimeout(() => {
        setHighlightedZones((prev) => {
          if (prev[zoneId] !== stamp) return prev;
          const next = { ...prev };
          delete next[zoneId];
          return next;
        });
      }, 1400);
    };

    const driftTimer = window.setInterval(async () => {
      if (inFlightDriftRef.current) return;
      if (eventRef.current?.status !== "live" || !userIdRef.current) return;

      const list = zonesRef.current;
      if (list.length === 0) return;

      inFlightDriftRef.current = true;
      try {
        const count = list.length >= 2 ? 2 : 1;
        const picked: ZoneRow[] = [];
        for (let i = 0; i < count; i++) {
          const item = list[(driftCursorRef.current + i) % list.length];
          if (item && !picked.some((p) => p.id === item.id)) {
            picked.push(item);
          }
        }
        driftCursorRef.current = (driftCursorRef.current + count) % list.length;

        for (const zone of picked) {
          if (eventRef.current?.status !== "live") break;
          const deltaOptions = [-7, -5, -3, 4, 6, 8];
          const rawDelta =
            deltaOptions[Math.floor(Math.random() * deltaOptions.length)] ?? 4;
          const bias = zone.stress_index >= 85 ? -6 : zone.stress_index <= 22 ? 6 : 0;
          const nextStress = clampStress(zone.stress_index + rawDelta + bias, 10, 94);
          if (nextStress === zone.stress_index) continue;

          const { error } = await supabase
            .from("zones")
            .update({ stress_index: nextStress })
            .eq("id", zone.id);

          if (!error) {
            setZoneTrends((prev) => ({
              ...prev,
              [zone.id]: nextStress > zone.stress_index ? "up" : "down",
            }));
            setZones((prev) =>
              prev.map((z) =>
                z.id === zone.id ? { ...z, stress_index: nextStress } : z,
              ),
            );
            markHighlight(zone.id);
          }
        }
      } finally {
        inFlightDriftRef.current = false;
      }
    }, 3800);

    const actionTimer = window.setInterval(async () => {
      if (inFlightActionRef.current) return;
      if (eventRef.current?.status !== "live" || !userIdRef.current) return;

      const list = zonesRef.current;
      if (list.length === 0) return;

      inFlightActionRef.current = true;
      try {
        const doTransfer = actionToggleRef.current % 2 === 0;
        actionToggleRef.current += 1;

        const sorted = [...list].sort((a, b) => a.stress_index - b.stress_index);
        const [calmest] = sorted;
        const busiest = sorted.length >= 2 ? sorted.at(-1) : undefined;

        if (doTransfer && calmest && busiest && calmest.id !== busiest.id && calmest.staff_count >= 2) {
          const nextSourceStaff = calmest.staff_count - 1;
          const nextSourceStress = clampStress(calmest.stress_index + 5, 10, 94);
          const nextTargetStaff = busiest.staff_count + 1;
          const nextTargetStress = clampStress(busiest.stress_index - 10, 10, 94);

          const [sRes, tRes] = await Promise.all([
            supabase
              .from("zones")
              .update({ staff_count: nextSourceStaff, stress_index: nextSourceStress })
              .eq("id", calmest.id),
            supabase
              .from("zones")
              .update({ staff_count: nextTargetStaff, stress_index: nextTargetStress })
              .eq("id", busiest.id),
          ]);

          if (!sRes.error && !tRes.error) {
            setZones((prev) =>
              prev.map((z) => {
                if (z.id === calmest.id) {
                  return { ...z, staff_count: nextSourceStaff, stress_index: nextSourceStress };
                }
                if (z.id === busiest.id) {
                  return { ...z, staff_count: nextTargetStaff, stress_index: nextTargetStress };
                }
                return z;
              }),
            );
            setZoneTrends((prev) => ({
              ...prev,
              [calmest.id]: "up",
              [busiest.id]: "down",
            }));
            markHighlight(calmest.id);
            markHighlight(busiest.id);
            triggerReroute(calmest.id, busiest.id, "transfer");

            const { data: logData } = await supabase
              .from("dispatch_logs")
              .insert({
                event_id: eventId,
                zone_id: busiest.id,
                action_type: "STAFF_DISPATCH",
                details: `Auto-Flow moved 1 staff: ${calmest.name} → ${busiest.name}.`,
                recovered_revenue_inr: busiest.stress_index >= 40 ? 500 : 0,
              })
              .select()
              .single();

            if (logData) {
              const row = logData as LogRow;
              setLogs((prev) =>
                prev.some((l) => l.id === row.id) ? prev : [row, ...prev],
              );
            }

            setAutoFlowBanner(`Moved 1 staff: ${calmest.name} → ${busiest.name}`);
          }
        } else {
          const openCount = reportsRef.current.filter((r) => r.status === "open").length;
          const targetZone = busiest ?? calmest;
          if (openCount < 3 && targetZone && userIdRef.current) {
            const sample =
              SIM_PULSE_MESSAGES[Math.floor(Math.random() * SIM_PULSE_MESSAGES.length)] ??
              SIM_PULSE_MESSAGES[0];
            if (sample) {
              const { data: repData } = await supabase
                .from("crowd_reports")
                .insert({
                  event_id: eventId,
                  zone_id: targetZone.id,
                  user_id: userIdRef.current,
                  reporter_name: "Auto-Flow Pulse",
                  report_type: sample.type,
                  note: sample.note,
                  status: "open",
                })
                .select()
                .single();

              if (repData) {
                const row = repData as CrowdReport;
                setReports((prev) =>
                  prev.some((r) => r.id === row.id) ? prev : [row, ...prev],
                );
                setAutoFlowBanner(`New pulse check at ${targetZone.name}`);
                if (row.report_type === "queue_packed" || row.report_type === "gate_issue") {
                  playSurgePing();
                }
              }
            }
          }
        }
      } finally {
        inFlightActionRef.current = false;
      }
    }, 13500);

    return () => {
      window.clearInterval(driftTimer);
      window.clearInterval(actionTimer);
    };
  }, [autoFlowEnabled, currentUserId, userRole, event?.status, eventId]);

  const requireSession = async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setIsAuthenticated(false);
      setErrorMsg("Sign in required to create or edit events.");
      return null;
    }
    return data.session;
  };

  const kpis = useMemo(() => {
    const totalStaff = zones.reduce((s, z) => s + Number(z.staff_count || 0), 0);
    const avgStress =
      zones.length > 0
        ? zones.reduce((s, z) => s + Number(z.stress_index || 0), 0) / zones.length
        : 0;
    const recovered = logs.reduce(
      (s, l) => s + Number(l.recovered_revenue_inr || 0),
      0,
    );
    return { totalStaff, avgStress, recovered };
  }, [zones, logs]);

  const zoneNames = useMemo(
    () => new Map(zones.map((z) => [z.id, z.name])),
    [zones],
  );

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === "open").length,
    [reports],
  );

  const recommendedActions = useMemo<RecommendedAction[]>(() => {
    if (!event || event.status === "ended" || zones.length === 0) return [];
    const sorted = [...zones].sort((a, b) => a.stress_index - b.stress_index);
    const [calmest] = sorted;
    const busiest = sorted.at(-1);
    if (!busiest || busiest.stress_index < 45) return [];

    const actions: RecommendedAction[] = [];
    if (calmest && calmest.id !== busiest.id && calmest.staff_count >= 2) {
      actions.push({
        id: `transfer-${calmest.id}-${busiest.id}`,
        kind: "transfer",
        title: `Move 1 staff to ${busiest.name}`,
        detail: `Pull from ${calmest.name} (${calmest.stress_index}% load) to ease ${busiest.stress_index}% load.`,
        targetZoneId: busiest.id,
        sourceZoneId: calmest.id,
      });
    }
    actions.push({
      id: `voucher-${busiest.id}`,
      kind: "voucher",
      title: `Send Voucher to calm ${busiest.name}`,
      detail: `Divert peak traffic away from ${busiest.name} (${busiest.stress_index}% load).`,
      targetZoneId: busiest.id,
    });

    return actions.filter((a) => !dismissedRecIds.includes(a.id)).slice(0, 2);
  }, [event, zones, dismissedRecIds]);

  const isEnded = event?.status === "ended";
  const isOrganizer = userRole === "organizer";
  const canAutoFlow = Boolean(event?.status === "live" && isOrganizer && currentUserId);

  const handleCopyCode = async () => {
    if (!event) return;
    try {
      await navigator.clipboard.writeText(event.volunteer_join_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleStatusChange = async (next: EventStatus) => {
    if (!event || event.status === next) return;
    if (event.status === "ended") {
      setErrorMsg("Ended events cannot be reopened.");
      return;
    }
    if (!(await requireSession())) return;

    setErrorMsg(null);
    setBusyId("status");
    const { error } = await supabase
      .from("events")
      .update({ status: next })
      .eq("id", event.id);

    if (error) {
      setErrorMsg(error.message);
    } else {
      setEvent({ ...event, status: next });
      if (next === "ended") setAutoFlowEnabled(false);
    }
    setBusyId(null);
  };

  const handleEndEvent = async () => {
    if (!event) return;
    if (event.status === "ended") {
      setErrorMsg("Ended events cannot be reopened.");
      return;
    }
    if (!(await requireSession())) return;
    const confirmed = window.confirm(
      `End "${event.title}"? Once ended, the event is permanently locked and cannot be reopened.`,
    );
    if (!confirmed) return;

    setErrorMsg(null);
    setBusyId("end-event");
    const { error } = await supabase
      .from("events")
      .update({ status: "ended" })
      .eq("id", event.id);

    if (error) {
      setErrorMsg(error.message);
    } else {
      setEvent({ ...event, status: "ended" });
      setAutoFlowEnabled(false);
      setShowAddZone(false);
    }
    setBusyId(null);
  };

  const handleDeleteEvent = async () => {
    if (!event) return;
    if (event.status === "live") {
      setErrorMsg("Live events cannot be deleted — end the event first.");
      return;
    }
    if (!(await requireSession())) return;
    const confirmed = window.confirm(
      `Delete "${event.title}" permanently? This removes its zones, logs, and attendee activity.`,
    );
    if (!confirmed) return;

    setErrorMsg(null);
    setBusyId("delete-event");
    const { error } = await deleteEventWithDependents(event.id);
    setBusyId(null);

    if (error) {
      setErrorMsg(error);
      return;
    }

    await navigate({ to: "/events", replace: true });
  };

  const pushLog = async (
    zoneId: string | null,
    actionType: "STAFF_DISPATCH" | "FLASH_VOUCHER",
    details: string,
    recoveredInr: number,
  ) => {
    const { data, error } = await supabase
      .from("dispatch_logs")
      .insert({
        event_id: eventId,
        zone_id: zoneId,
        action_type: actionType,
        details,
        recovered_revenue_inr: recoveredInr,
      })
      .select()
      .single();

    if (error) {
      setErrorMsg(error.message);
      return;
    }
    if (data) {
      const row = data as LogRow;
      setLogs((prev) =>
        prev.some((l) => l.id === row.id) ? prev : [row, ...prev],
      );
    }
  };

  const handleAdjustStaff = async (zone: ZoneRow, delta: number) => {
    if (isEnded) return;
    const nextStaff = Math.max(0, zone.staff_count + delta);
    if (nextStaff === zone.staff_count) return;
    if (!(await requireSession())) return;

    playDispatchTick();
    setErrorMsg(null);
    setBusyId(zone.id);
    const nextStress = clampStress(zone.stress_index - delta * 8);

    const { error } = await supabase
      .from("zones")
      .update({ staff_count: nextStaff, stress_index: nextStress })
      .eq("id", zone.id);

    if (error) {
      setErrorMsg(error.message);
      setBusyId(null);
      return;
    }

    setZones((prev) =>
      prev.map((z) =>
        z.id === zone.id
          ? { ...z, staff_count: nextStaff, stress_index: nextStress }
          : z,
      ),
    );
    setZoneTrends((prev) => ({
      ...prev,
      [zone.id]: nextStress > zone.stress_index ? "up" : "down",
    }));

    const estRecovery = delta > 0 && zone.stress_index >= 40 ? 400 : 0;
    await pushLog(
      zone.id,
      "STAFF_DISPATCH",
      `${delta > 0 ? "Added" : "Released"} ${Math.abs(delta)} staff at ${zone.name} (${zone.staff_count} -> ${nextStaff}).`,
      estRecovery,
    );
    setBusyId(null);
  };

  const handleSendVoucher = async (zone: ZoneRow) => {
    if (isEnded) return;
    if (!(await requireSession())) return;
    playDispatchTick();
    setErrorMsg(null);
    setBusyId(zone.id);
    const nextStress = clampStress(zone.stress_index - 14);

    const { error } = await supabase
      .from("zones")
      .update({ stress_index: nextStress })
      .eq("id", zone.id);

    if (error) {
      setErrorMsg(error.message);
      setBusyId(null);
      return;
    }

    setZones((prev) =>
      prev.map((z) =>
        z.id === zone.id ? { ...z, stress_index: nextStress } : z,
      ),
    );
    setZoneTrends((prev) => ({ ...prev, [zone.id]: "down" }));

    const sorted = [...zones].sort((a, b) => a.stress_index - b.stress_index);
    const [calmest] = sorted;
    if (calmest && calmest.id !== zone.id) {
      triggerReroute(zone.id, calmest.id, "voucher");
    }

    await pushLog(
      zone.id,
      "FLASH_VOUCHER",
      `Sent voucher diversion from ${zone.name} (est. demo recovery).`,
      1200,
    );
    setBusyId(null);
  };

  const executeTransfer = async (sourceId: string, targetId: string) => {
    if (isEnded) return;
    const source = zones.find((z) => z.id === sourceId);
    const target = zones.find((z) => z.id === targetId);
    if (!source || !target || source.id === target.id) return;
    if (source.staff_count < 1) {
      setErrorMsg(`${source.name} has no staff left to transfer.`);
      return;
    }
    if (!(await requireSession())) return;

    playDispatchTick();
    setErrorMsg(null);
    setBusyId("transfer");
    const nextSourceStaff = source.staff_count - 1;
    const nextSourceStress = clampStress(source.stress_index + 6);
    const nextTargetStaff = target.staff_count + 1;
    const nextTargetStress = clampStress(target.stress_index - 9);

    const [sRes, tRes] = await Promise.all([
      supabase
        .from("zones")
        .update({ staff_count: nextSourceStaff, stress_index: nextSourceStress })
        .eq("id", source.id),
      supabase
        .from("zones")
        .update({ staff_count: nextTargetStaff, stress_index: nextTargetStress })
        .eq("id", target.id),
    ]);

    if (sRes.error || tRes.error) {
      setErrorMsg(sRes.error?.message ?? tRes.error?.message ?? "Transfer failed.");
      setBusyId(null);
      return;
    }

    setZones((prev) =>
      prev.map((z) => {
        if (z.id === source.id) {
          return { ...z, staff_count: nextSourceStaff, stress_index: nextSourceStress };
        }
        if (z.id === target.id) {
          return { ...z, staff_count: nextTargetStaff, stress_index: nextTargetStress };
        }
        return z;
      }),
    );
    setZoneTrends((prev) => ({
      ...prev,
      [source.id]: "up",
      [target.id]: "down",
    }));
    triggerReroute(source.id, target.id, "transfer");

    const estRecovery = target.stress_index >= 40 ? 500 : 0;
    await pushLog(
      target.id,
      "STAFF_DISPATCH",
      `Transferred 1 staff: ${source.name} → ${target.name}.`,
      estRecovery,
    );
    setAutoFlowBanner(`Moved 1 staff: ${source.name} → ${target.name}`);
    setBusyId(null);
  };

  const handleTransfer = async () => {
    await executeTransfer(fromZoneId, toZoneId);
  };

  const handleApplyRecommendation = async (rec: RecommendedAction) => {
    if (rec.kind === "voucher") {
      const target = zones.find((z) => z.id === rec.targetZoneId);
      if (target) await handleSendVoucher(target);
    } else if (rec.sourceZoneId) {
      await executeTransfer(rec.sourceZoneId, rec.targetZoneId);
    }
    setDismissedRecIds((prev) => (prev.includes(rec.id) ? prev : [...prev, rec.id]));
  };

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEnded) return;
    const baseName = newZoneName.trim();
    const customLabel = newCustomLabel.trim();

    if (newZoneType === "custom" && !customLabel) {
      setErrorMsg("Enter a custom destination label before adding this zone.");
      return;
    }

    const finalName =
      newZoneType === "custom"
        ? baseName
          ? baseName.toLowerCase().includes(customLabel.toLowerCase())
            ? baseName
            : `${baseName} (${customLabel})`
          : customLabel
        : baseName;

    if (!finalName) {
      setErrorMsg("Enter a zone name before adding this zone.");
      return;
    }

    if (!(await requireSession())) return;
    setErrorMsg(null);
    setBusyId("add-zone");

    const dbZoneType: DbZoneType = newZoneType === "custom" ? "expo" : newZoneType;

    const { data, error } = await supabase
      .from("zones")
      .insert({
        event_id: eventId,
        name: finalName,
        zone_type: dbZoneType,
        staff_count: Math.max(0, Number(newZoneStaff) || 0),
        stress_index: 25,
      })
      .select()
      .single();

    if (error || !data) {
      setErrorMsg(error?.message ?? "Could not add zone.");
    } else {
      const row = data as ZoneRow;
      setZones((prev) =>
        prev.some((z) => z.id === row.id)
          ? prev
          : [...prev, row].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNewZoneName("");
      setNewCustomLabel("");
      setNewZoneType("expo");
      setNewZoneStaff("3");
      setShowAddZone(false);
    }
    setBusyId(null);
  };

  const handleReportStatus = async (report: CrowdReport, nextStatus: CrowdReportStatus) => {
    if (!(await requireSession())) return;
    playDispatchTick();
    setErrorMsg(null);
    setBusyId(`report-${report.id}`);
    const { error } = await supabase
      .from("crowd_reports")
      .update({ status: nextStatus })
      .eq("id", report.id);

    if (error) {
      setErrorMsg(error.message);
      setBusyId(null);
      return;
    }

    setReports((prev) =>
      prev.map((r) => (r.id === report.id ? { ...r, status: nextStatus } : r)),
    );

    if (event?.status === "live") {
      const targetZone = zones.find((z) => z.id === report.zone_id);
      if (targetZone) {
        const drop = nextStatus === "resolved" ? 8 : 4;
        const nextStress = clampStress(targetZone.stress_index - drop, 10, 94);
        if (nextStress !== targetZone.stress_index) {
          const { error: zErr } = await supabase
            .from("zones")
            .update({ stress_index: nextStress })
            .eq("id", targetZone.id);
          if (!zErr) {
            setZones((prev) =>
              prev.map((z) =>
                z.id === targetZone.id ? { ...z, stress_index: nextStress } : z,
              ),
            );
            setZoneTrends((prev) => ({ ...prev, [targetZone.id]: "down" }));
          }
        }
      }
    }

    setBusyId(null);
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEnded) return;
    const trimmed = broadcastMsg.trim();
    if (!trimmed) return;

    const session = await requireSession();
    if (!session) return;

    playDispatchTick();
    setErrorMsg(null);
    setBusyId("broadcast");
    const { data, error } = await supabase
      .from("event_announcements")
      .insert({
        event_id: eventId,
        created_by: session.user.id,
        message: trimmed.slice(0, 280),
        severity: broadcastSeverity,
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      setErrorMsg(error.message);
    } else if (data) {
      const row = data as EventAnnouncement;
      setAnnouncements((prev) =>
        prev.some((a) => a.id === row.id) ? prev : [row, ...prev],
      );
      setBroadcastMsg("");
      setBroadcastSeverity("info");
    }
    setBusyId(null);
  };

  const handleUnpinAnnouncement = async (announcementId: string) => {
    if (!(await requireSession())) return;
    setErrorMsg(null);
    setBusyId(`unpin-${announcementId}`);
    const { error } = await supabase
      .from("event_announcements")
      .update({ is_active: false })
      .eq("id", announcementId);

    if (error) {
      setErrorMsg(error.message);
    } else {
      setAnnouncements((prev) => prev.filter((a) => a.id !== announcementId));
    }
    setBusyId(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-transparent text-white p-10 flex items-center justify-center">
        <p className="text-sm font-mono text-zinc-400">Loading event command center...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-transparent text-white p-10 flex flex-col items-center justify-center gap-4">
        <p className="text-lg font-semibold">Event not found</p>
        {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
        <a
          href="/events"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#8B5CF6] text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Events Hub
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent text-white p-5 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header (Frosted Tactical Glass) */}
        <header className="bg-[#12131A]/75 border border-white/10 backdrop-blur-xl rounded-2xl p-5 space-y-4 shadow-2xl shadow-black/30">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <a
                href="/events"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Events Hub
              </a>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight">{event.title}</h1>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-xs font-mono text-emerald-400 hover:bg-emerald-500/20 transition"
                >
                  <Radio className="w-3 h-3" />
                  CODE: {event.volunteer_join_code}
                  {copied ? <CheckCircle2 className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-mono ${
                    liveSync
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                      : "border-white/10 bg-white/5 text-zinc-400"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      liveSync ? "bg-emerald-400 animate-pulse" : "bg-zinc-500"
                    }`}
                  />
                  {liveSync ? "Realtime Live" : "Connecting"}
                </span>
              </div>
              <p className="text-xs text-zinc-400">{event.venue}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playDispatchTick();
                  setPaletteOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-mono text-zinc-300 transition"
                title="Open Ops Command Palette"
              >
                <Search className="w-3.5 h-3.5 text-[#C4B5FD]" />
                <span className="hidden sm:inline">⌘K</span>
              </button>

              <button
                type="button"
                onClick={handleToggleSound}
                aria-label={soundOn ? "Mute sound effects" : "Enable sound effects"}
                title={soundOn ? "Sound FX: On" : "Sound FX: Muted"}
                className={`inline-flex items-center justify-center p-2 rounded-lg border transition ${
                  soundOn
                    ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
                    : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                }`}
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>

              {canAutoFlow && (
                <button
                  type="button"
                  onClick={() => setAutoFlowEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-mono transition ${
                    autoFlowEnabled
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                      : "border-white/10 bg-white/5 text-zinc-300 hover:border-zinc-500"
                  }`}
                >
                  {autoFlowEnabled ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Auto-Flow: Active
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" /> Auto-Flow: Paused
                    </>
                  )}
                </button>
              )}

              {isEnded ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-500/40 bg-zinc-500/15 text-xs font-mono uppercase text-zinc-200 select-none">
                  <Lock className="w-3.5 h-3.5 text-zinc-400" /> Ended — Locked
                </span>
              ) : (
                <>
                  <div className="inline-flex rounded-lg border border-white/10 bg-black/30 p-0.5">
                    {(["upcoming", "live"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={busyId === "status" || busyId === "end-event"}
                        onClick={() => handleStatusChange(st)}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono uppercase transition ${
                          event.status === st
                            ? "bg-[#8B5CF6] text-white"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busyId === "end-event" || busyId === "status"}
                    onClick={handleEndEvent}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 disabled:opacity-50 text-xs font-medium text-red-300 transition"
                  >
                    {busyId === "end-event" ? "Ending..." : "End Event"}
                  </button>
                </>
              )}

              <a
                href={`/attendee/${event.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/5 hover:border-emerald-500/50 text-xs font-medium text-emerald-300 transition"
              >
                <Users className="w-3.5 h-3.5" /> Attendee View
              </a>
              <a
                href={`/events/${event.id}/report`}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/10 bg-white/5 hover:border-[#8B5CF6] text-xs font-medium text-zinc-100 transition"
              >
                <FileBarChart className="w-4 h-4 text-[#8B5CF6]" /> View Review Report
              </a>

              {isOrganizer && (
                <button
                  type="button"
                  disabled={event.status === "live" || busyId === "delete-event"}
                  onClick={handleDeleteEvent}
                  title={
                    event.status === "live"
                      ? "Live events cannot be deleted — end the event first"
                      : "Delete event"
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {busyId === "delete-event" ? "Deleting..." : "Delete"}
                </button>
              )}

              <AuthControls />
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-black/30 border border-white/10 rounded-xl p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-400">
                <Users className="w-3.5 h-3.5 text-[#8B5CF6]" /> Expected Attendance
              </p>
              <p className="text-2xl font-semibold mt-1">
                <RollingNumber value={Number(event.expected_attendance || 0).toLocaleString("en-IN")} />
              </p>
            </div>
            <div className="bg-black/30 border border-white/10 rounded-xl p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-400">
                <Users className="w-3.5 h-3.5 text-emerald-400" /> Assigned Staff
              </p>
              <p className="text-2xl font-semibold mt-1">
                <RollingNumber value={kpis.totalStaff} />
              </p>
            </div>
            <div className="bg-black/30 border border-white/10 rounded-xl p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-400">
                <Activity className="w-3.5 h-3.5 text-amber-400" /> Avg Stress Index
              </p>
              <p className="text-2xl font-semibold mt-1">
                <RollingNumber value={Math.round(kpis.avgStress)} suffix="%" />
              </p>
            </div>
            <div className="bg-black/30 border border-white/10 rounded-xl p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-400">
                <IndianRupee className="w-3.5 h-3.5 text-emerald-400" /> Recovered Revenue
              </p>
              <p className="text-2xl font-semibold text-emerald-400 mt-1">
                <RollingNumber value={kpis.recovered.toLocaleString("en-IN")} prefix="₹" />
              </p>
            </div>
          </div>
        </header>

        {/* Centerpiece Living Crowd Flow Map */}
        <CrowdFlowMap
          zones={zones}
          mode="organizer"
          activeZoneId={selectedZoneId}
          rerouteBurst={rerouteBurst}
          onSelectZone={handleJumpToZone}
        />

        <AnimatePresence initial={false}>
          {autoFlowBanner && !isEnded && (
            <motion.div
              key={autoFlowBanner}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 backdrop-blur-md px-3.5 py-2.5 text-xs text-emerald-200"
            >
              <span className="inline-flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {autoFlowBanner}
              </span>
              <button
                type="button"
                onClick={() => setAutoFlowBanner(null)}
                className="text-[11px] font-mono text-emerald-300 hover:text-white"
              >
                Dismiss
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {isEnded && (
          <div className="flex items-center gap-2 rounded-xl border border-zinc-500/30 bg-zinc-500/10 backdrop-blur-md p-3 text-xs text-zinc-300">
            <Lock className="w-4 h-4 shrink-0 text-zinc-400" />
            <span>
              This event has ended and is permanently locked (read-only). You can still view the
              Review Report, preview Attendee View, or delete the event.
            </span>
          </div>
        )}

        {isAuthenticated === false && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 backdrop-blur-md p-3 text-xs text-amber-200">
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Sign in required to create or edit events.
            </span>
            <a
              href="/login"
              className="px-3 py-1 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-medium transition"
            >
              Login
            </a>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 backdrop-blur-md p-3 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Live Recommended Actions Strip */}
        <AnimatePresence initial={false}>
          {recommendedActions.length > 0 && (
            <motion.section
              layout
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {recommendedActions.map((rec) => (
                  <motion.div
                    key={rec.id}
                    layout
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.22 }}
                    className={`rounded-xl border backdrop-blur-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      rec.kind === "voucher"
                        ? "bg-blue-500/10 border-blue-500/30"
                        : "bg-[#12131A]/75 border-[#8B5CF6]/40"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <p
                        className={`text-[10px] font-mono uppercase flex items-center gap-1.5 ${
                          rec.kind === "voucher" ? "text-blue-300" : "text-[#C4B5FD]"
                        }`}
                      >
                        <Sparkles className="w-3 h-3" /> Recommended Action
                      </p>
                      <p className="text-sm font-medium text-white">{rec.title}</p>
                      <p className="text-xs text-zinc-300">{rec.detail}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => handleApplyRecommendation(rec)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 transition ${
                          rec.kind === "voucher"
                            ? "bg-blue-600 hover:bg-blue-500 text-white border border-blue-400/30"
                            : "bg-[#8B5CF6] hover:bg-[#7C3AED] text-white"
                        }`}
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDismissedRecIds((prev) =>
                            prev.includes(rec.id) ? prev : [...prev, rec.id],
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-black/30 text-xs text-zinc-400 hover:text-white transition"
                      >
                        Dismiss
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.section>
          )}
        </AnimatePresence>

        <main className="grid grid-cols-1 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-6">
          {/* Left: Broadcast, Zones & Staff Reallocation */}
          <section className="space-y-4">
            {/* #10 Broadcast to Attendees */}
            <div className="bg-[#12131A]/75 border border-white/10 backdrop-blur-xl rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-mono uppercase tracking-widest text-zinc-300 flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#8B5CF6]" /> Broadcast to Attendees
                </h2>
                <span className="text-[11px] font-mono text-zinc-500">
                  {announcements.length} active
                </span>
              </div>

              {!isEnded && (
                <form onSubmit={handlePublishAnnouncement} className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      ref={broadcastInputRef}
                      rows={2}
                      maxLength={280}
                      value={broadcastMsg}
                      onChange={(e) => setBroadcastMsg(e.target.value)}
                      placeholder="Send a live pinned banner to all attendees (max 280 chars)..."
                      className="flex-1 bg-black/35 border border-white/10 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                    />
                    <select
                      value={broadcastSeverity}
                      onChange={(e) =>
                        setBroadcastSeverity(e.target.value as AnnouncementSeverity)
                      }
                      className="sm:w-44 h-fit bg-black/35 border border-white/10 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                    >
                      <option value="info">Info (Mandatory)</option>
                      <option value="warning">Warning</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-zinc-500">
                      {broadcastMsg.length}/280 chars
                      {broadcastSeverity === "info" ? " · Attendees cannot dismiss Info banners" : ""}
                    </span>
                    <button
                      type="submit"
                      disabled={busyId === "broadcast" || !broadcastMsg.trim()}
                      className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-50 text-xs font-medium transition shrink-0"
                    >
                      {busyId === "broadcast" ? "Saving..." : "Save & Broadcast"}
                    </button>
                  </div>
                </form>
              )}

              {announcements.length > 0 ? (
                <div className="space-y-2">
                  {announcements.map((item) => {
                    const meta = SEVERITY_META[item.severity] ?? SEVERITY_META.info;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-lg border px-3 py-2.5 flex items-start justify-between gap-3 ${meta.card}`}
                      >
                        <div className="space-y-1 min-w-0">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[10px] font-mono uppercase ${meta.badge}`}
                          >
                            {meta.label}
                          </span>
                          <p className="text-xs text-white">{item.message}</p>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === `unpin-${item.id}`}
                          onClick={() => handleUnpinAnnouncement(item.id)}
                          className="shrink-0 px-2.5 py-1 rounded-md border border-white/15 bg-black/35 hover:border-zinc-400 text-[11px] text-zinc-300 transition"
                        >
                          Unpin
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">No active banners pinned right now.</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-mono uppercase tracking-widest text-zinc-300">
                Live Zones ({zones.length})
              </h2>
              <button
                type="button"
                disabled={isEnded}
                onClick={() => setShowAddZone((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-[#12131A]/75 backdrop-blur-xl hover:border-white/25 disabled:opacity-40 disabled:cursor-not-allowed text-xs text-zinc-200 transition"
              >
                <Plus className="w-3.5 h-3.5" /> Add Zone
              </button>
            </div>

            {showAddZone && !isEnded && (
              <form
                onSubmit={handleAddZone}
                className="bg-[#12131A]/75 border border-white/10 backdrop-blur-xl rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono uppercase text-zinc-500 mr-1">
                    Presets:
                  </span>
                  {ZONE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setNewZoneName(preset.label);
                        setNewZoneType(preset.zone_type);
                        setNewCustomLabel("");
                        setNewZoneStaff(preset.staff);
                      }}
                      className="px-2.5 py-1 rounded-full border border-white/10 bg-black/35 hover:border-[#8B5CF6]/60 text-[11px] text-zinc-300 hover:text-white transition"
                    >
                      + {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setNewZoneType("custom");
                      setNewZoneName("");
                    }}
                    className="px-2.5 py-1 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 hover:bg-[#8B5CF6]/20 text-[11px] text-[#C4B5FD] transition"
                  >
                    + Custom Destination
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_90px_auto] gap-2.5">
                  <input
                    type="text"
                    required={newZoneType !== "custom"}
                    value={newZoneName}
                    onChange={(e) => setNewZoneName(e.target.value)}
                    placeholder={
                      newZoneType === "custom"
                        ? "Optional area name (e.g. North Wing)"
                        : "Zone name"
                    }
                    className="bg-black/35 border border-white/10 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                  />
                  <select
                    value={newZoneType}
                    onChange={(e) => setNewZoneType(e.target.value as ZoneType)}
                    className="bg-black/35 border border-white/10 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                  >
                    <option value="gate">Entry Gate</option>
                    <option value="food">Food Court</option>
                    <option value="stage">Stage</option>
                    <option value="helpdesk">Help Desk</option>
                    <option value="expo">Expo</option>
                    <option value="merch">Merch</option>
                    <option value="custom">Custom</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={newZoneStaff}
                    onChange={(e) => setNewZoneStaff(e.target.value)}
                    className="bg-black/35 border border-white/10 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                  />
                  <button
                    type="submit"
                    disabled={busyId === "add-zone"}
                    className="px-3.5 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-medium transition"
                  >
                    Save
                  </button>
                </div>

                {newZoneType === "custom" && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-[#C4B5FD]">
                      Custom Destination Label *
                    </label>
                    <input
                      type="text"
                      required
                      value={newCustomLabel}
                      onChange={(e) => setNewCustomLabel(e.target.value)}
                      placeholder="e.g. VIP Lounge, Parking Gate B, Workshop Room 3, Medical Tent"
                      className="w-full bg-black/35 border border-[#8B5CF6]/40 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                    />
                  </div>
                )}
              </form>
            )}

            {zones.length >= 2 && (
              <div className="bg-[#12131A]/75 border border-white/10 backdrop-blur-xl rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 shrink-0">
                  <ArrowRightLeft className="w-3.5 h-3.5 text-[#8B5CF6]" /> TRANSFER 1:
                </span>
                <select
                  disabled={isEnded}
                  value={fromZoneId}
                  onChange={(e) => setFromZoneId(e.target.value)}
                  className="flex-1 bg-black/35 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs disabled:opacity-50"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.staff_count} staff)
                    </option>
                  ))}
                </select>
                <span className="text-xs text-zinc-500 text-center">to</span>
                <select
                  disabled={isEnded}
                  value={toZoneId}
                  onChange={(e) => setToZoneId(e.target.value)}
                  className="flex-1 bg-black/35 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs disabled:opacity-50"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.staff_count} staff)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isEnded || busyId === "transfer" || fromZoneId === toZoneId}
                  onClick={handleTransfer}
                  className="px-3.5 py-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition shrink-0"
                >
                  Move Staff
                </button>
              </div>
            )}

            {zones.length === 0 ? (
              <div className="bg-[#12131A]/75 border border-white/10 backdrop-blur-xl rounded-2xl p-8 text-center text-sm text-zinc-400">
                No zones configured yet. Click <strong>Add Zone</strong> above to start tracking staff.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {zones.map((z) => {
                  const tone = stressTone(z.stress_index);
                  const trend = zoneTrends[z.id];
                  const isHighlighted = Boolean(highlightedZones[z.id]);
                  return (
                    <motion.div
                      key={z.id}
                      layout
                      transition={{ type: "spring", stiffness: 280, damping: 30 }}
                    >
                      <SpotlightCard
                        id={`zone-card-${z.id}`}
                        className={`bg-[#12131A]/75 border backdrop-blur-xl rounded-2xl p-4 space-y-4 transition-colors duration-700 ${
                          isHighlighted
                            ? "border-emerald-400/70 ring-1 ring-emerald-400/30"
                            : "border-white/10"
                        }`}
                      >
                        <div className="relative z-10 flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-mono uppercase text-zinc-400">
                              {z.zone_type}
                            </p>
                            <h3 className="text-base font-semibold">{z.name}</h3>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${tone.badge}`}
                          >
                            {trend === "up" && <ArrowUp className="w-2.5 h-2.5" />}
                            {trend === "down" && <ArrowDown className="w-2.5 h-2.5" />}
                            {tone.label}{" "}
                            <RollingNumber value={z.stress_index} prefix="(" suffix="%)" />
                          </span>
                        </div>

                        <div className="relative z-10 h-2 rounded-full bg-black/45 overflow-hidden">
                          <motion.div
                            className={`h-full transition-colors duration-500 ${tone.bar}`}
                            initial={false}
                            animate={{ width: `${Math.min(100, Math.max(0, z.stress_index))}%` }}
                            transition={{ type: "spring", stiffness: 120, damping: 22 }}
                          />
                        </div>

                        <div className="relative z-10 flex items-center justify-between gap-2 pt-1">
                          <div className="inline-flex items-center gap-2 bg-black/40 border border-white/10 rounded-lg px-2 py-1">
                            <button
                              type="button"
                              disabled={isEnded || busyId === z.id || z.staff_count === 0}
                              onClick={() => handleAdjustStaff(z, -1)}
                              aria-label={`Remove staff from ${z.name}`}
                              className="p-1 rounded hover:bg-white/10 disabled:opacity-40"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-mono w-16 text-center">
                              <RollingNumber value={z.staff_count} /> staff
                            </span>
                            <button
                              type="button"
                              disabled={isEnded || busyId === z.id}
                              onClick={() => handleAdjustStaff(z, 1)}
                              aria-label={`Add staff to ${z.name}`}
                              className="p-1 rounded hover:bg-white/10 disabled:opacity-40"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={isEnded || busyId === z.id}
                            onClick={() => handleSendVoucher(z)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-400/30 bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition"
                          >
                            <Ticket className="w-3.5 h-3.5" /> Send Voucher
                          </button>
                        </div>
                      </SpotlightCard>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right: Pulse Checks + Dispatch Audit Log */}
          <aside className="space-y-4">
            {/* #8 Live Attendee Pulse Checks */}
            <div className="bg-[#12131A]/75 border border-white/10 backdrop-blur-xl rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-mono uppercase tracking-widest text-zinc-300 flex items-center gap-2">
                  <MessageSquareWarning className="w-4 h-4 text-amber-400" /> Pulse Checks
                </h2>
                <span className="px-2 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/15 text-[10px] font-mono text-amber-300">
                  {openReportsCount} open
                </span>
              </div>

              <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                {reports.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-4 text-center">
                    No attendee pulse checks yet. Reports from /attendee appear live here.
                  </p>
                ) : (
                  <AnimatePresence initial={false}>
                    {reports.map((rep) => {
                      const meta = REPORT_TYPE_META[rep.report_type];
                      const zoneName = zoneNames.get(rep.zone_id) ?? "Zone";
                      return (
                        <motion.div
                          key={rep.id}
                          layout
                          initial={{ opacity: 0, x: 12 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -12 }}
                          transition={{ duration: 0.22 }}
                          className="bg-black/35 border border-white/10 rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                            <span className="text-[10px] font-mono uppercase text-zinc-500">
                              {rep.status}
                            </span>
                          </div>
                          <div className="space-y-0.5">
                            <p className="text-xs font-medium text-white">
                              {zoneName}{" "}
                              <span className="font-normal text-zinc-400">
                                · {rep.reporter_name || "Attendee"}
                              </span>
                            </p>
                            {rep.note && <p className="text-xs text-zinc-300">{rep.note}</p>}
                            <p className="text-[10px] font-mono text-zinc-500">
                              {new Date(rep.created_at).toLocaleTimeString()}
                            </p>
                          </div>

                          {rep.status !== "resolved" && (
                            <div className="flex gap-1.5 pt-0.5">
                              {rep.status === "open" && (
                                <button
                                  type="button"
                                  disabled={busyId === `report-${rep.id}`}
                                  onClick={() => handleReportStatus(rep, "acknowledged")}
                                  className="px-2.5 py-1 rounded border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-[10px] font-mono uppercase text-amber-300 transition"
                                >
                                  Acknowledge
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busyId === `report-${rep.id}`}
                                onClick={() => handleReportStatus(rep, "resolved")}
                                className="px-2.5 py-1 rounded border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-[10px] font-mono uppercase text-emerald-300 transition"
                              >
                                Resolve
                              </button>
                            </div>
                          )}
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                )}
              </div>
            </div>

            {/* Dispatch Audit Log */}
            <div className="bg-[#12131A]/75 border border-white/10 backdrop-blur-xl rounded-2xl p-4 space-y-3 h-fit">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-mono uppercase tracking-widest text-zinc-300">
                  Ops Audit Log
                </h2>
                <span className="text-xs font-mono text-zinc-500">{logs.length} events</span>
              </div>
              <p className="text-[11px] text-zinc-500">
                Revenue figures on dispatches and vouchers use estimated demo values for testing reports.
              </p>
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {logs.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-6 text-center">
                    No dispatches yet. Adjust zone staff or send a voucher to log an action.
                  </p>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className="bg-black/35 border border-white/10 rounded-xl p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                            log.action_type === "FLASH_VOUCHER"
                              ? "border-blue-500/40 bg-blue-500/15 text-blue-300"
                              : "border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#C4B5FD]"
                          }`}
                        >
                          {log.action_type === "FLASH_VOUCHER" ? "VOUCHER" : log.action_type}
                        </span>
                        {Number(log.recovered_revenue_inr) > 0 && (
                          <span className="text-[11px] font-mono text-emerald-400">
                            +₹{Number(log.recovered_revenue_inr).toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-300">
                        {log.details ??
                          (log.zone_id ? zoneNames.get(log.zone_id) ?? "Zone update" : "Ops update")}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-500">
                        {new Date(log.created_at).toLocaleTimeString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        </main>
      </div>

      {/* Ephemeral incoming vibe bubbles from attendees (zero DB writes) */}
      <LiveVibeStream eventId={eventId} mode="organizer" showDock={false} />

      {/* Ctrl+K / Cmd+K Ops Command Palette */}
      <OpsCommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        zones={zones}
        autoFlowActive={autoFlowEnabled}
        canAutoFlow={canAutoFlow}
        soundOn={soundOn}
        onJumpToZone={handleJumpToZone}
        onToggleAutoFlow={() => setAutoFlowEnabled((v) => !v)}
        onFocusBroadcast={() => {
          broadcastInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          window.setTimeout(() => broadcastInputRef.current?.focus(), 250);
        }}
        onOpenReport={() => void navigate({ to: "/events/$id/report", params: { id: event.id } })}
        onToggleSound={handleToggleSound}
        onBackToEvents={() => void navigate({ to: "/events" })}
      />
    </div>
  );
}
