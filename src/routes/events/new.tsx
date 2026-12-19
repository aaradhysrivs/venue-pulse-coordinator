import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import { AuthControls } from "@/components/AuthControls";
import { supabase } from "../../lib/supabase";

type EventStatus = "upcoming" | "live" | "ended";
type DbZoneType = "gate" | "food" | "stage" | "helpdesk" | "expo" | "merch";
type ZoneType = DbZoneType | "custom";

interface DraftZone {
  localId: string;
  name: string;
  zone_type: ZoneType;
  custom_label: string;
  staff_count: number;
}

interface CreatedEvent {
  id: string;
  title: string;
  venue: string;
  status: EventStatus;
  volunteer_join_code: string;
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateJoinCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function toLocalDatetimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const DEFAULT_ZONES: DraftZone[] = [
  { localId: "z-1", name: "Main Entry Gate", zone_type: "gate", custom_label: "", staff_count: 6 },
  { localId: "z-2", name: "Food Court Central", zone_type: "food", custom_label: "", staff_count: 5 },
  { localId: "z-3", name: "Main Stage Perimeter", zone_type: "stage", custom_label: "", staff_count: 8 },
  { localId: "z-4", name: "Help & First Aid Desk", zone_type: "helpdesk", custom_label: "", staff_count: 3 },
];

const ZONE_PRESETS: Array<{ label: string; zone_type: DbZoneType; staff: number }> = [
  { label: "Main Entry Gate", zone_type: "gate", staff: 5 },
  { label: "Auditorium / Stage", zone_type: "stage", staff: 6 },
  { label: "Food Court", zone_type: "food", staff: 5 },
  { label: "Expo Hall", zone_type: "expo", staff: 4 },
  { label: "Help Desk", zone_type: "helpdesk", staff: 3 },
];

const ZONE_TYPE_LABELS: Record<ZoneType, string> = {
  gate: "Entry Gate",
  food: "Food & Drinks",
  stage: "Stage Area",
  helpdesk: "Help Desk",
  expo: "Expo / Booths",
  merch: "Merch Counter",
  custom: "Custom",
};

function resolveZoneName(zone: DraftZone): string {
  const baseName = zone.name.trim();
  if (zone.zone_type !== "custom") return baseName;
  const custom = zone.custom_label.trim();
  if (!baseName) return custom;
  if (!custom) return baseName;
  return baseName.toLowerCase().includes(custom.toLowerCase())
    ? baseName
    : `${baseName} (${custom})`;
}

export const Route = createFileRoute("/events/new")({
  component: NewEventWizard,
});

function NewEventWizard() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [origin, setOrigin] = useState("");

  // Step 1: Basics
  const [title, setTitle] = useState("");
  const [venue, setVenue] = useState("");
  const [status, setStatus] = useState<EventStatus>("live");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [expectedAttendance, setExpectedAttendance] = useState("1500");

  // Step 2: Zones
  const [zones, setZones] = useState<DraftZone[]>(DEFAULT_ZONES);
  const [nextZoneNum, setNextZoneNum] = useState(5);

  // Submission state
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [createdEvent, setCreatedEvent] = useState<CreatedEvent | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    setStartTime((prev) => prev || toLocalDatetimeInput(new Date()));

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setIsAuthenticated(Boolean(data.session));
      })
      .catch(() => {
        if (active) setIsAuthenticated(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setIsAuthenticated(Boolean(session));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const addZone = (
    zone_type: ZoneType = "expo",
    name = "",
    staff_count = 3,
  ) => {
    setZones((prev) => [
      ...prev,
      {
        localId: `z-${nextZoneNum}`,
        name,
        zone_type,
        custom_label: "",
        staff_count,
      },
    ]);
    setNextZoneNum((n) => n + 1);
  };

  const updateZone = (localId: string, patch: Partial<DraftZone>) => {
    setZones((prev) =>
      prev.map((z) => (z.localId === localId ? { ...z, ...patch } : z)),
    );
  };

  const removeZone = (localId: string) => {
    setZones((prev) => prev.filter((z) => z.localId !== localId));
  };

  const handleNextToZones = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!title.trim() || !venue.trim() || !startTime) {
      setErrorMsg("Fill in event title, venue, and start time to continue.");
      return;
    }
    if (endTime && new Date(endTime) <= new Date(startTime)) {
      setErrorMsg("End time must be after start time.");
      return;
    }
    setStep(2);
  };

  const handleCreateEvent = async () => {
    setErrorMsg(null);
    setWarningMsg(null);

    const missingCustom = zones.find(
      (z) => z.zone_type === "custom" && z.custom_label.trim().length === 0,
    );
    if (missingCustom) {
      setErrorMsg("Enter a custom destination label for every Custom zone before launching.");
      return;
    }

    const validZones = zones.filter((z) => resolveZoneName(z).length > 0);
    if (validZones.length === 0) {
      setErrorMsg("Add at least one named zone before launching.");
      return;
    }

    setSubmitting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        setIsAuthenticated(false);
        setErrorMsg("Sign in required to create or edit events.");
        return;
      }

      const joinCode = generateJoinCode();

      const { data: evData, error: evError } = await supabase
        .from("events")
        .insert({
          title: title.trim(),
          venue: venue.trim(),
          status,
          start_time: new Date(startTime).toISOString(),
          end_time: endTime ? new Date(endTime).toISOString() : null,
          expected_attendance: Math.max(0, Number(expectedAttendance) || 0),
          volunteer_join_code: joinCode,
        })
        .select()
        .single();

      if (evError || !evData) {
        setErrorMsg(evError?.message ?? "Failed to create event in Supabase.");
        return;
      }

      const savedEvent = evData as CreatedEvent;
      setCreatedEvent(savedEvent);

      const zonePayload = validZones.map((z) => ({
        event_id: savedEvent.id,
        name: resolveZoneName(z),
        zone_type: (z.zone_type === "custom" ? "expo" : z.zone_type) as DbZoneType,
        staff_count: Math.max(0, Number(z.staff_count) || 0),
        stress_index: 25,
      }));

      const { error: zoneError } = await supabase.from("zones").insert(zonePayload);
      if (zoneError) {
        setWarningMsg(
          `Event created, but saving zones failed: ${zoneError.message}. You can add zones manually inside the Command Center.`,
        );
      }

      setStep(3);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unexpected error creating event.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async () => {
    if (!createdEvent) return;
    try {
      await navigator.clipboard.writeText(createdEvent.volunteer_join_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const totalStaff = zones.reduce(
    (sum, z) => sum + Math.max(0, Number(z.staff_count) || 0),
    0,
  );
  const qrUrl = origin
    ? `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(`${origin}/login`)}`
    : "";

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-white p-6 md:p-10 print:bg-white print:text-black print:p-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 print:hidden">
          <div className="space-y-2">
            <a
              href="/events"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Events Hub
            </a>
            <p className="text-xs font-mono tracking-widest text-[#8B5CF6] uppercase">
              CrowdPulse // Registration Wizard
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">Register New Event</h1>
          </div>
          <AuthControls />
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2 print:hidden">
          {[
            { num: 1, label: "1. Event Basics" },
            { num: 2, label: "2. Zones & Staff" },
            { num: 3, label: "3. Join Code & QR Kit" },
          ].map((item) => (
            <div
              key={item.num}
              className={`rounded-lg border px-3 py-2 text-xs font-mono uppercase transition ${
                step === item.num
                  ? "border-[#8B5CF6] bg-[#8B5CF6]/15 text-white"
                  : step > item.num
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                    : "border-[#26262B] bg-[#141417] text-zinc-500"
              }`}
            >
              {item.label}
            </div>
          ))}
        </div>

        {isAuthenticated === false && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 print:hidden">
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Sign in required to create or edit events.
            </span>
            <a
              href="/login"
              className="px-3 py-1 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-medium transition"
            >
              Sign In
            </a>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300 print:hidden">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {warningMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 print:hidden">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{warningMsg}</span>
          </div>
        )}

        {/* STEP 1 */}
        {step === 1 && (
          <form
            onSubmit={handleNextToZones}
            className="bg-[#141417] border border-[#26262B] rounded-xl p-6 space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 space-y-1.5">
                <label className="text-xs font-mono text-zinc-400 uppercase">Event Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="TechFest 2026 — Day 1"
                  className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono text-zinc-400 uppercase">Venue</label>
                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Main Campus Grounds & Auditorium"
                  className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono text-zinc-400 uppercase">Initial Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EventStatus)}
                  className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
                >
                  <option value="live">Live</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="ended">Ended</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono text-zinc-400 uppercase">Start Time</label>
                <input
                  type="datetime-local"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono text-zinc-400 uppercase">
                  End Time (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono text-zinc-400 uppercase">
                  Expected Attendance
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={expectedAttendance}
                  onChange={(e) => setExpectedAttendance(e.target.value)}
                  className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-medium px-5 py-2.5 rounded-lg text-sm transition"
              >
                Next: Zones & Staff <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="bg-[#141417] border border-[#26262B] rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Configure Venue Zones</h2>
                <p className="text-xs text-zinc-400">
                  Total staff allocated: <strong className="text-white">{totalStaff}</strong> across{" "}
                  <strong className="text-white">{zones.length}</strong> zone(s).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => addZone("expo", "", 3)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#26262B] bg-[#0D0D0F] hover:border-zinc-500 text-xs font-medium text-zinc-200 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Zone
                </button>
                <button
                  type="button"
                  onClick={() => addZone("custom", "", 3)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 hover:bg-[#8B5CF6]/20 text-xs font-medium text-[#C4B5FD] transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Custom Destination
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono uppercase text-zinc-500">Quick add:</span>
              {ZONE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => addZone(preset.zone_type, preset.label, preset.staff)}
                  className="px-2.5 py-1 rounded-full border border-[#26262B] bg-[#0D0D0F] hover:border-[#8B5CF6]/60 text-[11px] text-zinc-300 hover:text-white transition"
                >
                  + {preset.label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {zones.map((z) => (
                <div
                  key={z.localId}
                  className="bg-[#0D0D0F] border border-[#26262B] rounded-lg p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_170px_110px_40px] gap-2.5 items-center">
                    <input
                      type="text"
                      value={z.name}
                      onChange={(e) => updateZone(z.localId, { name: e.target.value })}
                      placeholder={
                        z.zone_type === "custom"
                          ? "Optional area name (e.g. North Wing)"
                          : "Zone name (e.g. Gate B West)"
                      }
                      className="bg-[#141417] border border-[#26262B] rounded-md px-3 py-2 text-sm focus:outline-none focus:border-[#8B5CF6]"
                    />
                    <select
                      value={z.zone_type}
                      onChange={(e) =>
                        updateZone(z.localId, {
                          zone_type: e.target.value as ZoneType,
                        })
                      }
                      className="bg-[#141417] border border-[#26262B] rounded-md px-3 py-2 text-sm focus:outline-none focus:border-[#8B5CF6]"
                    >
                      {(Object.keys(ZONE_TYPE_LABELS) as ZoneType[]).map((type) => (
                        <option key={type} value={type}>
                          {ZONE_TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={z.staff_count}
                      onChange={(e) =>
                        updateZone(z.localId, { staff_count: Number(e.target.value) })
                      }
                      aria-label="Staff count"
                      className="bg-[#141417] border border-[#26262B] rounded-md px-3 py-2 text-sm focus:outline-none focus:border-[#8B5CF6]"
                    />
                    <button
                      type="button"
                      onClick={() => removeZone(z.localId)}
                      aria-label="Remove zone"
                      className="flex items-center justify-center p-2 rounded-md border border-[#26262B] text-zinc-400 hover:text-red-400 hover:border-red-500/40 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {z.zone_type === "custom" && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-mono uppercase text-[#C4B5FD]">
                        Custom Destination Label *
                      </label>
                      <input
                        type="text"
                        required
                        value={z.custom_label}
                        onChange={(e) =>
                          updateZone(z.localId, { custom_label: e.target.value })
                        }
                        placeholder="e.g. VIP Lounge, Parking Gate B, Workshop Room 3, Medical Tent"
                        className="w-full bg-[#141417] border border-[#8B5CF6]/40 rounded-md px-3 py-2 text-sm focus:outline-none focus:border-[#8B5CF6]"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#26262B] bg-[#0D0D0F] hover:border-zinc-500 text-sm text-zinc-300 transition"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <button
                type="button"
                disabled={submitting || isAuthenticated === false}
                onClick={handleCreateEvent}
                className="inline-flex items-center gap-2 bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-60 text-white font-medium px-5 py-2.5 rounded-lg text-sm transition"
              >
                {submitting ? "Creating Event..." : "Launch Event & Generate Kit"}
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && createdEvent && (
          <div className="space-y-6">
            <div className="bg-[#141417] border border-emerald-500/40 rounded-xl p-6 space-y-4 print:hidden">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono uppercase">
                <CheckCircle2 className="w-4 h-4" /> Event Saved to Supabase
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold">{createdEvent.title}</h2>
                  <p className="text-sm text-zinc-400">{createdEvent.venue}</p>
                </div>
                <div className="bg-[#0D0D0F] border border-[#26262B] rounded-lg px-4 py-3 flex items-center gap-3">
                  <div>
                    <p className="text-[10px] font-mono text-zinc-400 uppercase">
                      Volunteer Join Code
                    </p>
                    <p className="text-2xl font-mono font-bold tracking-[0.2em] text-emerald-400">
                      {createdEvent.volunteer_join_code}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#26262B] bg-[#141417] hover:border-zinc-500 text-xs text-zinc-200 transition"
                  >
                    {copied ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <a
                  href={`/events/${createdEvent.id}`}
                  className="inline-flex items-center gap-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-medium px-4 py-2 rounded-lg text-sm transition"
                >
                  Open Command Center <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#26262B] bg-[#0D0D0F] hover:border-zinc-500 text-sm text-zinc-200 transition"
                >
                  <Printer className="w-4 h-4" /> Print QR Standee Posters
                </button>
                <a
                  href="/events"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#26262B] bg-[#0D0D0F] hover:border-zinc-500 text-sm text-zinc-300 transition"
                >
                  Events Hub
                </a>
              </div>
            </div>

            {/* Printable QR Standees */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {zones
                .filter((z) => resolveZoneName(z).length > 0)
                .map((z) => {
                  const displayName = resolveZoneName(z);
                  const displayType =
                    z.zone_type === "custom" && z.custom_label.trim()
                      ? z.custom_label.trim()
                      : ZONE_TYPE_LABELS[z.zone_type];
                  return (
                    <div
                      key={z.localId}
                      className="bg-[#141417] border border-[#26262B] rounded-xl p-5 flex items-center gap-4 print:bg-white print:text-black print:border-zinc-400 print:break-inside-avoid"
                    >
                      {qrUrl && (
                        <img
                          src={qrUrl}
                          alt={`QR code for ${displayName}`}
                          className="w-24 h-24 rounded-lg bg-white p-1 shrink-0 border border-zinc-300"
                        />
                      )}
                      <div className="min-w-0 space-y-1">
                        <p className="text-[10px] font-mono uppercase tracking-widest text-[#8B5CF6] print:text-black">
                          CrowdPulse // {displayType}
                        </p>
                        <h3 className="text-base font-semibold truncate">{displayName}</h3>
                        <p className="text-xs text-zinc-400 print:text-zinc-700">
                          {createdEvent.title}
                        </p>
                        <p className="text-xs font-mono">
                          Join Code:{" "}
                          <strong className="tracking-widest">
                            {createdEvent.volunteer_join_code}
                          </strong>
                        </p>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}