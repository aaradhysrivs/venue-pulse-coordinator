import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Copy,
  FileBarChart,
  IndianRupee,
  Minus,
  Plus,
  Radio,
  Ticket,
  Users,
} from "lucide-react";
import { supabase } from "../../../lib/supabase";

type EventStatus = "live" | "upcoming" | "ended";
type ZoneType = "gate" | "food" | "stage" | "helpdesk" | "expo" | "merch";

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

function clampStress(value: number): number {
  return Math.max(5, Math.min(98, Math.round(value)));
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
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [zones, setZones] = useState<ZoneRow[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Transfer bar state
  const [fromZoneId, setFromZoneId] = useState("");
  const [toZoneId, setToZoneId] = useState("");

  // Inline add zone form
  const [showAddZone, setShowAddZone] = useState(false);
  const [newZoneName, setNewZoneName] = useState("");
  const [newZoneType, setNewZoneType] = useState<ZoneType>("expo");
  const [newZoneStaff, setNewZoneStaff] = useState("3");

  useEffect(() => {
    let active = true;
    async function load() {
      setErrorMsg(null);
      const [evRes, zRes, lRes] = await Promise.all([
        supabase.from("events").select("*").eq("id", eventId).maybeSingle(),
        supabase.from("zones").select("*").eq("event_id", eventId).order("name"),
        supabase
          .from("dispatch_logs")
          .select("*")
          .eq("event_id", eventId)
          .order("created_at", { ascending: false }),
      ]);

      if (!active) return;

      const err = evRes.error || zRes.error || lRes.error;
      if (err) setErrorMsg(err.message);

      if (evRes.data) setEvent(evRes.data as EventInfo);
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
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [eventId]);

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
    }
    setBusyId(null);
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
      setLogs((prev) => [data as LogRow, ...prev]);
    }
  };

  const handleAdjustStaff = async (zone: ZoneRow, delta: number) => {
    const nextStaff = Math.max(0, zone.staff_count + delta);
    if (nextStaff === zone.staff_count) return;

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

    const estRecovery = delta > 0 && zone.stress_index >= 40 ? 400 : 0;
    await pushLog(
      zone.id,
      "STAFF_DISPATCH",
      `${delta > 0 ? "Added" : "Released"} ${Math.abs(delta)} staff at ${zone.name} (${zone.staff_count} -> ${nextStaff}).`,
      estRecovery,
    );
    setBusyId(null);
  };

  const handleFlashVoucher = async (zone: ZoneRow) => {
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

    await pushLog(
      zone.id,
      "FLASH_VOUCHER",
      `Triggered flash voucher diversion from ${zone.name} (est. demo recovery).`,
      1200,
    );
    setBusyId(null);
  };

  const handleTransfer = async () => {
    const source = zones.find((z) => z.id === fromZoneId);
    const target = zones.find((z) => z.id === toZoneId);
    if (!source || !target || source.id === target.id) return;
    if (source.staff_count < 1) {
      setErrorMsg(`${source.name} has no staff left to transfer.`);
      return;
    }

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

    const estRecovery = target.stress_index >= 40 ? 500 : 0;
    await pushLog(
      target.id,
      "STAFF_DISPATCH",
      `Transferred 1 staff: ${source.name} -> ${target.name}.`,
      estRecovery,
    );
    setBusyId(null);
  };

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZoneName.trim()) return;
    setErrorMsg(null);
    setBusyId("add-zone");

    const { data, error } = await supabase
      .from("zones")
      .insert({
        event_id: eventId,
        name: newZoneName.trim(),
        zone_type: newZoneType,
        staff_count: Math.max(0, Number(newZoneStaff) || 0),
        stress_index: 25,
      })
      .select()
      .single();

    if (error || !data) {
      setErrorMsg(error?.message ?? "Could not add zone.");
    } else {
      setZones((prev) => [...prev, data as ZoneRow]);
      setNewZoneName("");
      setNewZoneStaff("3");
      setShowAddZone(false);
    }
    setBusyId(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0D0F] text-white p-10 flex items-center justify-center">
        <p className="text-sm font-mono text-zinc-400">Loading event command center...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-[#0D0D0F] text-white p-10 flex flex-col items-center justify-center gap-4">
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
    <div className="min-h-screen bg-[#0D0D0F] text-white p-6 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="bg-[#141417] border border-[#26262B] rounded-xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <a
                href="/events"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Events Hub
              </a>
              <div className="flex flex-wrap items-center gap-3">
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
              </div>
              <p className="text-xs text-zinc-400">{event.venue}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-[#26262B] bg-[#0D0D0F] p-0.5">
                {(["upcoming", "live", "ended"] as EventStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={busyId === "status"}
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
              <a
                href={`/events/${event.id}/report`}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#26262B] bg-[#0D0D0F] hover:border-[#8B5CF6] text-xs font-medium text-zinc-100 transition"
              >
                <FileBarChart className="w-4 h-4 text-[#8B5CF6]" /> View Review Report
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#0D0D0F] border border-[#26262B] rounded-lg p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-400">
                <Users className="w-3.5 h-3.5 text-[#8B5CF6]" /> Expected Attendance
              </p>
              <p className="text-2xl font-semibold mt-1">
                {Number(event.expected_attendance || 0).toLocaleString("en-IN")}
              </p>
            </div>
            <div className="bg-[#0D0D0F] border border-[#26262B] rounded-lg p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-400">
                <Users className="w-3.5 h-3.5 text-emerald-400" /> Assigned Staff
              </p>
              <p className="text-2xl font-semibold mt-1">{kpis.totalStaff}</p>
            </div>
            <div className="bg-[#0D0D0F] border border-[#26262B] rounded-lg p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-400">
                <Activity className="w-3.5 h-3.5 text-amber-400" /> Avg Stress Index
              </p>
              <p className="text-2xl font-semibold mt-1">{Math.round(kpis.avgStress)}</p>
            </div>
            <div className="bg-[#0D0D0F] border border-[#26262B] rounded-lg p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-zinc-400">
                <IndianRupee className="w-3.5 h-3.5 text-emerald-400" /> Recovered Revenue
              </p>
              <p className="text-2xl font-semibold mt-1">
                ₹{kpis.recovered.toLocaleString("en-IN")}
              </p>
            </div>
          </div>
        </header>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <main className="grid grid-cols-1 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-6">
          {/* Left: Zones & Staff Reallocation */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-mono uppercase tracking-widest text-zinc-300">
                Live Zones ({zones.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowAddZone((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#26262B] bg-[#141417] hover:border-zinc-500 text-xs text-zinc-200 transition"
              >
                <Plus className="w-3.5 h-3.5" /> Add Zone
              </button>
            </div>

            {showAddZone && (
              <form
                onSubmit={handleAddZone}
                className="bg-[#141417] border border-[#26262B] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-[1fr_140px_90px_auto] gap-2.5"
              >
                <input
                  type="text"
                  required
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  placeholder="Zone name"
                  className="bg-[#0D0D0F] border border-[#26262B] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                />
                <select
                  value={newZoneType}
                  onChange={(e) => setNewZoneType(e.target.value as ZoneType)}
                  className="bg-[#0D0D0F] border border-[#26262B] rounded-md px-2.5 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                >
                  <option value="gate">Entry Gate</option>
                  <option value="food">Food Court</option>
                  <option value="stage">Stage</option>
                  <option value="helpdesk">Help Desk</option>
                  <option value="expo">Expo</option>
                  <option value="merch">Merch</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={newZoneStaff}
                  onChange={(e) => setNewZoneStaff(e.target.value)}
                  className="bg-[#0D0D0F] border border-[#26262B] rounded-md px-2.5 py-2 text-xs focus:outline-none focus:border-[#8B5CF6]"
                />
                <button
                  type="submit"
                  disabled={busyId === "add-zone"}
                  className="px-3.5 py-2 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-medium transition"
                >
                  Save
                </button>
              </form>
            )}

            {zones.length >= 2 && (
              <div className="bg-[#141417] border border-[#26262B] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 shrink-0">
                  <ArrowRightLeft className="w-3.5 h-3.5 text-[#8B5CF6]" /> TRANSFER 1:
                </span>
                <select
                  value={fromZoneId}
                  onChange={(e) => setFromZoneId(e.target.value)}
                  className="flex-1 bg-[#0D0D0F] border border-[#26262B] rounded-md px-2.5 py-1.5 text-xs"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.staff_count} staff)
                    </option>
                  ))}
                </select>
                <span className="text-xs text-zinc-500 text-center">to</span>
                <select
                  value={toZoneId}
                  onChange={(e) => setToZoneId(e.target.value)}
                  className="flex-1 bg-[#0D0D0F] border border-[#26262B] rounded-md px-2.5 py-1.5 text-xs"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.staff_count} staff)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busyId === "transfer" || fromZoneId === toZoneId}
                  onClick={handleTransfer}
                  className="px-3.5 py-1.5 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-50 text-xs font-medium transition shrink-0"
                >
                  Move Staff
                </button>
              </div>
            )}

            {zones.length === 0 ? (
              <div className="bg-[#141417] border border-[#26262B] rounded-xl p-8 text-center text-sm text-zinc-400">
                No zones configured yet. Click <strong>Add Zone</strong> above to start tracking staff.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {zones.map((z) => {
                  const tone = stressTone(z.stress_index);
                  return (
                    <div
                      key={z.id}
                      className="bg-[#141417] border border-[#26262B] rounded-xl p-4 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-mono uppercase text-zinc-400">
                            {z.zone_type}
                          </p>
                          <h3 className="text-base font-semibold">{z.name}</h3>
                        </div>
                        <span
                          className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${tone.badge}`}
                        >
                          {tone.label} ({z.stress_index})
                        </span>
                      </div>

                      <div className="h-2 rounded-full bg-[#0D0D0F] overflow-hidden">
                        <div
                          className={`h-full transition-all ${tone.bar}`}
                          style={{ width: `${Math.min(100, Math.max(0, z.stress_index))}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="inline-flex items-center gap-2 bg-[#0D0D0F] border border-[#26262B] rounded-lg px-2 py-1">
                          <button
                            type="button"
                            disabled={busyId === z.id || z.staff_count === 0}
                            onClick={() => handleAdjustStaff(z, -1)}
                            aria-label={`Remove staff from ${z.name}`}
                            className="p-1 rounded hover:bg-zinc-800 disabled:opacity-40"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-mono w-16 text-center">
                            {z.staff_count} staff
                          </span>
                          <button
                            type="button"
                            disabled={busyId === z.id}
                            onClick={() => handleAdjustStaff(z, 1)}
                            aria-label={`Add staff to ${z.name}`}
                            className="p-1 rounded hover:bg-zinc-800 disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={busyId === z.id}
                          onClick={() => handleFlashVoucher(z)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 text-xs transition"
                        >
                          <Ticket className="w-3.5 h-3.5" /> Flash Voucher
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right: Dispatch Audit Log */}
          <aside className="bg-[#141417] border border-[#26262B] rounded-xl p-4 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-mono uppercase tracking-widest text-zinc-300">
                Ops Audit Log
              </h2>
              <span className="text-xs font-mono text-zinc-500">{logs.length} events</span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Revenue figures on dispatches and vouchers use estimated demo values for testing reports.
            </p>
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {logs.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  No dispatches yet. Adjust zone staff or trigger a flash voucher to log an action.
                </p>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-[#0D0D0F] border border-[#26262B] rounded-lg p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                          log.action_type === "FLASH_VOUCHER"
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                            : "border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#C4B5FD]"
                        }`}
                      >
                        {log.action_type}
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
          </aside>
        </main>
      </div>
    </div>
  );
}