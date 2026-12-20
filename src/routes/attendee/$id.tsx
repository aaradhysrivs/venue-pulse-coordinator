import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Compass,
  FileBarChart,
  Megaphone,
  Radio,
  Star,
  Ticket,
  X,
  Zap,
} from "lucide-react";
import { AuthControls } from "@/components/AuthControls";
import { CrowdFlowMap } from "@/components/fx/CrowdFlowMap";
import { HoloVoucherCard } from "@/components/fx/HoloVoucherCard";
import { LiveVibeStream } from "@/components/fx/LiveVibeStream";
import { RollingNumber } from "@/components/fx/RollingNumber";
import { SmartMoveCard } from "@/components/fx/SmartMoveCard";
import {
  makeVoucherClaimCode,
  type AnnouncementSeverity,
  type CrowdReportType,
  type EventAnnouncement,
  type EventFeedback,
  type EventStatus,
  type SavedZone,
  type VoucherClaim,
} from "@/lib/crowdTypes";
import { playVoucherChime } from "@/lib/soundFx";
import { supabase } from "../../lib/supabase";

interface EventInfo {
  id: string;
  title: string;
  venue: string;
  status: EventStatus;
  start_time: string;
  end_time: string | null;
  expected_attendance: number;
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

interface AttendeeMeta {
  fullName: string;
  organization: string | null;
  roleLabel: string;
}

const PULSE_TYPES: CrowdReportType[] = [
  "queue_packed",
  "needs_water_ac",
  "moving_fast",
  "gate_issue",
];

const LIGHT_PULSE_META: Record<CrowdReportType, { label: string; badge: string }> = {
  queue_packed: {
    label: "Queue is packed",
    badge: "border-red-200 bg-red-50/90 text-red-700 hover:bg-red-100",
  },
  needs_water_ac: {
    label: "Needs water / AC",
    badge: "border-amber-200 bg-amber-50/90 text-amber-800 hover:bg-amber-100",
  },
  moving_fast: {
    label: "Moving fast",
    badge: "border-emerald-200 bg-emerald-50/90 text-emerald-700 hover:bg-emerald-100",
  },
  gate_issue: {
    label: "Gate issue",
    badge: "border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100",
  },
};

const LIGHT_SEVERITY_META: Record<
  AnnouncementSeverity,
  { label: string; card: string; badge: string; icon: string }
> = {
  info: {
    label: "Info (Mandatory)",
    card: "border-teal-200/90 bg-teal-50/90 backdrop-blur-xl",
    badge: "border-teal-300 bg-white text-teal-800",
    icon: "text-[#0D9488]",
  },
  warning: {
    label: "Warning",
    card: "border-amber-200/90 bg-amber-50/90 backdrop-blur-xl",
    badge: "border-amber-300 bg-white text-amber-800",
    icon: "text-amber-600",
  },
  urgent: {
    label: "Urgent",
    card: "border-red-200/90 bg-red-50/90 backdrop-blur-xl",
    badge: "border-red-300 bg-white text-red-700",
    icon: "text-red-600",
  },
};

export const Route = createFileRoute("/attendee/$id")({
  component: () => {
    const { id } = Route.useParams();
    return <AttendeeCompanionPage eventId={id} />;
  },
});

function zoneCrowdInfo(stress: number) {
  if (stress >= 71) {
    return {
      statusLabel: "Busy",
      waitEstimate: "~12–20 min (est.)",
      badge: "border-red-200 bg-red-50 text-red-700",
      bar: "bg-red-500",
    };
  }
  if (stress >= 40) {
    return {
      statusLabel: "Moderate queue",
      waitEstimate: "~5–10 min (est.)",
      badge: "border-amber-200 bg-amber-50 text-amber-800",
      bar: "bg-amber-500",
    };
  }
  return {
    statusLabel: "Walk right in",
    waitEstimate: "~1–3 min (est.)",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-700",
    bar: "bg-emerald-500",
  };
}

function readStringArray(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function readAttendeeMeta(
  metadata: Record<string, unknown> | undefined,
  email: string | undefined,
): AttendeeMeta {
  const rawName = metadata?.["full_name"];
  const rawOrg = metadata?.["organization"];
  const rawRole = metadata?.["role"];
  const fullName =
    typeof rawName === "string" && rawName.trim()
      ? rawName.trim()
      : email
        ? email.split("@")[0] ?? "Guest Attendee"
        : "Guest Attendee";
  const organization =
    typeof rawOrg === "string" && rawOrg.trim() ? rawOrg.trim() : null;
  const roleLabel =
    rawRole === "attendee"
      ? "Attendee"
      : email
        ? "Organizer Preview"
        : "Guest Pass";
  return { fullName, organization, roleLabel };
}

function AttendeeCompanionPage({ eventId }: { eventId: string }) {
  const savedZonesKey = `crowdpulse_saved_zones_${eventId}`;
  const claimedVouchersKey = `crowdpulse_claimed_vouchers_${eventId}`;

  const [event, setEvent] = useState<EventInfo | null>(null);
  const [zones, setZones] = useState<ZoneRow[]>([]);
  const [vouchers, setVouchers] = useState<LogRow[]>([]);
  const [announcements, setAnnouncements] = useState<EventAnnouncement[]>([]);
  const [dismissedAnnouncementIds, setDismissedAnnouncementIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [liveSync, setLiveSync] = useState(false);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [attendee, setAttendee] = useState<AttendeeMeta>({
    fullName: "Guest Attendee",
    organization: null,
    roleLabel: "Guest Pass",
  });

  // Saved zones & voucher claims (cloud for signed-in, localStorage for guests)
  const [savedZoneIds, setSavedZoneIds] = useState<string[]>([]);
  const [claimedCodes, setClaimedCodes] = useState<Record<string, string>>({});
  const [zoneFilter, setZoneFilter] = useState<"all" | "saved">("all");
  const [claimingId, setClaimingId] = useState<string | null>(null);

  // Pulse check reporting state
  const [pulseNotes, setPulseNotes] = useState<Record<string, string>>({});
  const [selectedPulseTypes, setSelectedPulseTypes] = useState<Record<string, CrowdReportType>>({});
  const [pulseSavedNotice, setPulseSavedNotice] = useState<Record<string, string>>({});
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [sendingPulseKey, setSendingPulseKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Post-event feedback state
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [hasExistingFeedback, setHasExistingFeedback] = useState(false);
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<string | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const u = data.session?.user;
        setCurrentUserId(u?.id ?? null);
        setAttendee(readAttendeeMeta(u?.user_metadata, u?.email));
      })
      .catch(() => {
        if (active) {
          setCurrentUserId(null);
          setAttendee(readAttendeeMeta(undefined, undefined));
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const u = session?.user;
      setCurrentUserId(u?.id ?? null);
      setAttendee(readAttendeeMeta(u?.user_metadata, u?.email));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load event, zones, vouchers, and active announcements
  useEffect(() => {
    let active = true;
    async function load() {
      setErrorMsg(null);
      const [evRes, zRes, lRes, aRes] = await Promise.all([
        supabase
          .from("events")
          .select("id, title, venue, status, start_time, end_time, expected_attendance")
          .eq("id", eventId)
          .maybeSingle(),
        supabase.from("zones").select("*").eq("event_id", eventId).order("name"),
        supabase
          .from("dispatch_logs")
          .select("*")
          .eq("event_id", eventId)
          .eq("action_type", "FLASH_VOUCHER")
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

      if (evRes.data) setEvent(evRes.data as EventInfo);
      if (zRes.data) setZones(zRes.data as ZoneRow[]);
      if (lRes.data) setVouchers(lRes.data as LogRow[]);
      if (!aRes.error && aRes.data) setAnnouncements(aRes.data as EventAnnouncement[]);
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [eventId]);

  // Load cloud-synced watchlist, voucher claims, and prior feedback (or localStorage fallback)
  useEffect(() => {
    let active = true;

    async function loadUserState() {
      if (!currentUserId) {
        if (!active) return;
        setSavedZoneIds(readStringArray(savedZonesKey));
        const guestClaimIds = readStringArray(claimedVouchersKey);
        const mapped: Record<string, string> = {};
        for (const id of guestClaimIds) {
          mapped[id] = makeVoucherClaimCode(id);
        }
        setClaimedCodes(mapped);
        setHasExistingFeedback(false);
        return;
      }

      const [savedRes, claimsRes, fbRes] = await Promise.all([
        supabase
          .from("attendee_saved_zones")
          .select("zone_id")
          .eq("event_id", eventId)
          .eq("user_id", currentUserId),
        supabase
          .from("voucher_claims")
          .select("dispatch_log_id, claim_code")
          .eq("event_id", eventId)
          .eq("user_id", currentUserId),
        supabase
          .from("event_feedback")
          .select("*")
          .eq("event_id", eventId)
          .eq("user_id", currentUserId)
          .maybeSingle(),
      ]);

      if (!active) return;

      if (!savedRes.error && savedRes.data) {
        setSavedZoneIds(
          (savedRes.data as Array<{ zone_id: string }>).map((row) => row.zone_id),
        );
      }

      if (!claimsRes.error && claimsRes.data) {
        const nextCodes: Record<string, string> = {};
        for (const row of claimsRes.data as Array<{
          dispatch_log_id: string;
          claim_code: string;
        }>) {
          nextCodes[row.dispatch_log_id] = row.claim_code;
        }
        setClaimedCodes(nextCodes);
      }

      if (!fbRes.error && fbRes.data) {
        const fb = fbRes.data as EventFeedback;
        setFeedbackRating(fb.rating);
        setFeedbackComment(fb.comment ?? "");
        setHasExistingFeedback(true);
      } else {
        setHasExistingFeedback(false);
      }
    }

    loadUserState();
    return () => {
      active = false;
    };
  }, [currentUserId, eventId, savedZonesKey, claimedVouchersKey]);

  // Realtime sync for events, zones, vouchers, announcements, saved zones, and claims
  useEffect(() => {
    const channel = supabase
      .channel(`event-attendee-${eventId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "events",
          filter: `id=eq.${eventId}`,
        },
        (payload) => {
          setEvent(payload.new as EventInfo);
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
            setZones((prev) => prev.map((z) => (z.id === row.id ? row : z)));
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
          if (row.action_type !== "FLASH_VOUCHER") return;
          setVouchers((prev) =>
            prev.some((v) => v.id === row.id) ? prev : [row, ...prev],
          );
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
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendee_saved_zones",
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          if (!currentUserId) return;
          if (payload.eventType === "INSERT") {
            const row = payload.new as SavedZone;
            if (row.user_id !== currentUserId) return;
            setSavedZoneIds((prev) =>
              prev.includes(row.zone_id) ? prev : [...prev, row.zone_id],
            );
          } else if (payload.eventType === "DELETE") {
            void supabase
              .from("attendee_saved_zones")
              .select("zone_id")
              .eq("event_id", eventId)
              .eq("user_id", currentUserId)
              .then(({ data, error }) => {
                if (!error && data) {
                  setSavedZoneIds(
                    (data as Array<{ zone_id: string }>).map((r) => r.zone_id),
                  );
                }
              });
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "voucher_claims",
          filter: `event_id=eq.${eventId}`,
        },
        (payload) => {
          if (!currentUserId) return;
          const row = payload.new as VoucherClaim;
          if (row.user_id !== currentUserId) return;
          setClaimedCodes((prev) => ({
            ...prev,
            [row.dispatch_log_id]: row.claim_code,
          }));
        },
      )
      .subscribe((status) => {
        setLiveSync(status === "SUBSCRIBED");
      });

    return () => {
      setLiveSync(false);
      supabase.removeChannel(channel);
    };
  }, [eventId, currentUserId]);

  const toggleSavedZone = async (zoneId: string) => {
    setActionMsg(null);
    const alreadySaved = savedZoneIds.includes(zoneId);

    if (!currentUserId) {
      setSavedZoneIds((prev) => {
        const next = alreadySaved
          ? prev.filter((id) => id !== zoneId)
          : [...prev, zoneId];
        try {
          window.localStorage.setItem(savedZonesKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
      return;
    }

    if (alreadySaved) {
      setSavedZoneIds((prev) => prev.filter((id) => id !== zoneId));
      const { error } = await supabase
        .from("attendee_saved_zones")
        .delete()
        .eq("event_id", eventId)
        .eq("zone_id", zoneId)
        .eq("user_id", currentUserId);
      if (error) {
        setSavedZoneIds((prev) => (prev.includes(zoneId) ? prev : [...prev, zoneId]));
        setActionMsg(error.message);
      }
    } else {
      setSavedZoneIds((prev) => (prev.includes(zoneId) ? prev : [...prev, zoneId]));
      const { error } = await supabase.from("attendee_saved_zones").insert({
        event_id: eventId,
        zone_id: zoneId,
        user_id: currentUserId,
      });
      if (error && error.code !== "23505") {
        setSavedZoneIds((prev) => prev.filter((id) => id !== zoneId));
        setActionMsg(error.message);
      }
    }
  };

  const handleClaimVoucher = async (logId: string) => {
    if (claimedCodes[logId]) return;
    setActionMsg(null);
    const code = makeVoucherClaimCode(logId);

    if (!currentUserId) {
      setClaimedCodes((prev) => {
        const next = { ...prev, [logId]: code };
        try {
          window.localStorage.setItem(
            claimedVouchersKey,
            JSON.stringify(Object.keys(next)),
          );
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
      playVoucherChime();
      return;
    }

    setClaimingId(logId);
    const { error } = await supabase.from("voucher_claims").insert({
      event_id: eventId,
      dispatch_log_id: logId,
      user_id: currentUserId,
      claim_code: code,
    });
    setClaimingId(null);

    if (error && error.code !== "23505") {
      setActionMsg(error.message);
      return;
    }

    setClaimedCodes((prev) => ({ ...prev, [logId]: code }));
    playVoucherChime();
  };

  const submitPulseReport = async (
    zone: ZoneRow,
    reportType: CrowdReportType,
    requireNote: boolean,
  ) => {
    setActionMsg(null);

    if (!currentUserId) {
      setActionMsg("Login required to submit live pulse checks.");
      return;
    }

    const note = (pulseNotes[zone.id] ?? "").trim();
    if (requireNote && !note) {
      setActionMsg("Type a short comment before clicking Save Comment.");
      return;
    }

    const cooldownUntil = cooldowns[zone.id] ?? 0;
    if (cooldownUntil > Date.now()) return;

    setSelectedPulseTypes((prev) => ({ ...prev, [zone.id]: reportType }));
    setSendingPulseKey(`${zone.id}:${requireNote ? "comment" : reportType}`);

    const { error } = await supabase.from("crowd_reports").insert({
      event_id: eventId,
      zone_id: zone.id,
      user_id: currentUserId,
      reporter_name: attendee.fullName,
      report_type: reportType,
      note: note || null,
      status: "open",
    });

    setSendingPulseKey(null);

    if (error) {
      setActionMsg(error.message);
      return;
    }

    setCooldowns((prev) => ({ ...prev, [zone.id]: Date.now() + 30_000 }));
    setPulseNotes((prev) => ({ ...prev, [zone.id]: "" }));
    setPulseSavedNotice((prev) => ({
      ...prev,
      [zone.id]: `Saved at ${new Date().toLocaleTimeString()}`,
    }));
    setActionMsg(`Pulse check saved for ${zone.name}. Thank you!`);
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackStatus(null);
    setActionMsg(null);

    if (!currentUserId) {
      setActionMsg("Login required to submit event feedback.");
      return;
    }

    if (feedbackRating < 1 || feedbackRating > 5) {
      setActionMsg("Select a rating from 1 to 5 stars.");
      return;
    }

    setFeedbackSaving(true);
    const { error } = await supabase.from("event_feedback").upsert(
      {
        event_id: eventId,
        user_id: currentUserId,
        attendee_name: attendee.fullName,
        rating: feedbackRating,
        comment: feedbackComment.trim() || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "event_id,user_id" },
    );
    setFeedbackSaving(false);

    if (error) {
      setActionMsg(error.message);
      return;
    }

    setHasExistingFeedback(true);
    setFeedbackStatus(`Saved at ${new Date().toLocaleTimeString()} — thank you!`);
  };

  const sortedZones = useMemo(
    () => [...zones].sort((a, b) => a.stress_index - b.stress_index),
    [zones],
  );
  const [calmestZone] = sortedZones;
  const busiestZone = sortedZones.length >= 2 ? sortedZones.at(-1) : undefined;

  const zoneNames = useMemo(
    () => new Map(zones.map((z) => [z.id, z.name])),
    [zones],
  );

  // Mandatory "info" announcements can NEVER be dismissed or suppressed.
  const visibleAnnouncements = useMemo(
    () =>
      announcements.filter(
        (a) =>
          a.is_active &&
          (a.severity === "info" || !dismissedAnnouncementIds.includes(a.id)),
      ),
    [announcements, dismissedAnnouncementIds],
  );

  const visibleZones = useMemo(
    () =>
      zoneFilter === "saved"
        ? sortedZones.filter((z) => savedZoneIds.includes(z.id))
        : sortedZones,
    [sortedZones, savedZoneIds, zoneFilter],
  );

  const savedZones = useMemo(
    () => zones.filter((z) => savedZoneIds.includes(z.id)),
    [zones, savedZoneIds],
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-transparent text-[#0F172A] p-6 flex items-center justify-center">
        <p className="text-sm font-mono text-[#475569]">Loading your event pass...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-transparent text-[#0F172A] p-6 flex flex-col items-center justify-center gap-4">
        <p className="text-lg font-semibold">Event pass not found</p>
        {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
        <a
          href="/events"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#059669] text-white text-sm font-medium transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Events
        </a>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-transparent text-[#0F172A] p-4 sm:p-6 md:p-8 ${
        event.status !== "ended" ? "pb-24" : ""
      }`}
    >
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <a
            href="/events"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Events
          </a>
          <AuthControls />
        </div>

        {/* Digital Attendee Pass Header (Sunlit Festival Glass) */}
        <motion.header
          initial={{ opacity: 1, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="border border-white/80 bg-white/75 backdrop-blur-xl rounded-2xl p-5 space-y-4 shadow-lg shadow-slate-200/50"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${
                  event.status === "live"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : event.status === "upcoming"
                      ? "border-amber-200 bg-amber-50 text-amber-800"
                      : "border-slate-200 bg-slate-100 text-slate-600"
                }`}
              >
                {event.status === "live" && <Radio className="w-3 h-3 animate-pulse" />}
                {event.status}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-mono ${
                  liveSync
                    ? "border-teal-200 bg-teal-50 text-teal-700"
                    : "border-slate-200 bg-white text-[#475569]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    liveSync ? "bg-[#0D9488] animate-pulse" : "bg-slate-400"
                  }`}
                />
                {liveSync ? "Realtime Live" : "Connecting"}
              </span>
            </div>

            <span className="px-2.5 py-0.5 rounded-full border border-teal-200 bg-teal-50 text-[10px] font-mono uppercase text-teal-700">
              {attendee.roleLabel}
            </span>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-mono uppercase tracking-widest text-[#0D9488]">
              CrowdPulse // Digital Attendee Pass
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              {event.title}
            </h1>
            <p className="text-xs text-[#475569]">{event.venue}</p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <p className="text-[10px] font-mono uppercase text-[#475569]">Pass Holder</p>
              <p className="font-semibold text-[#0F172A]">{attendee.fullName}</p>
            </div>
            {attendee.organization && (
              <div className="text-right">
                <p className="text-[10px] font-mono uppercase text-[#475569]">Affiliated With</p>
                <p className="text-[#0F172A] font-medium">{attendee.organization}</p>
              </div>
            )}
          </div>
        </motion.header>

        {/* #10 Live Organizer Broadcast Banners */}
        <AnimatePresence initial={false}>
          {visibleAnnouncements.length > 0 && (
            <div className="space-y-2">
              {visibleAnnouncements.map((item) => {
                const isMandatory = item.severity === "info";
                const meta = LIGHT_SEVERITY_META[item.severity] ?? LIGHT_SEVERITY_META.info;
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25 }}
                    className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 shadow-sm ${meta.card}`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Megaphone className={`w-4 h-4 shrink-0 mt-0.5 ${meta.icon}`} />
                      <div className="space-y-1 min-w-0">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-mono uppercase ${meta.badge}`}
                        >
                          {isMandatory ? "Info · Mandatory" : `${meta.label} Broadcast`}
                        </span>
                        <p className="text-sm text-[#0F172A] font-medium">{item.message}</p>
                      </div>
                    </div>
                    {isMandatory ? (
                      <span className="shrink-0 px-2 py-0.5 rounded-full border border-teal-300 bg-white text-[10px] font-mono uppercase text-teal-700">
                        Mandatory
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-label="Dismiss announcement"
                        onClick={() =>
                          setDismissedAnnouncementIds((prev) =>
                            prev.includes(item.id) ? prev : [...prev, item.id],
                          )
                        }
                        className="p-1 rounded hover:bg-black/5 text-[#475569] hover:text-[#0F172A] shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}
        </AnimatePresence>

        {!currentUserId && (
          <p className="text-[11px] text-[#475569] text-center">
            Viewing as guest —{" "}
            <a href="/login" className="text-[#0D9488] hover:underline font-medium">
              Login to sync across devices
            </a>{" "}
            and send pulse checks or event feedback.
          </p>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs text-red-700 backdrop-blur-md">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <AnimatePresence initial={false}>
          {actionMsg && (
            <motion.div
              key={actionMsg}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="flex items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/90 p-3 text-xs text-teal-900 backdrop-blur-md"
            >
              <span>{actionMsg}</span>
              {!currentUserId && (
                <a
                  href="/login"
                  className="shrink-0 px-2.5 py-1 rounded-md bg-[#0D9488] hover:bg-[#059669] text-white font-medium"
                >
                  Login
                </a>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Smart Move Hero Spotlight Card */}
        {event.status !== "ended" && calmestZone && (
          <SmartMoveCard
            calmestZoneName={calmestZone.name}
            calmestStress={calmestZone.stress_index}
            busiestZoneName={busiestZone?.name}
            hasVoucher={vouchers.length > 0}
            onJumpToZone={() => {
              const el = document.getElementById(`att-zone-${calmestZone.id}`);
              el?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          />
        )}

        {/* Compact Read-Only Live Radar Preview */}
        {zones.length > 0 && event.status !== "ended" && (
          <CrowdFlowMap zones={zones} mode="attendee" />
        )}

        {/* Ended Event Recap + #9 Post-Event Feedback */}
        {event.status === "ended" && (
          <motion.section
            initial={{ opacity: 1, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="bg-white/80 border border-emerald-200/90 backdrop-blur-xl rounded-2xl p-5 space-y-5 shadow-lg shadow-slate-200/50"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#059669]">
                <CheckCircle2 className="w-4 h-4" /> Thanks for attending!
              </div>
              <p className="text-sm text-[#475569] leading-relaxed">
                {event.title} has wrapped up. Here is a quick snapshot from your companion pass.
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-white/80 p-3">
                  <p className="text-[10px] font-mono uppercase text-[#475569]">Zones Tracked</p>
                  <p className="text-xl font-semibold text-[#0F172A] mt-1">
                    <RollingNumber value={zones.length} />
                  </p>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50/90 p-3">
                  <p className="text-[10px] font-mono uppercase text-blue-700">Vouchers</p>
                  <p className="text-xl font-semibold mt-1 text-blue-700">
                    <RollingNumber value={vouchers.length} />
                  </p>
                </div>
                <div className="rounded-xl border border-teal-200 bg-teal-50/90 p-3">
                  <p className="text-[10px] font-mono uppercase text-teal-700">Saved Spots</p>
                  <p className="text-xl font-semibold mt-1 text-teal-700">
                    <RollingNumber value={savedZones.length} />
                  </p>
                </div>
              </div>
              {savedZones.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono uppercase text-[#475569]">Your Saved Spots</p>
                  <div className="flex flex-wrap gap-1.5">
                    {savedZones.map((z) => (
                      <span
                        key={z.id}
                        className="px-2.5 py-1 rounded-full border border-teal-200 bg-teal-50 text-xs font-medium text-teal-800"
                      >
                        {z.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* #9 Star Rating & Feedback */}
            <div className="border-t border-slate-200/80 pt-4 space-y-3">
              <h2 className="text-sm font-mono uppercase tracking-wider text-[#0F172A] flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500" /> Rate Your Experience
              </h2>

              {!currentUserId ? (
                <div className="rounded-xl border border-slate-200 bg-white/80 p-3 flex items-center justify-between gap-2 text-xs text-[#475569]">
                  <span>Login to submit your star rating and comment.</span>
                  <a
                    href="/login"
                    className="px-3 py-1 rounded-md bg-[#0D9488] hover:bg-[#059669] text-white font-medium shrink-0"
                  >
                    Login
                  </a>
                </div>
              ) : (
                <form onSubmit={handleSubmitFeedback} className="space-y-3">
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((value) => {
                      const active = value <= feedbackRating;
                      return (
                        <motion.button
                          key={value}
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={() => setFeedbackRating(value)}
                          aria-label={`Rate ${value} star${value === 1 ? "" : "s"}`}
                          className="p-1 rounded-lg hover:bg-slate-100 transition"
                        >
                          <Star
                            className={`w-6 h-6 ${active ? "text-amber-500" : "text-slate-300"}`}
                            fill={active ? "currentColor" : "none"}
                          />
                        </motion.button>
                      );
                    })}
                    {feedbackRating > 0 && (
                      <span className="ml-2 text-xs font-mono text-[#475569]">
                        {feedbackRating} / 5
                      </span>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    value={feedbackComment}
                    onChange={(e) => setFeedbackComment(e.target.value)}
                    placeholder="Share what went smoothly or what could be improved..."
                    className="w-full bg-white/80 border border-slate-200 rounded-xl px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#475569]/70 focus:outline-none focus:border-[#0D9488]"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <motion.button
                      type="submit"
                      whileTap={{ scale: 0.96 }}
                      disabled={feedbackSaving || feedbackRating < 1}
                      className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#059669] text-white disabled:opacity-50 text-xs font-medium transition"
                    >
                      {feedbackSaving
                        ? "Saving..."
                        : hasExistingFeedback
                          ? "Save"
                          : "Save Comment"}
                    </motion.button>
                    {feedbackStatus && (
                      <span className="text-xs font-medium text-[#059669]">{feedbackStatus}</span>
                    )}
                  </div>
                </form>
              )}
            </div>

            <a
              href={`/events/${event.id}/report`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white/80 hover:border-teal-400 text-xs font-medium text-[#0F172A] transition"
            >
              <FileBarChart className="w-4 h-4 text-[#0D9488]" /> View Full Event Report
            </a>
          </motion.section>
        )}

        {/* Holographic 3D-Tilt Voucher Wallet (Blue Theme + Slide-to-Claim) */}
        <section className="bg-white/75 border border-blue-200/80 backdrop-blur-xl rounded-2xl p-5 space-y-3 shadow-lg shadow-blue-100/50">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-mono uppercase tracking-wider text-blue-800 flex items-center gap-2">
              <Ticket className="w-4 h-4 text-blue-600" /> Voucher Wallet
            </h2>
            <span className="text-xs font-mono text-[#475569]">{vouchers.length} issued</span>
          </div>

          {vouchers.length === 0 ? (
            <p className="text-xs text-[#475569] py-3">
              No vouchers active yet. New offers appear here live the moment organizers release them.
            </p>
          ) : (
            <div className="space-y-3">
              <AnimatePresence initial={false}>
                {vouchers.map((voucher) => (
                  <motion.div
                    key={voucher.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25 }}
                  >
                    <HoloVoucherCard
                      id={voucher.id}
                      originZone={voucher.zone_id ? zoneNames.get(voucher.zone_id) : undefined}
                      details={voucher.details}
                      createdAt={voucher.created_at}
                      claimedCode={claimedCodes[voucher.id]}
                      claiming={claimingId === voucher.id}
                      onClaim={() => void handleClaimVoucher(voucher.id)}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* "Go Here Now" Smart Zone Recommendations + #8 Pulse Check Reporting */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-mono uppercase tracking-wider text-[#0F172A] flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#0D9488]" /> Go Here Now
            </h2>
            <div className="inline-flex rounded-lg border border-white/80 bg-white/75 backdrop-blur-xl p-0.5 shadow-sm">
              <button
                type="button"
                onClick={() => setZoneFilter("all")}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition ${
                  zoneFilter === "all"
                    ? "bg-[#0D9488] text-white"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                All Zones ({zones.length})
              </button>
              <button
                type="button"
                onClick={() => setZoneFilter("saved")}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition ${
                  zoneFilter === "saved"
                    ? "bg-[#0D9488] text-white"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                Saved ({savedZoneIds.length})
              </button>
            </div>
          </div>

          {visibleZones.length === 0 ? (
            <div className="bg-white/75 border border-white/80 backdrop-blur-xl rounded-2xl p-6 text-center text-xs text-[#475569] shadow-sm">
              {zoneFilter === "saved"
                ? "No saved spots yet. Tap the bookmark icon on any zone to pin it here."
                : "No zones published for this event yet."}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleZones.map((zone) => {
                const crowd = zoneCrowdInfo(zone.stress_index);
                const isFastest = calmestZone?.id === zone.id && event.status !== "ended";
                const isSaved = savedZoneIds.includes(zone.id);
                const selectedType = selectedPulseTypes[zone.id] ?? "queue_packed";
                const noteValue = pulseNotes[zone.id] ?? "";
                const savedNotice = pulseSavedNotice[zone.id];
                const cooldownLeft = Math.max(
                  0,
                  Math.ceil(((cooldowns[zone.id] ?? 0) - nowMs) / 1000),
                );

                return (
                  <motion.div
                    key={zone.id}
                    id={`att-zone-${zone.id}`}
                    layout
                    transition={{ type: "spring", stiffness: 280, damping: 30 }}
                    className={`bg-white/75 backdrop-blur-xl border rounded-2xl p-4 space-y-3 shadow-lg shadow-slate-200/40 ${
                      isFastest ? "border-emerald-300 ring-1 ring-emerald-200/80" : "border-white/80"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-mono uppercase text-[#475569]">
                            {zone.zone_type}
                          </span>
                          {isFastest && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-[10px] font-mono uppercase text-emerald-700">
                              <Zap className="w-2.5 h-2.5" /> Fastest Right Now
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-[#0F172A] truncate">
                          {zone.name}
                        </h3>
                      </div>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={() => toggleSavedZone(zone.id)}
                        aria-label={isSaved ? `Remove ${zone.name} from saved` : `Save ${zone.name}`}
                        aria-pressed={isSaved}
                        className={`p-2 rounded-lg border transition shrink-0 ${
                          isSaved
                            ? "border-teal-300 bg-teal-50 text-[#0D9488]"
                            : "border-slate-200 bg-white/80 text-[#475569] hover:text-[#0F172A]"
                        }`}
                      >
                        <Bookmark className="w-4 h-4" fill={isSaved ? "currentColor" : "none"} />
                      </motion.button>
                    </div>

                    <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
                      <motion.div
                        className={`h-full transition-colors duration-500 ${crowd.bar}`}
                        initial={false}
                        animate={{ width: `${Math.min(100, Math.max(0, zone.stress_index))}%` }}
                        transition={{ type: "spring", stiffness: 120, damping: 22 }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border font-mono text-[10px] uppercase ${crowd.badge}`}
                      >
                        {crowd.statusLabel}
                      </span>
                      <span className="font-mono text-[#0F172A] font-medium inline-flex items-center gap-2">
                        <span>{crowd.waitEstimate}</span>
                        <span className="text-[#475569]">
                          · <RollingNumber value={zone.stress_index} suffix="%" />
                        </span>
                      </span>
                    </div>

                    {event.status !== "ended" && (
                      <div className="pt-2.5 border-t border-slate-200/70 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase text-[#475569]">
                            Pulse Check · Tag: {LIGHT_PULSE_META[selectedType].label}
                          </span>
                          {cooldownLeft > 0 && (
                            <span className="text-[10px] font-mono text-amber-700 font-medium">
                              Cooldown: {cooldownLeft}s
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {PULSE_TYPES.map((type) => {
                            const meta = LIGHT_PULSE_META[type];
                            const sending = sendingPulseKey === `${zone.id}:${type}`;
                            const active = selectedType === type;
                            return (
                              <motion.button
                                key={type}
                                type="button"
                                whileTap={{ scale: 0.96 }}
                                disabled={cooldownLeft > 0 || sending}
                                onClick={() => submitPulseReport(zone, type, false)}
                                className={`px-2.5 py-1 rounded-full border text-[11px] font-medium disabled:opacity-40 disabled:cursor-not-allowed transition ${
                                  active ? `${meta.badge} ring-1 ring-[#0F172A]/20` : meta.badge
                                }`}
                              >
                                {sending ? "Sending..." : meta.label}
                              </motion.button>
                            );
                          })}
                        </div>

                        <input
                          type="text"
                          value={noteValue}
                          onChange={(e) =>
                            setPulseNotes((prev) => ({ ...prev, [zone.id]: e.target.value }))
                          }
                          placeholder="Add a comment (e.g. near counter 2)..."
                          className="w-full bg-white/80 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#475569]/70 focus:outline-none focus:border-[#0D9488]"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            disabled={
                              cooldownLeft > 0 ||
                              !noteValue.trim() ||
                              sendingPulseKey === `${zone.id}:comment`
                            }
                            onClick={() => submitPulseReport(zone, selectedType, true)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#059669] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-white transition"
                          >
                            {sendingPulseKey === `${zone.id}:comment`
                              ? "Saving..."
                              : "Save Comment"}
                          </motion.button>
                          {savedNotice && (
                            <span className="text-[11px] font-medium text-[#059669]">
                              {savedNotice}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-[#475569] text-center pt-2">
            Wait times are live estimates derived from zone stress index.
          </p>
        </section>
      </div>

      {/* Ephemeral Live Vibe Reaction Dock */}
      {event.status !== "ended" && (
        <LiveVibeStream eventId={eventId} mode="attendee" showDock />
      )}
    </div>
  );
}
