import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Compass,
  FileBarChart,
  Radio,
  Sparkles,
  Ticket,
  Zap,
} from "lucide-react";
import { AuthControls } from "@/components/AuthControls";
import { supabase } from "../../lib/supabase";

type EventStatus = "live" | "upcoming" | "ended";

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

function makeClaimCode(logId: string): string {
  const cleaned = logId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return `CP-${(cleaned || "PASS01").slice(0, 6)}`;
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
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveSync, setLiveSync] = useState(false);

  const [attendee, setAttendee] = useState<AttendeeMeta>({
    fullName: "Guest Attendee",
    organization: null,
    roleLabel: "Guest Pass",
  });

  const [savedZoneIds, setSavedZoneIds] = useState<string[]>([]);
  const [claimedIds, setClaimedIds] = useState<string[]>([]);
  const [zoneFilter, setZoneFilter] = useState<"all" | "saved">("all");

  useEffect(() => {
    setSavedZoneIds(readStringArray(savedZonesKey));
    setClaimedIds(readStringArray(claimedVouchersKey));
  }, [savedZonesKey, claimedVouchersKey]);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const u = data.session?.user;
        setAttendee(readAttendeeMeta(u?.user_metadata, u?.email));
      })
      .catch(() => {
        if (active) {
          setAttendee(readAttendeeMeta(undefined, undefined));
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const u = session?.user;
      setAttendee(readAttendeeMeta(u?.user_metadata, u?.email));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      setErrorMsg(null);
      const [evRes, zRes, lRes] = await Promise.all([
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
      ]);

      if (!active) return;
      const err = evRes.error || zRes.error || lRes.error;
      if (err) setErrorMsg(err.message);

      if (evRes.data) setEvent(evRes.data as EventInfo);
      if (zRes.data) setZones(zRes.data as ZoneRow[]);
      if (lRes.data) setVouchers(lRes.data as LogRow[]);
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [eventId]);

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
      .subscribe((status) => {
        setLiveSync(status === "SUBSCRIBED");
      });

    return () => {
      setLiveSync(false);
      supabase.removeChannel(channel);
    };
  }, [eventId]);

  const toggleSavedZone = (zoneId: string) => {
    setSavedZoneIds((prev) => {
      const next = prev.includes(zoneId)
        ? prev.filter((id) => id !== zoneId)
        : [...prev, zoneId];
      try {
        window.localStorage.setItem(savedZonesKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const handleClaimVoucher = (logId: string) => {
    setClaimedIds((prev) => {
      if (prev.includes(logId)) return prev;
      const next = [...prev, logId];
      try {
        window.localStorage.setItem(claimedVouchersKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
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

        {errorMsg && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        {/* Ended Event Recap State */}
        {event.status === "ended" && (
          <section className="bg-[#141417] border border-emerald-500/30 rounded-xl p-5 space-y-4">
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
              <div className="rounded-lg border border-[#26262B] bg-[#0D0D0F] p-3">
                <p className="text-[10px] font-mono uppercase text-zinc-400">Flash Vouchers</p>
                <p className="text-xl font-semibold mt-1 text-amber-300">{vouchers.length}</p>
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
                  ? "or claim a live flash voucher below."
                  : "for a faster experience."}
              </p>
            </div>
          </section>
        )}

        {/* Live Flash Voucher Wallet */}
        <section className="bg-[#141417] border border-[#26262B] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-mono uppercase tracking-wider text-zinc-200 flex items-center gap-2">
              <Ticket className="w-4 h-4 text-amber-400" /> Live Flash Voucher Wallet
            </h2>
            <span className="text-xs font-mono text-zinc-500">{vouchers.length} issued</span>
          </div>

          {vouchers.length === 0 ? (
            <p className="text-xs text-zinc-500 py-3">
              No flash vouchers active yet. New offers appear here live the moment organizers release them.
            </p>
          ) : (
            <div className="space-y-2.5">
              {vouchers.map((voucher) => {
                const isClaimed = claimedIds.includes(voucher.id);
                const code = makeClaimCode(voucher.id);
                const originZone = voucher.zone_id ? zoneNames.get(voucher.zone_id) : undefined;
                return (
                  <div
                    key={voucher.id}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-mono uppercase text-amber-300">
                        Flash Diversion Pass{originZone ? ` · ${originZone}` : ""}
                      </p>
                      <p className="text-xs text-zinc-200">
                        {voucher.details ?? "Fast-track venue offer available now."}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-400">
                        Issued {new Date(voucher.created_at).toLocaleTimeString()}
                      </p>
                    </div>

                    {isClaimed ? (
                      <div className="shrink-0 rounded-lg border border-emerald-500/40 bg-[#0D0D0F] px-3 py-2 text-center">
                        <p className="text-[9px] font-mono uppercase text-emerald-400">
                          Claimed Pass
                        </p>
                        <p className="text-sm font-mono font-bold tracking-widest text-white">
                          {code}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleClaimVoucher(voucher.id)}
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0D0D0F] text-xs font-semibold transition"
                      >
                        <Ticket className="w-3.5 h-3.5" /> Claim Pass
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* "Go Here Now" Smart Zone Recommendations */}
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
                        className={`h-full transition-all ${crowd.bar}`}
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
