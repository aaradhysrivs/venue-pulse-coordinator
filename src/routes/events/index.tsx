import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import {
  AlertCircle,
  Plus,
  Radio,
  Calendar,
  CheckCircle2,
  ArrowRight,
  FileBarChart,
  Compass,
  Play,
  Trash2,
} from "lucide-react";
import { AuthControls } from "@/components/AuthControls";
import { SpotlightCard } from "@/components/fx/SpotlightCard";
import {
  deleteEventWithDependents,
  isDemoEvent,
  launchOrOpenLiveDemoEvent,
} from "@/lib/crowdTypes";
import { supabase } from "../../lib/supabase";

type EventStatus = "live" | "upcoming" | "ended";
type UserRole = "organizer" | "attendee";

interface EventItem {
  id: string;
  title: string;
  venue: string;
  status: EventStatus;
  start_time: string;
  expected_attendance: number;
  volunteer_join_code: string;
}

export const Route = createFileRoute("/events/")({
  component: EventsPage,
});

function EventsPage() {
  const navigate = useNavigate();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filter, setFilter] = useState<"all" | EventStatus>("all");
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<UserRole>("organizer");
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const readRole = (metadata: Record<string, unknown> | undefined): UserRole =>
      metadata?.["role"] === "attendee" ? "attendee" : "organizer";

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setRole(readRole(data.session?.user?.user_metadata));
      })
      .catch(() => {
        if (active) setRole("organizer");
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setRole(readRole(session?.user?.user_metadata));
    });

    async function loadEvents() {
      const { data, error } = await supabase
        .from("events")
        .select("*")
        .order("created_at", { ascending: false });

      if (active && !error && data) setEvents(data as EventItem[]);
      if (active) setLoading(false);
    }
    loadEvents();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleLaunchDemo = async () => {
    if (launchingDemo) return;
    setErrorMsg(null);
    setLaunchingDemo(true);
    const { eventId, error } = await launchOrOpenLiveDemoEvent();
    setLaunchingDemo(false);

    if (error || !eventId) {
      setErrorMsg(error ?? "Could not launch Live Demo event.");
      return;
    }

    await navigate({ to: "/events/$id", params: { id: eventId } });
  };

  const handleDeleteEvent = async (ev: EventItem) => {
    if (ev.status === "live") {
      setErrorMsg("Live events cannot be deleted — end the event first.");
      return;
    }

    const confirmed = window.confirm(
      `Delete "${ev.title}" permanently? This removes its zones, logs, and attendee activity.`,
    );
    if (!confirmed) return;

    setErrorMsg(null);
    setDeletingId(ev.id);
    const { error } = await deleteEventWithDependents(ev.id);
    setDeletingId(null);

    if (error) {
      setErrorMsg(error);
      return;
    }

    setEvents((prev) => prev.filter((item) => item.id !== ev.id));
  };

  const filtered = filter === "all" ? events : events.filter((e) => e.status === filter);
  const isAttendee = role === "attendee";

  const badgeStyles: Record<EventStatus, string> = isAttendee
    ? {
        live: "bg-emerald-50 text-emerald-700 border-emerald-200",
        upcoming: "bg-amber-50 text-amber-700 border-amber-200",
        ended: "bg-slate-100 text-slate-600 border-slate-200",
      }
    : {
        live: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
        upcoming: "bg-amber-500/15 text-amber-400 border-amber-500/30",
        ended: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
      };

  return (
    <div
      className={`min-h-screen bg-transparent p-6 md:p-10 transition-colors duration-500 ${
        isAttendee ? "text-[#0F172A]" : "text-white"
      }`}
    >
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p
              className={`text-xs font-mono tracking-widest uppercase ${
                isAttendee ? "text-[#0D9488]" : "text-[#8B5CF6]"
              }`}
            >
              {isAttendee ? "CrowdPulse // Live Crowd Companion" : "CrowdPulse // Events Hub"}
            </p>
            <h1 className="text-3xl font-semibold tracking-tight mt-1">
              {isAttendee ? "Explore Live Events" : "Active & Upcoming Events"}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {!isAttendee && (
              <>
                <button
                  type="button"
                  disabled={launchingDemo}
                  onClick={handleLaunchDemo}
                  className="inline-flex items-center justify-center gap-2 border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-60 text-emerald-300 px-4 py-2.5 rounded-lg text-sm font-medium transition"
                >
                  <Play className="w-4 h-4" />
                  {launchingDemo ? "Launching Demo..." : "Launch Live Demo"}
                </button>
                <a
                  href="/events/new"
                  className="inline-flex items-center justify-center gap-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white px-4 py-2.5 rounded-lg text-sm font-medium transition"
                >
                  <Plus className="w-4 h-4" /> Register Event
                </a>
              </>
            )}
            <AuthControls />
          </div>
        </div>

        {isAttendee && (
          <div className="rounded-2xl border border-white/80 bg-white/75 backdrop-blur-xl p-4 flex items-start gap-3 shadow-lg shadow-slate-200/50">
            <div className="p-2 rounded-lg bg-teal-50 border border-teal-100 shrink-0">
              <Compass className="w-5 h-5 text-[#0D9488]" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#0F172A]">Live Crowd Companion</p>
              <p className="text-xs text-[#475569]">
                Open any event below to find the shortest queues, claim live vouchers,
                bookmark your favorite spots, and view past event recaps.
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
              isAttendee
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Status Filter Tabs with shared-element spring pill */}
        <div className="flex gap-2 flex-wrap">
          {(["all", "live", "upcoming", "ended"] as const).map((tab) => {
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`relative px-3.5 py-1.5 rounded-lg text-xs font-mono uppercase border transition-colors ${
                  active
                    ? isAttendee
                      ? "border-teal-500/40 text-teal-800"
                      : "border-[#8B5CF6] text-white"
                    : isAttendee
                      ? "bg-[#FFFFFF] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]"
                      : "bg-[#141417] border-[#26262B] text-zinc-400 hover:text-white"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="events-filter-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className={`absolute inset-0 rounded-[7px] -z-0 ${
                      isAttendee ? "bg-teal-50" : "bg-[#8B5CF6]/20"
                    }`}
                  />
                )}
                <span className="relative z-10">{tab === "all" ? "All Events" : tab}</span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <p className={`text-sm font-mono ${isAttendee ? "text-[#475569]" : "text-zinc-400"}`}>
            Loading events...
          </p>
        ) : filtered.length === 0 ? (
          <div
            className={`border rounded-xl p-10 text-center space-y-3 ${
              isAttendee
                ? "bg-[#FFFFFF] border-[#E2E8F0] shadow-sm"
                : "bg-[#141417] border-[#26262B]"
            }`}
          >
            <p className={`font-medium ${isAttendee ? "text-[#0F172A]" : "text-zinc-300"}`}>
              No events found in this view.
            </p>
            <p className={`text-xs ${isAttendee ? "text-[#475569]" : "text-zinc-500"}`}>
              {isAttendee
                ? "Check back soon for live events and crowd guidance."
                : "Register your first fest or expo, or launch the moving Live Demo event."}
            </p>
            {!isAttendee && filter === "live" && (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={launchingDemo}
                  onClick={handleLaunchDemo}
                  className="inline-flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-60 text-emerald-300 px-4 py-2 rounded-lg text-xs font-medium transition"
                >
                  <Play className="w-3.5 h-3.5" />
                  {launchingDemo ? "Launching Demo..." : "Launch Live Demo"}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((ev, index) => {
              const targetHref = isAttendee
                ? `/attendee/${ev.id}`
                : ev.status === "ended"
                  ? `/events/${ev.id}/report`
                  : `/events/${ev.id}`;
              const isLiveDemo = ev.status === "live" && isDemoEvent(ev);

              return (
                <motion.div
                  key={ev.id}
                  layout
                  initial={{ opacity: 1, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.3,
                    delay: Math.min(index * 0.04, 0.24),
                    ease: "easeOut",
                  }}
                >
                  <SpotlightCard
                    tone={isAttendee ? "light" : "dark"}
                    shimmer={isLiveDemo && !isAttendee}
                    className={`h-full border p-5 flex flex-col justify-between space-y-5 backdrop-blur-xl transition-colors duration-300 ${
                      isLiveDemo && !isAttendee ? "border-emerald-500/50" : ""
                    } ${
                      isAttendee
                        ? "bg-white/75 border-white/80 hover:border-teal-400 shadow-lg shadow-slate-200/50"
                        : "bg-[#12131A]/75 border-white/10 hover:border-white/25 shadow-xl shadow-black/30"
                    }`}
                  >
                  <div className="relative z-10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${
                            badgeStyles[ev.status]
                          }`}
                        >
                          {ev.status === "live" && <Radio className="w-3 h-3 animate-pulse" />}
                          {ev.status === "upcoming" && <Calendar className="w-3 h-3" />}
                          {ev.status === "ended" && <CheckCircle2 className="w-3 h-3" />}
                          {ev.status}
                        </span>
                        {isLiveDemo && (
                          <span
                            className={`inline-flex items-center gap-1.5 text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${
                              isAttendee
                                ? "border-teal-200 bg-teal-50 text-teal-700"
                                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                                isAttendee ? "bg-[#0D9488]" : "bg-emerald-400"
                              }`}
                            />
                            Live Demo · Auto-Flow
                          </span>
                        )}
                      </div>
                      {!isAttendee && (
                        <span className="text-xs font-mono text-zinc-400">
                          CODE: <strong className="text-white">{ev.volunteer_join_code}</strong>
                        </span>
                      )}
                    </div>

                    <div>
                      <h2 className="text-lg font-semibold leading-snug">{ev.title}</h2>
                      <p
                        className={`text-xs mt-0.5 ${
                          isAttendee ? "text-[#475569]" : "text-zinc-400"
                        }`}
                      >
                        {ev.venue}
                      </p>
                    </div>

                    <div
                      className={`text-xs font-mono ${
                        isAttendee ? "text-[#475569]" : "text-zinc-500"
                      }`}
                    >
                      {new Date(ev.start_time).toLocaleString()} • ~{ev.expected_attendance} attendees
                    </div>
                  </div>

                  <div className="relative z-10 space-y-2">
                    <div className="flex gap-2">
                      <a
                        href={targetHref}
                        className={`flex-1 inline-flex items-center justify-center gap-2 border text-sm font-medium py-2 rounded-lg transition ${
                          isAttendee
                            ? "bg-[#0D9488] hover:bg-[#059669] border-[#0D9488] text-white"
                            : "bg-[#0D0D0F] hover:bg-[#1E1E24] border-[#26262B] text-white"
                        }`}
                      >
                        {isAttendee ? (
                          ev.status === "ended" ? (
                            <>
                              <CheckCircle2 className="w-4 h-4" /> View Event Recap
                            </>
                          ) : (
                            <>
                              <Compass className="w-4 h-4" /> Open Live Companion
                            </>
                          )
                        ) : ev.status === "ended" ? (
                          <>
                            <FileBarChart className="w-4 h-4 text-[#8B5CF6]" /> View Review Report
                          </>
                        ) : (
                          <>
                            Open Command Center <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </a>

                      {!isAttendee && (
                        <button
                          type="button"
                          disabled={ev.status === "live" || deletingId === ev.id}
                          onClick={() => handleDeleteEvent(ev)}
                          title={
                            ev.status === "live"
                              ? "Live events cannot be deleted — end the event first"
                              : `Delete ${ev.title}`
                          }
                          aria-label={
                            ev.status === "live"
                              ? "Live events cannot be deleted"
                              : `Delete ${ev.title}`
                          }
                          className="shrink-0 inline-flex items-center justify-center px-3 py-2 rounded-lg border border-[#26262B] bg-[#0D0D0F] text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-[#26262B] disabled:hover:bg-[#0D0D0F] disabled:hover:text-zinc-400 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {isAttendee && ev.status === "ended" && (
                      <a
                        href={`/events/${ev.id}/report`}
                        className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-[#475569] hover:text-[#0F172A] transition"
                      >
                        <FileBarChart className="w-3.5 h-3.5 text-[#0D9488]" /> Full Event Report
                      </a>
                    )}
                  </div>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
