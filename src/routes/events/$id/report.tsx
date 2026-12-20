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
  Star,
} from "lucide-react";
import { AuthControls } from "@/components/AuthControls";
import type { EventFeedback } from "@/lib/crowdTypes";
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
  const [feedback, setFeedback] = useState<EventFeedback[]>([]);
  const [claimsAvailable, setClaimsAvailable] = useState(false);
  const [totalClaims, setTotalClaims] = useState(0);
  const [claimsByLogId, setClaimsByLogId] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadReport() {
      const [evRes, zRes, lRes, fbRes, claimsRes] = await Promise.all([
        supabase.from("events").select("*").eq("id", eventId).single(),
        supabase.from("zones").select("*").eq("event_id", eventId),
        supabase
          .from("dispatch_logs")
          .select("*")
          .eq("event_id", eventId)
          .order("created_at", { ascending: false }),
        supabase
          .from("event_feedback")
          .select("*")
          .eq("event_id", eventId)
          .order("updated_at", { ascending: false }),
        supabase
          .from("voucher_claims")
          .select("dispatch_log_id")
          .eq("event_id", eventId),
      ]);

      if (evRes.data) setEvent(evRes.data as EventInfo);
      if (zRes.data) setZones(zRes.data as ZoneRow[]);
      if (lRes.data) setLogs(lRes.data as LogRow[]);
      if (!fbRes.error && fbRes.data) setFeedback(fbRes.data as EventFeedback[]);

      // voucher_claims SELECT is granted to authenticated only; degrade gracefully if denied.
      if (!claimsRes.error && claimsRes.data) {
        const rows = claimsRes.data as Array<{ dispatch_log_id: string }>;
        const counts = new Map<string, number>();
        for (const row of rows) {
          counts.set(row.dispatch_log_id, (counts.get(row.dispatch_log_id) ?? 0) + 1);
        }
        setClaimsAvailable(true);
        setTotalClaims(rows.length);
        setClaimsByLogId(counts);
      } else {
        setClaimsAvailable(false);
        setTotalClaims(0);
        setClaimsByLogId(new Map());
      }

      setLoading(false);
    }
    loadReport();
  }, [eventId]);

  const stats = useMemo(() => {
    const totalRecovered = logs.reduce(
      (sum, l) => sum + Number(l.recovered_revenue_inr || 0),
      0,
    );
    const totalDispatches = logs.filter((l) => l.action_type === "STAFF_DISPATCH").length;
    const totalVouchers = logs.filter((l) => l.action_type === "FLASH_VOUCHER").length;
    const peakZone = [...zones].sort((a, b) => b.stress_index - a.stress_index)[0];

    return { totalRecovered, totalDispatches, totalVouchers, peakZone };
  }, [logs, zones]);

  const feedbackStats = useMemo(() => {
    const total = feedback.length;
    const avg =
      total > 0
        ? feedback.reduce((sum, item) => sum + Number(item.rating || 0), 0) / total
        : 0;
    const distribution = [5, 4, 3, 2, 1].map((star) => {
      const count = feedback.filter((item) => item.rating === star).length;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return { star, count, pct };
    });
    return { total, avg, distribution };
  }, [feedback]);

  const aiSummary = useMemo(() => {
    if (!event) return "";
    const zoneText = stats.peakZone
      ? `Highest load occurred at ${stats.peakZone.name} (peak stress ${stats.peakZone.stress_index}/100).`
      : "Zone telemetry was recorded normally throughout the event.";
    return `${event.title} at ${event.venue} served an estimated ${event.expected_attendance.toLocaleString()} attendees. ${zoneText} CrowdPulse executed ${stats.totalDispatches} staff dispatches and triggered ${stats.totalVouchers} voucher nudges, protecting approximately ₹${stats.totalRecovered.toLocaleString()} in vendor revenue.`;
  }, [event, stats]);

  const exportCsv = () => {
    const header = "Timestamp,Action Type,Details,Recovered Revenue (INR)\n";
    const rows = logs
      .map(
        (l) =>
          `"${new Date(l.created_at).toISOString()}","${l.action_type}","${(
            l.details || ""
          ).replace(/"/g, '""')}",${l.recovered_revenue_inr || 0}`,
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
    if (stress <= 39)
      return {
        label: "A",
        color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
      };
    if (stress <= 70)
      return {
        label: "B",
        color: "text-amber-400 border-amber-500/30 bg-amber-500/10",
      };
    return {
      label: "C",
      color: "text-red-400 border-red-500/30 bg-red-500/10",
    };
  };

  return (
    <div className="min-h-screen bg-transparent text-white p-6 md:p-10 print:bg-white print:text-slate-900 print:h-auto print:min-h-0 print:overflow-visible print:p-4">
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

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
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
          <div className="bg-[#141417] border border-blue-500/30 rounded-xl p-4">
            <p className="text-[11px] font-mono text-blue-300 uppercase">Voucher Nudges</p>
            <p className="text-2xl font-semibold text-blue-400 mt-1">{stats.totalVouchers}</p>
          </div>
          <div className="bg-[#141417] border border-blue-500/30 rounded-xl p-4">
            <p className="text-[11px] font-mono text-blue-300 uppercase">Vouchers Claimed</p>
            <p className="text-2xl font-semibold text-blue-300 mt-1">
              {claimsAvailable ? totalClaims : "—"}
            </p>
          </div>
          <div className="bg-[#141417] border border-[#26262B] rounded-xl p-4 col-span-2 lg:col-span-1">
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

        {/* #9 Attendee Feedback Section (unclipped for PDF export) */}
        <div className="bg-[#141417] border border-[#26262B] rounded-xl p-5 space-y-4 print:overflow-visible print:max-h-none print:h-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-mono uppercase text-zinc-300 flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-400" /> Attendee Feedback
            </h2>
            <span className="text-xs font-mono text-zinc-400">
              {feedbackStats.total > 0
                ? `${feedbackStats.avg.toFixed(1)} / 5 (${feedbackStats.total} review${feedbackStats.total === 1 ? "" : "s"})`
                : "No reviews yet"}
            </span>
          </div>

          {feedbackStats.total > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-4 items-center bg-[#0D0D0F] border border-[#26262B] rounded-lg p-4">
              <div className="text-center space-y-1">
                <p className="text-3xl font-semibold text-amber-300">
                  {feedbackStats.avg.toFixed(1)}
                </p>
                <p className="text-[11px] font-mono text-zinc-500 uppercase">out of 5.0</p>
              </div>
              <div className="space-y-1.5">
                {feedbackStats.distribution.map((row) => (
                  <div key={row.star} className="flex items-center gap-2.5 text-xs">
                    <span className="w-8 font-mono text-zinc-400">{row.star}★</span>
                    <div className="flex-1 h-2 rounded-full bg-[#141417] overflow-hidden">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono text-zinc-500">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {feedback.length > 0 ? (
            <div className="space-y-2 print:overflow-visible print:max-h-none print:h-auto">
              {feedback.map((item) => (
                <div
                  key={item.id}
                  className="feedback-row bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-3 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-white">
                      {item.attendee_name || "Attendee"}
                    </span>
                    <div className="flex items-center gap-2 font-mono text-zinc-500">
                      <span className="text-amber-300">
                        {"★".repeat(Math.max(0, Math.min(5, item.rating)))}
                      </span>
                      <span>{new Date(item.updated_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                  {item.comment && <p className="text-xs text-zinc-300">{item.comment}</p>}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs font-mono text-zinc-500">
              No attendee star ratings or comments have been submitted yet.
            </p>
          )}
        </div>

        <div className="bg-[#141417] border border-[#26262B] rounded-xl p-5 space-y-3 print:overflow-visible print:max-h-none print:h-auto">
          <h2 className="text-sm font-mono uppercase text-zinc-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" /> Dispatch & Audit Log ({logs.length})
          </h2>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1 print:max-h-none print:h-auto print:overflow-visible print:pr-0">
            {logs.map((l) => {
              const claimCount = claimsByLogId.get(l.id) ?? 0;
              return (
                <div
                  key={l.id}
                  className="audit-log-row flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <span
                      className={`font-mono mr-2 px-1.5 py-0.5 rounded border text-[10px] ${
                        l.action_type === "FLASH_VOUCHER"
                          ? "border-blue-500/40 bg-blue-500/15 text-blue-300"
                          : "border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#C4B5FD]"
                      }`}
                    >
                      {l.action_type === "FLASH_VOUCHER" ? "VOUCHER" : l.action_type}
                    </span>
                    <span className="text-zinc-300">{l.details || "Action recorded"}</span>
                    {claimsAvailable && l.action_type === "FLASH_VOUCHER" && (
                      <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded border border-blue-500/40 bg-blue-500/15 text-[10px] font-mono text-blue-300">
                        {claimCount} claimed
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-zinc-500 shrink-0">
                    {Number(l.recovered_revenue_inr) > 0 && (
                      <span className="text-emerald-400">+₹{l.recovered_revenue_inr}</span>
                    )}
                    <span>{new Date(l.created_at).toLocaleTimeString()}</span>
                  </div>
                </div>
              );
            })}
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
