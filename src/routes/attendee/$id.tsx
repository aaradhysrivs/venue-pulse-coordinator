import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Compass,
  FileBarChart,
  Megaphone,
  Radio,
  Sparkles,
  Star,
  Ticket,
  X,
  Zap,
} from "lucide-react";
import { AuthControls } from "@/components/AuthControls";
import {
  REPORT_TYPE_META,
  SEVERITY_META,
  makeVoucherClaimCode,
  type CrowdReportType,
  type EventAnnouncement,
  type EventFeedback,
  type EventStatus,
  type SavedZone,
  type VoucherClaim,
} from "@/lib/crowdTypes";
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
      badge: "border-red-500/30 bg-red-500/15 text-red-400",
      bar: "bg-red-500",
    };
  }
  if (stress >= 40) {
    return {
      statusLabel: "Moderate queue",
      waitEstimate: "~5–10 min (est.)",
      badge: "border-amber-500/30 bg-amber-500/15 text-amber-400",
      bar: "bg-amber-500",
    };
  }
  return {
    statusLabel: "Walk right in",
    waitEstimate: "~1–3 min (est.)",
    badge: "border-emerald-500/30 bg-emerald-500/15 text-emerald-400",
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
      <div className="min-h-screen bg-[#0D0D0F] text-white p-6 flex items-center justify-center">
        <p className="text-sm font-mono text-zinc-400">Loading your event pass...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-[#0D0D0F] text-white p-6 flex flex-col items-center justify-center gap-4">
        <p className="text-lg font-semibold">Event pass not found</p>
        {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
        <a
          href="/events"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#8B5CF6] text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Events
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-white p-4 sm:p-6 md:p-8">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <a
            href="/events"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Events
          </a>
          <AuthControls />
        </div>

        {/* Digital Attendee Pass Header */}
        <header className="bg-[#141417] border border-[#26262B] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${
                  event.status === "live"
                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                    : event.status === "upcoming"
                      ? "border-amber-500/30 bg-amber-500/15 text-amber-400"
                      : "border-zinc-500/30 bg-zinc-500/15 text-zinc-300"
                }`}
              >
                {event.status === "live" && <Radio className="w-3 h-3 animate-pulse" />}
                {event.status}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-mono ${
                  liveSync
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                    : "border-[#26262B] bg-[#0D0D0F] text-zinc-400"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    liveSync ? "bg-emerald-400" : "bg-zinc-500"
                  }`}
                />
                {liveSync ? "Realtime Live" : "Connecting"}
              </span>
            </div>

            <span className="px-2.5 py-0.5 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[10px] font-mono uppercase text-[#C4B5FD]">
              {attendee.roleLabel}
            </span>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-mono uppercase tracking-widest text-[#8B5CF6]">
              CrowdPulse // Digital Attendee Pass
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">{event.title}</h1>
            <p className="text-xs text-zinc-400">{event.venue}</p>
          </div>

          <div className="rounded-lg border border-[#26262B] bg-[#0D0D0F] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">Pass Holder</p>
              <p className="font-medium text-white">{attendee.fullName}</p>
            </div>
            {attendee.organization && (
              <div className="text-right">
                <p className="text-[10px] font-mono uppercase text-zinc-500">Affiliated With</p>
                <p className="text-zinc-300">{attendee.organization}</p>
              </div>
            )}
          </div>
        </header>

        {/* #10 Live Organizer Broadcast Banners */}
        {visibleAnnouncements.length > 0 && (
          <div className="space-y-2">
            {visibleAnnouncements.map((item) => {
              const isMandatory = item.severity === "info";
              const meta = SEVERITY_META[item.severity] ?? SEVERITY_META.info;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${meta.card}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Megaphone className="w-4 h-4 shrink-0 mt-0.5 text-white" />
                    <div className="space-y-1 min-w-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[10px] font-mono uppercase ${meta.badge}`}
                      >
                        {isMandatory ? "Info · Mandatory" : `${meta.label} Broadcast`}
                      </span>
                      <p className="text-sm text-white">{item.message}</p>
                    </div>
                  </div>
                  {isMandatory ? (
                    <span className="shrink-0 px-2 py-0.5 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[10px] font-mono uppercase text-[#C4B5FD]">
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
                      className="p-1 rounded hover:bg-white/10 text-zinc-300 hover:text-white shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {!currentUserId && (
          <p className="text-[11px] text-zinc-400 text-center">
            Viewing as guest —{" "}
            <a href="/login" className="text-[#8B5CF6] hover:underline font-medium">
              Login to sync across devices
            </a>{" "}
            and send pulse checks or event feedback.
          </p>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {actionMsg && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 p-3 text-xs text-zinc-100">
            <span>{actionMsg}</span>
            {!currentUserId && (
              <a
                href="/login"
                className="shrink-0 px-2.5 py-1 rounded bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-medium"
              >
                Login
              </a>
            )}
          </div>
        )}

        {/* Ended Event Recap + #9 Post-Event Feedback */}
        {event.status === "ended" && (
          <section className="bg-[#141417] border border-emerald-500/30 rounded-xl p-5 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono uppercase text-emerald-400">
                <CheckCircle2 className="w-4 h-4" /> Thanks for attending!
              </div>
              <p className="text-sm text-zinc-200 leading-relaxed">
                {event.title} has wrapped up. Here is a quick snapshot from your companion pass.
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-[#26262B] bg-[#0D0D0F] p-3">
                  <p className="text-[10px] font-mono uppercase text-zinc-400">Zones Tracked</p>
                  <p className="text-xl font-semibold mt-1">{zones.length}</p>
                </div>
                <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3">
                  <p className="text-[10px] font-mono uppercase text-blue-300">Vouchers</p>
                  <p className="text-xl font-semibold mt-1 text-blue-400">{vouchers.length}</p>
                </div>
                <div className="rounded-lg border border-[#26262B] bg-[#0D0D0F] p-3">
                  <p className="text-[10px] font-mono uppercase text-zinc-400">Saved Spots</p>
                  <p className="text-xl font-semibold mt-1 text-[#C4B5FD]">{savedZones.length}</p>
                </div>
              </div>
              {savedZones.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono uppercase text-zinc-400">Your Saved Spots</p>
                  <div className="flex flex-wrap gap-1.5">
                    {savedZones.map((z) => (
                      <span
                        key={z.id}
                        className="px-2.5 py-1 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-xs text-white"
                      >
                        {z.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* #9 Star Rating & Feedback */}
            <div className="border-t border-[#26262B] pt-4 space-y-3">
              <h2 className="text-sm font-mono uppercase tracking-wider text-zinc-200 flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-400" /> Rate Your Experience
              </h2>

              {!currentUserId ? (
                <div className="rounded-lg border border-[#26262B] bg-[#0D0D0F] p-3 flex items-center justify-between gap-2 text-xs text-zinc-300">
                  <span>Login to submit your star rating and comment.</span>
                  <a
                    href="/login"
                    className="px-3 py-1 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-medium shrink-0"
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
                        <button
                          key={value}
                          type="button"
                          onClick={() => setFeedbackRating(value)}
                          aria-label={`Rate ${value} star${value === 1 ? "" : "s"}`}
                          className="p-1 rounded hover:bg-[#0D0D0F] transition"
                        >
                          <Star
                            className={`w-6 h-6 ${
                              active ? "text-amber-400" : "text-zinc-600"
                            }`}
                            fill={active ? "currentColor" : "none"}
                          />
                        </button>
                      );
                    })}
                    {feedbackRating > 0 && (
                      <span className="ml-2 text-xs font-mono text-zinc-300">
                        {feedbackRating} / 5
                      </span>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    value={feedbackComment}
                    onChange={(e) => setFeedbackComment(e.target.value)}
                    placeholder="Share what went smoothly or what could be improved..."
                    className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={feedbackSaving || feedbackRating < 1}
                      className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-50 text-xs font-medium transition"
                    >
                      {feedbackSaving
                        ? "Saving..."
                        : hasExistingFeedback
                          ? "Save"
                          : "Save Comment"}
                    </button>
                    {feedbackStatus && (
                      <span className="text-xs text-emerald-400">{feedbackStatus}</span>
                    )}
                  </div>
                </form>
              )}
            </div>

            <a
              href={`/events/${event.id}/report`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#26262B] bg-[#0D0D0F] hover:border-[#8B5CF6] text-xs font-medium text-zinc-100 transition"
            >
              <FileBarChart className="w-4 h-4 text-[#8B5CF6]" /> View Full Event Report
            </a>
          </section>
        )}

        {/* Beat-the-Rush Suggestion Card */}
        {event.status !== "ended" && calmestZone && busiestZone && (
          <section className="rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 p-4 flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-[#C4B5FD] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-mono uppercase text-[#C4B5FD]">Beat the Rush Tip</p>
              <p className="text-sm text-white">
                <strong>{busiestZone.name}</strong> is crowded right now (stress{" "}
                {busiestZone.stress_index}) — try <strong>{calmestZone.name}</strong>{" "}
                {vouchers.length > 0
                  ? "or claim a live voucher below."
                  : "for a faster experience."}
              </p>
            </div>
          </section>
        )}

        {/* Voucher Wallet (Blue Palette) */}
        <section className="bg-[#141417] border border-blue-500/30 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-mono uppercase tracking-wider text-blue-300 flex items-center gap-2">
              <Ticket className="w-4 h-4 text-blue-400" /> Voucher Wallet
            </h2>
            <span className="text-xs font-mono text-zinc-500">{vouchers.length} issued</span>
          </div>

          {vouchers.length === 0 ? (
            <p className="text-xs text-zinc-500 py-3">
              No vouchers active yet. New offers appear here live the moment organizers release them.
            </p>
          ) : (
            <div className="space-y-2.5">
              {vouchers.map((voucher) => {
                const claimedCode = claimedCodes[voucher.id];
                const originZone = voucher.zone_id ? zoneNames.get(voucher.zone_id) : undefined;
                return (
                  <div
                    key={voucher.id}
                    className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-mono uppercase text-blue-300">
                        Voucher Offer{originZone ? ` · ${originZone}` : ""}
                      </p>
                      <p className="text-xs text-zinc-200">
                        {voucher.details ?? "Fast-track venue offer available now."}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-400">
                        Issued {new Date(voucher.created_at).toLocaleTimeString()}
                      </p>
                    </div>

                    {claimedCode ? (
                      <div className="shrink-0 rounded-lg border border-blue-500/40 bg-[#0D0D0F] px-3 py-2 text-center">
                        <p className="text-[9px] font-mono uppercase text-blue-300">
                          Claimed Pass
                        </p>
                        <p className="text-sm font-mono font-bold tracking-widest text-white">
                          {claimedCode}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={claimingId === voucher.id}
                        onClick={() => handleClaimVoucher(voucher.id)}
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-400/30 disabled:opacity-60 text-white text-xs font-semibold transition"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        {claimingId === voucher.id ? "Claiming..." : "Claim Pass"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* "Go Here Now" Smart Zone Recommendations + #8 Pulse Check Reporting */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-mono uppercase tracking-wider text-zinc-200 flex items-center gap-2">
              <Compass className="w-4 h-4 text-emerald-400" /> Go Here Now
            </h2>
            <div className="inline-flex rounded-lg border border-[#26262B] bg-[#141417] p-0.5">
              <button
                type="button"
                onClick={() => setZoneFilter("all")}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition ${
                  zoneFilter === "all"
                    ? "bg-[#8B5CF6] text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                All Zones ({zones.length})
              </button>
              <button
                type="button"
                onClick={() => setZoneFilter("saved")}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition ${
                  zoneFilter === "saved"
                    ? "bg-[#8B5CF6] text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Saved ({savedZoneIds.length})
              </button>
            </div>
          </div>

          {visibleZones.length === 0 ? (
            <div className="bg-[#141417] border border-[#26262B] rounded-xl p-6 text-center text-xs text-zinc-400">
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
                  <div
                    key={zone.id}
                    className={`bg-[#141417] border rounded-xl p-4 space-y-3 ${
                      isFastest ? "border-emerald-500/40" : "border-[#26262B]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-mono uppercase text-zinc-500">
                            {zone.zone_type}
                          </span>
                          {isFastest && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 text-[10px] font-mono uppercase text-emerald-400">
                              <Zap className="w-2.5 h-2.5" /> Fastest Right Now
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-white truncate">
                          {zone.name}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleSavedZone(zone.id)}
                        aria-label={isSaved ? `Remove ${zone.name} from saved` : `Save ${zone.name}`}
                        aria-pressed={isSaved}
                        className={`p-2 rounded-lg border transition shrink-0 ${
                          isSaved
                            ? "border-[#8B5CF6]/50 bg-[#8B5CF6]/15 text-[#C4B5FD]"
                            : "border-[#26262B] bg-[#0D0D0F] text-zinc-400 hover:text-white"
                        }`}
                      >
                        <Bookmark className="w-4 h-4" fill={isSaved ? "currentColor" : "none"} />
                      </button>
                    </div>

                    <div className="h-1.5 rounded-full bg-[#0D0D0F] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-700 ${crowd.bar}`}
                        style={{ width: `${Math.min(100, Math.max(0, zone.stress_index))}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border font-mono text-[10px] uppercase ${crowd.badge}`}
                      >
                        {crowd.statusLabel}
                      </span>
                      <span className="font-mono text-zinc-300">{crowd.waitEstimate}</span>
                    </div>

                    {event.status !== "ended" && (
                      <div className="pt-2 border-t border-[#26262B] space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase text-zinc-500">
                            Pulse Check · Tag: {REPORT_TYPE_META[selectedType].label}
                          </span>
                          {cooldownLeft > 0 && (
                            <span className="text-[10px] font-mono text-amber-300">
                              Cooldown: {cooldownLeft}s
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {PULSE_TYPES.map((type) => {
                            const meta = REPORT_TYPE_META[type];
                            const sending = sendingPulseKey === `${zone.id}:${type}`;
                            const active = selectedType === type;
                            return (
                              <button
                                key={type}
                                type="button"
                                disabled={cooldownLeft > 0 || sending}
                                onClick={() => submitPulseReport(zone, type, false)}
                                className={`px-2.5 py-1 rounded-full border text-[11px] font-medium disabled:opacity-40 disabled:cursor-not-allowed transition ${
                                  active ? `${meta.badge} ring-1 ring-white/30` : meta.badge
                                }`}
                              >
                                {sending ? "Sending..." : meta.label}
                              </button>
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
                          className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#8B5CF6]"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={
                              cooldownLeft > 0 ||
                              !noteValue.trim() ||
                              sendingPulseKey === `${zone.id}:comment`
                            }
                            onClick={() => submitPulseReport(zone, selectedType, true)}
                            className="px-3.5 py-1.5 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-white transition"
                          >
                            {sendingPulseKey === `${zone.id}:comment`
                              ? "Saving..."
                              : "Save Comment"}
                          </button>
                          {savedNotice && (
                            <span className="text-[11px] text-emerald-400">{savedNotice}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-zinc-500 text-center pt-2">
            Wait times are live estimates derived from zone stress index.
          </p>
        </section>
      </div>
    </div>
  );
}
