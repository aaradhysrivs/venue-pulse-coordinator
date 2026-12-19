import { AnimatePresence, MotionConfig } from "framer-motion";
import { ArrowLeftRight, IndianRupee, LogOut, Map as MapIcon, Pause, Play, Timer, Users } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useCrowdSim } from "@/hooks/use-crowd-sim";
import { formatClock, formatInr, kpis, recommend, stressIndex } from "@/lib/crowd/simulation";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { DispatchPanel, LiveLog } from "./DispatchPanel";
import { Inspector } from "./Inspector";
import { PhonePreview } from "./PhonePreview";
import { VenueMap } from "./VenueMap";

export function CommandCenter() {
  const { state, running, toggle, approve, dismiss, adjustStaff, setLambda } = useCrowdSim();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [transferSourceId, setTransferSourceId] = useState<string | "pool" | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (mounted) setUserEmail(data.user?.email ?? null);
      })
      .catch(() => {
        if (mounted) setUserEmail(null);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUserEmail(null);
  };

  const handleTransferStaff = (fromId: string | null, toId: string, count = 1) => {
    if (fromId === toId) return;
    if (fromId) adjustStaff(fromId, -count);
    adjustStaff(toId, count);
  };

  const handleCompleteTransfer = (targetId: string) => {
    if (transferSourceId && transferSourceId !== targetId) {
      const fromId = transferSourceId === "pool" ? null : transferSourceId;
      handleTransferStaff(fromId, targetId, 1);
    }
    setTransferSourceId(null);
  };

  const stress = useMemo(
    () => new Map(state.nodes.map((node) => [node.id, stressIndex(state, node)])),
    [state],
  );
  const recommendations = useMemo(() => recommend(state), [state]);
  const nodeNames = useMemo(() => new Map(state.nodes.map((node) => [node.id, node.name])), [state.nodes]);
  const live = kpis(state);

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col gap-4 p-4 lg:p-6">
        <header className="glass-panel p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <h1 className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
                <img src="/favicon.svg" alt="" className="size-8 rounded-lg" />
                <span>
                  CrowdPulse <span className="tabular font-medium text-primary">// LIVE OPS</span>
                </span>
              </h1>
              <p
                className={cn(
                  "tabular flex min-w-0 items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium tracking-wider",
                  running ? "border-success/30 bg-success/10 text-success" : "border-warning/30 bg-warning/10 text-warning",
                )}
              >
                <span
                  className={cn("size-2 shrink-0 rounded-full", running ? "telemetry-dot bg-success" : "bg-warning")}
                />
                <span className="truncate">
                  {running ? "TELEMETRY ACTIVE (QR + UPI + VOLUNTEER)" : "TELEMETRY PAUSED"}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground">
                {formatClock(state.tick)} IST
              </span>
              <Button variant="outline" size="icon" onClick={toggle} aria-label={running ? "Pause live feed" : "Resume live feed"}>
                {running ? <Pause /> : <Play />}
              </Button>
              <a
                href="/events"
                className="inline-flex items-center rounded-lg border border-[#26262B] bg-[#141417] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500"
              >
                Events
              </a>
              {userEmail ? (
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#26262B] bg-[#141417] px-2.5 py-1 text-xs">
                  <span className="max-w-[140px] truncate text-zinc-300" title={userEmail}>
                    {userEmail}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    aria-label="Sign out"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
                  >
                    <LogOut className="size-3.5" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <a
                  href="/login"
                  className="inline-flex items-center rounded-lg bg-[#8B5CF6] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#7C3AED]"
                >
                  Sign In
                </a>
              )}
              <Button
                variant={phoneOpen ? "default" : "outline"}
                onClick={() => setPhoneOpen((open) => !open)}
                aria-pressed={phoneOpen}
              >
                📱 Attendee Mobile Sync Preview
              </Button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi icon={<Users />} label="Total Venue Attendance" value={live.attendance.toLocaleString("en-IN")} tone="text-primary" />
            <Kpi icon={<Timer />} label="Avg Wait Time (mins)" value={live.avgWait.toFixed(1)} tone="text-warning" />
            <Kpi icon={<ArrowLeftRight />} label="Active Staff Reallocations" value={String(live.reallocations)} tone="text-cobalt" />
            <Kpi icon={<IndianRupee />} label="Recovered Vendor Revenue" value={formatInr(live.revenue)} tone="text-success" />
          </div>
        </header>

        <main className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
          <section className="glass-panel flex min-w-0 flex-col gap-4 p-4" aria-labelledby="map-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="map-heading" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest">
                <MapIcon className="size-4 text-primary" /> Venue Topology
              </h2>
              <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-success" /> Healthy 0–39</li>
                <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-warning" /> Warning 40–70</li>
                <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-destructive" /> Surge 71+</li>
              </ul>
            </div>
            <VenueMap
              state={state}
              stress={stress}
              selectedId={selectedId}
              transferSourceId={transferSourceId}
              onSelect={setSelectedId}
              onStartTransfer={setTransferSourceId}
              onCompleteTransfer={handleCompleteTransfer}
            />
            <Inspector
              state={state}
              stress={stress}
              selectedId={selectedId}
              onAdjustStaff={adjustStaff}
              onTransferStaff={handleTransferStaff}
              onLambda={setLambda}
            />
          </section>

          <div className="flex min-w-0 flex-col gap-4">
            <DispatchPanel
              recommendations={recommendations}
              nodeNames={nodeNames}
              onApprove={approve}
              onDismiss={dismiss}
            />
            <LiveLog log={state.log} />
          </div>
        </main>
      </div>

      <AnimatePresence>
        {phoneOpen && <PhonePreview state={state} stress={stress} onClose={() => setPhoneOpen(false)} />}
      </AnimatePresence>
    </MotionConfig>
  );
}

function Kpi({ icon, label, value, tone }: { icon: ReactNode; label: string; value: string; tone: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/50 px-4 py-3">
      <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        <span className={cn("[&_svg]:size-3.5", tone)}>{icon}</span>
        <span className="truncate">{label}</span>
      </p>
      <p className={cn("tabular mt-1.5 text-2xl font-semibold", tone)}>{value}</p>
    </div>
  );
}