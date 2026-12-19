import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  LogOut,
  Radio,
  Shield,
  Users,
} from "lucide-react";
import { supabase } from "../lib/supabase";

type Role = "organizer" | "volunteer" | "attendee";

interface MatchedEvent {
  id: string;
  title: string;
  venue: string;
  status: string;
  volunteer_join_code: string;
}

export const Route = createFileRoute("/login")({
  component: () => <AuthPage mode="login" />,
});

function AuthPage({ mode = "login" }: { mode?: "login" | "signup" }) {
  const [authMode, setAuthMode] = useState<"login" | "signup">(mode);
  const [role, setRole] = useState<Role>("organizer");
  const [joinCode, setJoinCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [activeEmail, setActiveEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [joinLoading, setJoinLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [joinedEvent, setJoinedEvent] = useState<MatchedEvent | null>(null);

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (mounted) setActiveEmail(data.user?.email ?? null);
      })
      .catch(() => {
        if (mounted) setActiveEmail(null);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setActiveEmail(session?.user?.email ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setAuthLoading(true);

    try {
      if (authMode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        window.location.href = "/events";
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { role },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          window.location.href = "/events";
        } else {
          setSuccessMsg(
            "Account created. Check your inbox to confirm your email before signing in.",
          );
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Authentication failed. Check your connection and .env keys.",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    await supabase.auth.signOut();
    setActiveEmail(null);
  };

  const handleVolunteerJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setJoinedEvent(null);

    const code = joinCode.trim().toUpperCase();
    if (code.length !== 6) {
      setErrorMsg("Enter a valid 6-character volunteer join code.");
      return;
    }

    setJoinLoading(true);
    try {
      const { data, error } = await supabase
        .from("events")
        .select("id, title, venue, status, volunteer_join_code")
        .eq("volunteer_join_code", code)
        .maybeSingle();

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      if (!data) {
        setErrorMsg(`No event found for join code "${code}".`);
        return;
      }

      const matched = data as MatchedEvent;
      sessionStorage.setItem(
        "crowdpulse_volunteer_event",
        JSON.stringify(matched),
      );
      setJoinedEvent(matched);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not verify join code.",
      );
    } finally {
      setJoinLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#141417] border border-[#26262B] rounded-xl p-6 space-y-6">
        <div className="space-y-2">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Live Ops
          </a>
          <p className="text-xs font-mono tracking-widest text-[#8B5CF6] uppercase">
            CrowdPulse // Live Ops
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {authMode === "login" ? "Sign in to Console" : "Create your account"}
          </h1>
          <p className="text-sm text-zinc-400">
            Manage live events, join as field staff, or view smart-passes.
          </p>
        </div>

        {activeEmail && (
          <div className="rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 p-3 space-y-2.5">
            <p className="text-xs text-zinc-200">
              Signed in as <span className="font-mono text-white">{activeEmail}</span>
            </p>
            <div className="flex gap-2">
              <a
                href="/events"
                className="flex-1 text-center px-3 py-1.5 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-medium text-white transition"
              >
                Open Events Hub
              </a>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#26262B] bg-[#0D0D0F] hover:border-zinc-500 text-xs text-zinc-300 transition"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {joinedEvent && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              VOLUNTEER TERMINAL VERIFIED
            </div>
            <p className="text-sm font-medium text-white">{joinedEvent.title}</p>
            <p className="text-xs text-zinc-300">
              {joinedEvent.venue} · Status:{" "}
              <span className="uppercase">{joinedEvent.status}</span>
            </p>
            <div className="flex gap-2">
              <a
                href="/"
                className="flex-1 text-center px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition"
              >
                Open Live Ops
              </a>
              <a
                href="/events"
                className="flex-1 text-center px-3 py-1.5 rounded-md border border-[#26262B] bg-[#0D0D0F] hover:border-zinc-500 text-xs text-zinc-200 transition"
              >
                View Events
              </a>
            </div>
          </div>
        )}

        <form
          onSubmit={handleVolunteerJoin}
          className="bg-[#0D0D0F] border border-[#26262B] rounded-lg p-3 space-y-2"
        >
          <label className="text-xs font-mono text-zinc-400 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            VOLUNTEER? ENTER 6-DIGIT JOIN CODE
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="A9X4K2"
              className="flex-1 bg-[#141417] border border-[#26262B] rounded-md px-3 py-1.5 text-sm font-mono tracking-widest uppercase focus:outline-none focus:border-[#8B5CF6]"
            />
            <button
              type="submit"
              disabled={joinLoading}
              className="px-3 py-1.5 bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 rounded-md text-xs font-medium hover:bg-emerald-500/25 disabled:opacity-50 transition"
            >
              {joinLoading ? "Checking..." : "Join"}
            </button>
          </div>
        </form>

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-[#26262B]" />
          <span className="flex-shrink mx-3 text-xs font-mono text-zinc-500">OR</span>
          <div className="flex-grow border-t border-[#26262B]" />
        </div>

        <form onSubmit={handleAuth} className="space-y-4">
          {authMode === "signup" && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole("organizer")}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg border text-xs font-medium transition ${
                  role === "organizer"
                    ? "bg-[#8B5CF6]/15 border-[#8B5CF6] text-white"
                    : "bg-[#0D0D0F] border-[#26262B] text-zinc-400"
                }`}
              >
                <Shield className="w-3.5 h-3.5" /> Organizer
              </button>
              <button
                type="button"
                onClick={() => setRole("attendee")}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg border text-xs font-medium transition ${
                  role === "attendee"
                    ? "bg-[#8B5CF6]/15 border-[#8B5CF6] text-white"
                    : "bg-[#0D0D0F] border-[#26262B] text-zinc-400"
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Attendee
              </button>
            </div>
          )}

          <div className="space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@venue.com"
              className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
            />
            <input
              type="password"
              required
              minLength={authMode === "signup" ? 6 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={authMode === "signup" ? "Password (min 6 characters)" : "Password"}
              className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <button
            type="submit"
            disabled={authLoading}
            className="w-full bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-60 text-white font-medium py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition"
          >
            {authLoading
              ? authMode === "login"
                ? "Signing in..."
                : "Creating account..."
              : authMode === "login"
                ? "Sign In"
                : "Create Account"}
            {!authLoading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <p className="text-center text-xs text-zinc-400">
          {authMode === "login" ? "Need an organizer account?" : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setAuthMode(authMode === "login" ? "signup" : "login");
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className="text-[#8B5CF6] hover:underline font-medium"
          >
            {authMode === "login" ? "Sign up" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}