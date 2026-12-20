import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AnimatePresence,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  ArrowRight,
  Layers,
  Mail,
  Phone,
  Radio,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { RollingNumber } from "@/components/fx/RollingNumber";
import { SpotlightCard } from "@/components/fx/SpotlightCard";
import { HeroFlowPlayground } from "@/components/landing/HeroFlowPlayground";
import { LandingBento } from "@/components/landing/LandingBento";
import { TwoWorldsSlider } from "@/components/landing/TwoWorldsSlider";

const title = "CrowdPulse — Real-time event crowd balancing";
const description =
  "Real-time crowd balancing across gates, food stalls, stages, and help desks without extra venue hardware. Built by Aaradhy Srivastava.";

const CONTACT_INFO: { email?: string; phone?: string } = {
  email: "aaradhysri045@gmail.com",
  phone: "9429190138",
};

const MARQUEE_ITEMS = [
  "Real-Time Sync",
  "Zero Extra Sensors",
  "Smart Rerouting",
  "Blue Vouchers",
  "Mandatory Broadcasts",
  "PDF Audit Logs",
  "Ctrl+K Ops",
] as const;

const SPEC_STRIP = [
  { value: 2, label: "Synchronized Worlds", detail: "Organizer & Attendee themes" },
  { value: 0, label: "Hardware Sensors Needed", detail: "Runs straight in the browser" },
  { value: 3, label: "Steps to Rebalance", detail: "Setup, monitor, export" },
] as const;

const STEPS = [
  {
    number: "01",
    title: "Setup Venue Zones",
    body: "Register an event, configure gates, food courts, stages, help desks, or custom destinations, and share the 6-digit join code.",
    icon: Layers,
    accent: "from-violet-500/25 to-indigo-500/10 border-violet-400/30 text-violet-200",
  },
  {
    number: "02",
    title: "Monitor & Rebalance Live",
    body: "Watch stress evolve on the Crowd Flow Map, resolve incoming pulse checks, and dispatch staff or targeted blue vouchers instantly.",
    icon: Radio,
    accent: "from-orange-500/25 to-rose-500/10 border-orange-400/30 text-orange-200",
  },
  {
    number: "03",
    title: "Guide Attendees & Export Audit Report",
    body: "Steer guests to quieter queues in real time, lock ended events cleanly, and print complete multi-page PDF audit reports.",
    icon: ShieldCheck,
    accent: "from-emerald-500/25 to-cyan-500/10 border-emerald-400/30 text-emerald-200",
  },
] as const;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 34,
    restDelta: 0.001,
  });

  // GPU-only opacity/transform choreography for section-shifting midnight glow orbs
  const heroOrbOpacity = useTransform(scrollYProgress, [0, 0.25, 0.4], [0.95, 0.5, 0.12]);
  const rushOrbOpacity = useTransform(scrollYProgress, [0.12, 0.34, 0.58], [0, 0.9, 0.1]);
  const worldOrbOpacity = useTransform(scrollYProgress, [0.36, 0.62, 0.85], [0, 0.9, 0.18]);
  const footerOrbOpacity = useTransform(scrollYProgress, [0.68, 0.92, 1], [0, 0.85, 0.95]);
  const orbParallaxY = useTransform(scrollYProgress, [0, 1], [0, -64]);

  const [showDock, setShowDock] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowDock(window.scrollY > 420);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#07070B] text-white selection:bg-violet-500/35">
      {/* Razor-thin rainbow top scroll progress rail */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress, transformOrigin: "0% 50%" }}
        className="fixed inset-x-0 top-0 z-50 h-[2px] bg-gradient-to-r from-violet-500 via-cyan-400 to-emerald-400 print:hidden"
      />

      {/* Concert Stage at Midnight — GPU-friendly scroll-shifting aura layer */}
      <div
        aria-hidden="true"
        className="cp-ambient-layer pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
      >
        <motion.div
          style={{ opacity: heroOrbOpacity, y: orbParallaxY }}
          className="absolute -left-24 -top-24 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.32)_0%,rgba(79,70,229,0.16)_45%,transparent_72%)]"
        />
        <motion.div
          style={{ opacity: rushOrbOpacity }}
          className="absolute right-[-120px] top-[18vh] h-[540px] w-[540px] rounded-full bg-[radial-gradient(circle,rgba(249,115,22,0.28)_0%,rgba(251,113,133,0.14)_45%,transparent_72%)]"
        />
        <motion.div
          style={{ opacity: worldOrbOpacity }}
          className="absolute left-[10vw] top-[12vh] h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(6,182,212,0.24)_0%,rgba(16,185,129,0.16)_45%,transparent_72%)]"
        />
        <motion.div
          style={{ opacity: footerOrbOpacity }}
          className="absolute bottom-[-120px] right-[6vw] h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.28)_0%,rgba(59,130,246,0.16)_45%,transparent_72%)]"
        />

        {/* Faint fading perspective grid */}
        <div className="lp-perspective-grid absolute inset-x-[-20%] top-0 h-[72vh] opacity-65" />

        {/* Subtle inline SVG film grain */}
        <svg
          className="absolute inset-0 h-full w-full opacity-[0.03]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <filter id="lp-grain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.82"
              numOctaves="3"
              stitchTiles="stitch"
            />
          </filter>
          <rect width="100%" height="100%" filter="url(#lp-grain)" />
        </svg>
      </div>

      {/* Minimal Top Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07070B]/75 backdrop-blur-xl print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-6">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-white"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-violet-400/40 bg-violet-500/15 shadow-[0_0_20px_-6px_rgba(139,92,246,0.9)]">
              <Radio className="h-4 w-4 text-violet-300" />
            </span>
            <span>CrowdPulse</span>
            <span className="h-2 w-2 rounded-full bg-emerald-400 telemetry-dot" aria-hidden="true" />
          </a>

          <nav
            aria-label="Landing sections"
            className="hidden items-center gap-6 text-xs font-medium text-zinc-400 md:flex"
          >
            <a href="#features" className="transition hover:text-white">
              Features
            </a>
            <a href="#live-demo" className="transition hover:text-white">
              Live Demo
            </a>
            <a href="#two-worlds" className="transition hover:text-white">
              Two Worlds
            </a>
            <a href="#creator" className="transition hover:text-white">
              Creator
            </a>
            <a href="#contact" className="transition hover:text-white">
              Contact
            </a>
          </nav>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/50 bg-gradient-to-r from-violet-600/80 to-indigo-600/80 px-3.5 py-2 text-xs font-medium text-white shadow-[0_0_24px_-6px_rgba(139,92,246,0.85)] transition hover:from-violet-500 hover:to-indigo-500"
          >
            Sign In
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main id="top" className="relative z-10 mx-auto max-w-6xl px-5 pb-28 sm:px-6">
        {/* Hero Section (SSR-safe: text never starts at opacity 0) */}
        <section
          id="live-demo"
          className="scroll-mt-20 grid items-center gap-10 pb-14 pt-12 lg:grid-cols-[1.04fr_0.96fr] lg:pb-20 lg:pt-18"
        >
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/12 px-3.5 py-1 font-mono text-[11px] uppercase tracking-wider text-violet-200 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 telemetry-dot" />
              Live Venue Intelligence
            </div>

            <h1 className="lp-shimmer-text mt-5 text-5xl font-bold tracking-tight sm:text-6xl lg:text-7xl">
              CrowdPulse
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg">
              Real-time crowd balancing across gates, food stalls, stages, and help desks without
              extra venue hardware.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-violet-300/40 bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-[0_0_30px_-6px_rgba(139,92,246,0.9)] transition hover:from-violet-500 hover:to-indigo-500"
              >
                Sign In
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#live-demo-playground"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/6 px-5 py-2.5 text-sm font-medium text-zinc-100 backdrop-blur-md transition hover:border-cyan-400/50 hover:bg-white/10"
              >
                <Sparkles className="h-4 w-4 text-cyan-300" />
                Try Interactive Demo
              </a>
            </div>
          </div>

          <div id="live-demo-playground" className="scroll-mt-24">
            <HeroFlowPlayground />
          </div>
        </section>

        {/* Infinite Edge-Masked Marquee */}
        <section className="py-6">
          <div className="lp-marquee-mask overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] py-3 backdrop-blur-md">
            <div className="lp-marquee-track gap-8 pr-8 font-mono text-xs uppercase tracking-widest text-zinc-300">
              {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
                <span key={`${item}-${idx}`} className="inline-flex items-center gap-8 whitespace-nowrap">
                  <span>{item}</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" />
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Honest Architecture Spec Strip */}
        <section className="py-10">
          <div className="grid gap-4 sm:grid-cols-3">
            {SPEC_STRIP.map((spec) => (
              <SpotlightCard
                key={spec.label}
                className="rounded-2xl border border-white/10 bg-[#101018]/80 p-6 text-center backdrop-blur-xl"
              >
                <p className="text-4xl font-bold tracking-tight text-white">
                  <RollingNumber
                    value={spec.value}
                    className="bg-gradient-to-r from-violet-200 via-cyan-200 to-emerald-200 bg-clip-text text-transparent"
                  />
                </p>
                <p className="mt-2 text-sm font-semibold text-zinc-100">{spec.label}</p>
                <p className="mt-1 text-xs text-zinc-400">{spec.detail}</p>
              </SpotlightCard>
            ))}
          </div>
        </section>

        {/* Problem -> Solution */}
        <section className="py-12 sm:py-16">
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-widest text-orange-300">
              What It Solves
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Clear sudden bottlenecks before queues turn critical.
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <SpotlightCard className="rounded-2xl border border-orange-500/25 bg-[#121016]/80 p-6 backdrop-blur-xl">
              <p className="font-mono text-[11px] uppercase tracking-wider text-rose-300">
                The Rush
              </p>
              <h3 className="mt-2 text-lg font-semibold text-white">
                One overloaded zone stalls the whole venue
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
                Entry gates, food courts, and main stages spike suddenly while nearby zones stay
                calm. Radios report problems after lines are already backed up.
              </p>
            </SpotlightCard>

            <SpotlightCard className="rounded-2xl border border-emerald-500/25 bg-[#0F1518]/80 p-6 backdrop-blur-xl">
              <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
                The Rebalance
              </p>
              <h3 className="mt-2 text-lg font-semibold text-white">
                Coordinated staff dispatch + live guest steering
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
                CrowdPulse pairs real-time zone load telemetry with one-click staff transfers,
                targeted blue voucher offers, mandatory broadcasts, and instant attendee guidance.
              </p>
            </SpotlightCard>
          </div>
        </section>

        {/* Draggable Two Worlds Split Slider */}
        <section id="two-worlds" className="scroll-mt-20 py-12 sm:py-16">
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-widest text-cyan-300">
              Two Worlds
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Dark tactical ops for staff. Sunlit clarity for attendees.
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Drag the divider to compare the Organizer Console and the Attendee Companion side by
              side.
            </p>
          </div>

          <TwoWorldsSlider />
        </section>

        {/* Interactive Bento Feature Grid */}
        <section id="features" className="scroll-mt-20 py-12 sm:py-16">
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-300">
              Interactive Capabilities
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Every module built for live venue pressure.
            </h2>
          </div>

          <LandingBento />
        </section>

        {/* How It Works */}
        <section className="py-12 sm:py-16">
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-widest text-violet-300">
              How It Works
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Three crisp steps from setup to audit report.
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <SpotlightCard
                  key={step.number}
                  className="rounded-2xl border border-white/10 bg-[#11111A]/80 p-6 backdrop-blur-xl"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex rounded-full border bg-gradient-to-r px-2.5 py-0.5 font-mono text-[11px] font-semibold ${step.accent}`}
                    >
                      STEP {step.number}
                    </span>
                    <Icon className="h-4 w-4 text-zinc-400" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{step.body}</p>
                </SpotlightCard>
              );
            })}
          </div>
        </section>

        {/* Creator (Solo — Aaradhy Srivastava) */}
        <section id="creator" className="scroll-mt-20 py-12 sm:py-16">
          <div className="mb-8 max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-widest text-indigo-300">
              Who Made It
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Built independently
            </h2>
          </div>

          <SpotlightCard className="inline-flex w-full max-w-sm items-center gap-4 rounded-2xl border border-white/10 bg-[#11111A]/80 p-5 backdrop-blur-xl">
            <div className="lp-conic-ring shrink-0">
              <div className="relative flex h-12 w-12 items-center justify-center rounded-[0.75rem] bg-[#11111A] font-mono text-sm font-bold text-white">
                AS
              </div>
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-white">Aaradhy Srivastava</p>
              <p className="text-xs text-zinc-400">Creator &amp; Developer</p>
            </div>
          </SpotlightCard>
        </section>

        {/* Contact */}
        {(CONTACT_INFO.email || CONTACT_INFO.phone) && (
          <section id="contact" className="scroll-mt-20 py-12 sm:py-16">
            <SpotlightCard className="rounded-2xl border border-indigo-400/25 bg-[#10111C]/85 p-6 sm:p-8 backdrop-blur-xl">
              <div className="grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-center">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-sky-300">
                    Contact
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">
                    Get in touch
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    Questions about CrowdPulse, live walkthroughs, or event deployments? Reach out
                    directly.
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  {CONTACT_INFO.email && (
                    <a
                      href={`mailto:${CONTACT_INFO.email}`}
                      className="flex items-center gap-3 rounded-xl border border-white/12 bg-white/5 px-4 py-3 text-sm text-zinc-100 transition hover:border-violet-400/55 hover:bg-violet-500/12"
                    >
                      <Mail className="h-4 w-4 shrink-0 text-violet-300" />
                      <span className="truncate">{CONTACT_INFO.email}</span>
                    </a>
                  )}
                  {CONTACT_INFO.phone && (
                    <a
                      href={`tel:${CONTACT_INFO.phone}`}
                      className="flex items-center gap-3 rounded-xl border border-white/12 bg-white/5 px-4 py-3 font-mono text-sm text-zinc-100 transition hover:border-emerald-400/55 hover:bg-emerald-500/12"
                    >
                      <Phone className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{CONTACT_INFO.phone}</span>
                    </a>
                  )}
                </div>
              </div>
            </SpotlightCard>
          </section>
        )}
      </main>

      {/* Clean Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#07070B]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-xs text-zinc-400 sm:px-6">
          <p>CrowdPulse · Built by Aaradhy Srivastava</p>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 font-medium text-zinc-100 transition hover:text-violet-300"
          >
            Sign In
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </footer>

      {/* Floating Bottom Pill Dock */}
      <AnimatePresence>
        {showDock && (
          <motion.nav
            aria-label="Quick navigation"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-[#0E0E17]/88 px-2 py-1.5 text-xs shadow-2xl shadow-black/60 backdrop-blur-xl print:hidden"
          >
            <a
              href="#top"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold text-white transition hover:bg-white/10"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              CrowdPulse
            </a>
            <a
              href="#features"
              className="rounded-full px-3 py-1.5 text-zinc-300 transition hover:bg-white/10 hover:text-white"
            >
              Features
            </a>
            <a
              href="#live-demo-playground"
              className="rounded-full px-3 py-1.5 text-zinc-300 transition hover:bg-white/10 hover:text-white"
            >
              Demo
            </a>
            <Link
              to="/login"
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-1.5 font-medium text-white transition hover:from-violet-500 hover:to-indigo-500"
            >
              Sign In
            </Link>
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}
