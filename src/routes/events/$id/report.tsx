import { useEffect, useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  FileDown,
  Printer,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";
import { AuthControls } from "@/components/AuthControls";
import { supabase } from "../../../lib/supabase";

interface EventInfo {
  id: string;
  title: string;
  venue: string;
  status: string;
  start_time: string;
  end_time: string | null;
  expected_attendance: number;
}

interface ZoneRow {
  id: string;
  name: string;
  zone_type: string;
  staff_count: number;
  stress_index: number;
}

interface LogRow {
  id: string;
  zone_id: string | null;
  action_type: string;
  details: string | null;
  recovered_revenue_inr: number;
  created_at: string;
}

export const Route = createFileRoute("/events/$id/report")({
  component: () => {
    const { id } = Route.useParams();
    return <EventReportPage eventId={id} />;
  },
});

function EventReportPage({ eventId }: { eventId: string }) {
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [zones, setZones] = useState<ZoneRow[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadReport() {
      const [{ data: ev }, { data: zData }, { data: lData }] = await Promise.all([
        supabase.from("events").select("*").eq("id", eventId).single(),
        supabase.from("zones").select("*").eq("event_id", eventId),
        supabase
          .from("dispatch_logs")
          .select("*")
          .eq("event_id", eventId)
          .order("created_at", { ascending: false }),
      ]);

      if (ev) setEvent(ev as EventInfo);
      if (zData) setZones(zData as ZoneRow[]);
      if (lData) setLogs(lData as LogRow[]);
      setLoading(false);
    }
    loadReport();
  }, [eventId]);

  const stats = useMemo(() => {
    const totalRecovered = logs.reduce(
      (sum, l) => sum + Number(l.recovered_revenue_inr || 0),
      0
    );
    const totalDispatches = logs.filter((l) => l.action_type === "STAFF_DISPATCH").length;
    const totalVouchers = logs.filter((l) => l.action_type === "FLASH_VOUCHER").length;
    const peakZone = [...zones].sort((a, b) => b.stress_index - a.stress_index)[0];

    return { totalRecovered, totalDispatches, totalVouchers, peakZone };
  }, [logs, zones]);

  const aiSummary = useMemo(() => {
    if (!event) return "";
    const zoneText = stats.peakZone
      ? `Highest load occurred at ${stats.peakZone.name} (peak stress ${stats.peakZone.stress_index}/100).`
      : "Zone telemetry was recorded normally throughout the event.";
    return `${event.title} at ${event.venue} served an estimated ${event.expected_attendance.toLocaleString()} attendees. ${zoneText} CrowdPulse executed ${stats.totalDispatches} staff dispatches and triggered ${stats.totalVouchers} Flash QR voucher nudges, protecting approximately ₹${stats.totalRecovered.toLocaleString()} in vendor revenue.`;
  }, [event, stats]);

  const exportCsv = () => {
    const header = "Timestamp,Action Type,Details,Recovered Revenue (INR)\n";
    const rows = logs
      .map(
        (l) =>
          `"${new Date(l.created_at).toISOString()}","${l.action_type}","${(
            l.details || ""
          ).replace(/"/g, '""')}",${l.recovered_revenue_inr || 0}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `crowdpulse-report-${eventId.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0D0F] text-zinc-400 flex items-center justify-center font-mono text-sm">
        Generating post-event review report...
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-[#0D0D0F] text-zinc-300 flex items-center justify-center text-sm">
        Event report not found.
      </div>
    );
  }

  const getGrade = (stress: number) => {
    if (stress <= 39) return { label: "A", color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10" };
    if (stress <= 70) return { label: "B", color: "text-amber-400 border-amber-500/30 bg-amber-500/10" };
    return { label: "C", color: "text-red-400 border-red-500/30 bg-red-500/10" };
  };

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-white p-6 md:p-10 print:h-auto print:min-h-0 print:overflow-visible print:p-4">
      <div className="max-w-5xl mx-auto space-y-6 print:max-w-none print:overflow-visible">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
          <a
            href="/events"
            className="inline-flex items-center gap-2 text-xs font-mono text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Events Hub
          </a>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-2 bg-[#141417] border border-[#26262B] hover:border-zinc-500 px-3.5 py-2 rounded-lg text-xs font-medium transition"
            >
              <FileDown className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 bg-[#8B5CF6] hover:bg-[#7C3AED] px-3.5 py-2 rounded-lg text-xs font-medium transition"
            >
              <Printer className="w-3.5 h-3.5" /> Save PDF Report
            </button>
            <AuthControls />
          </div>
        </div>

        <div className="bg-[#141417] border border-[#26262B] rounded-xl p-6 space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 uppercase">
            <CheckCircle2 className="w-3.5 h-3.5" /> Post-Event Review Report
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">{event.title}</h1>
          <p className="text-sm text-zinc-400">
            {event.venue} • {new Date(event.start_time).toLocaleDateString()} • ~
            {event.expected_attendance.toLocaleString()} attendees
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[#141417] border border-[#26262B] rounded-xl p-4">
            <p className="text-[11px] font-mono text-zinc-400 uppercase">Recovered Revenue</p>
            <p className="text-2xl font-semibold text-emerald-400 mt-1">
              ₹{stats.totalRecovered.toLocaleString()}
            </p>
          </div>
          <div className="bg-[#141417] border border-[#26262B] rounded-xl p-4">
            <p className="text-[11px] font-mono text-zinc-400 uppercase">Staff Dispatches</p>
            <p className="text-2xl font-semibold mt-1">{stats.totalDispatches}</p>
          </div>
          <div className="bg-[#141417] border border-[#26262B] rounded-xl p-4">
            <p className="text-[11px] font-mono text-zinc-400 uppercase">Flash QR Nudges</p>
            <p className="text-2xl font-semibold mt-1">{stats.totalVouchers}</p>
          </div>
          <div className="bg-[#141417] border border-[#26262B] rounded-xl p-4">
            <p className="text-[11px] font-mono text-zinc-400 uppercase">Peak Stress Zone</p>
            <p className="text-sm font-medium mt-2 truncate">
              {stats.peakZone ? `${stats.peakZone.name} (${stats.peakZone.stress_index})` : "—"}
            </p>
          </div>
        </div>

        <div className="bg-[#141417] border border-[#8B5CF6]/40 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-[#8B5CF6] uppercase">
            <Sparkles className="w-3.5 h-3.5" /> Automated Event Recap
          </div>
          <p className="text-sm text-zinc-200 leading-relaxed">{aiSummary}</p>
        </div>

        <div className="bg-[#141417] border border-[#26262B] rounded-xl p-5 space-y-4 print:overflow-visible print:max-h-none print:h-auto">
          <h2 className="text-sm font-mono uppercase text-zinc-300 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#8B5CF6]" /> Zone & Vendor Scorecard
          </h2>
          <div className="overflow-x-auto print:overflow-visible print:max-h-none print:h-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] font-mono uppercase text-zinc-500 border-b border-[#26262B]">
                <tr>
                  <th className="py-2 pr-4">Zone / Stall</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Staff (c)</th>
                  <th className="py-2 pr-4">Stress Index</th>
                  <th className="py-2">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26262B]">
                {zones.map((z) => {
                  const grade = getGrade(z.stress_index);
                  return (
                    <tr key={z.id}>
                      <td className="py-3 pr-4 font-medium">{z.name}</td>
                      <td className="py-3 pr-4 text-zinc-400 capitalize">{z.zone_type}</td>
                      <td className="py-3 pr-4 font-mono">{z.staff_count}</td>
                      <td className="py-3 pr-4 font-mono">{z.stress_index}/100</td>
                      <td className="py-3">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-md border text-xs font-mono font-bold ${grade.color}`}
                        >
                          {grade.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {zones.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-zinc-500 text-xs font-mono">
                      No zones recorded for this event.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-[#141417] border border-[#26262B] rounded-xl p-5 space-y-3 print:overflow-visible print:max-h-none print:h-auto">
          <h2 className="text-sm font-mono uppercase text-zinc-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" /> Dispatch & Audit Log ({logs.length})
          </h2>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1 print:max-h-none print:h-auto print:overflow-visible print:pr-0">
            {logs.map((l) => (
              <div
                key={l.id}
                className="audit-log-row flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <span className="font-mono text-[#8B5CF6] mr-2">[{l.action_type}]</span>
                  <span className="text-zinc-300">{l.details || "Action recorded"}</span>
                </div>
                <div className="flex items-center gap-3 font-mono text-zinc-500 shrink-0">
                  {Number(l.recovered_revenue_inr) > 0 && (
                    <span className="text-emerald-400">+₹{l.recovered_revenue_inr}</span>
                  )}
                  <span>{new Date(l.created_at).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
            {logs.length === 0 && (
              <p className="text-xs font-mono text-zinc-500">
                No dispatch or stress events were logged yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}