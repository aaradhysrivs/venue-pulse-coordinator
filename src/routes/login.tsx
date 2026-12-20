import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  LogOut,
  Radio,
  Shield,
  Users,
} from "lucide-react";
import { SpotlightCard } from "@/components/fx/SpotlightCard";
import { signOutFromSupabase } from "@/lib/auth";
import { supabase } from "../lib/supabase";

type Role = "organizer" | "attendee";

interface MatchedEvent {
  id: string;
  title: string;
  venue: string;
  status: string;
  volunteer_join_code: string;
}

const EVENT_SIZE_OPTIONS = ["< 200", "200–1000", "1000–5000", "5000+"] as const;

const ATTENDEE_INTERESTS = [
  "Food & Drinks",
  "Stage / Keynotes",
  "Expo Booths",
  "Entry / Registration",
  "Workshops",
] as const;

export const Route = createFileRoute("/login")({
  component: () => <AuthPage mode="login" />,
});

function AuthPage({ mode = "login" }: { mode?: "login" | "signup" }) {
  const navigate = useNavigate();
  const [authMode, setAuthMode] = useState<"login" | "signup">(mode);
  const [role, setRole] = useState<Role>("organizer");
  const [joinCode, setJoinCode] = useState("");

  // Shared credentials
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Sign Up profile fields (saved safely in user_metadata)
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [organization, setOrganization] = useState("");
  const [designation, setDesignation] = useState("");
  const [eventSize, setEventSize] = useState("");
  const [interests, setInterests] = useState<string[]>([]);

  const [activeEmail, setActiveEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoAttendeeLoading, setDemoAttendeeLoading] = useState(false);
  const [signOutLoading, setSignOutLoading] = useState(false);
  const [joinLoading, setJoinLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [joinedEvent, setJoinedEvent] = useState<MatchedEvent | null>(null);

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) setActiveEmail(data.session?.user?.email ?? null);
      })
      .catch(() => {
        if (mounted) setActiveEmail(null);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) setActiveEmail(session?.user?.email ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const toggleInterest = (area: string) => {
    setInterests((prev) =>
      prev.includes(area) ? prev.filter((item) => item !== area) : [...prev, area],
    );
  };

  const passwordStrengthHint =
    password.length === 0
      ? "Use at least 6 characters (8+ with numbers or symbols recommended)."
      : password.length < 6
        ? "Too short — minimum 6 characters."
        : password.length < 8
          ? "Fair length — consider 8+ characters."
          : "Good password length.";

  const passwordsMismatch =
    authMode === "signup" &&
    confirmPassword.length > 0 &&
    password !== confirmPassword;

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (authMode === "signup") {
      if (!fullName.trim()) {
        setErrorMsg("Please enter your full name.");
        return;
      }
      if (role === "organizer" && !organization.trim()) {
        setErrorMsg("Please enter your organization, college, or club name.");
        return;
      }
      if (password.length < 6) {
        setErrorMsg("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Passwords do not match.");
        return;
      }
    }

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
            data: {
              role,
              full_name: fullName.trim(),
              phone: phone.trim() || null,
              organization: organization.trim() || null,
              designation: role === "organizer" ? designation.trim() || null : null,
              event_size: role === "organizer" ? eventSize || null : null,
              interests: role === "attendee" ? interests : [],
            },
          },
        });
        if (error) {
          const isRateLimit =
            error.status === 429 ||
            error.code === "over_email_send_rate_limit" ||
            error.message.toLowerCase().includes("rate limit");
          if (isRateLimit) {
            setErrorMsg(
              "Email sign-up rate limit reached. Please login with an existing account or click Try Demo Organizer.",
            );
            return;
          }
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          window.location.href = "/events";
        } else {
          setSuccessMsg(
            "Account created, but email confirmation is required before login. Check your inbox, login with an existing account, or switch to Login and use Try Demo Organizer.",
          );
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Authentication failed. Check your connection and Supabase keys.",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDemoLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: "demo@example.com",
        password: "CrowdPulse123",
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (
          msg.includes("invalid login credentials") ||
          error.code === "invalid_credentials"
        ) {
          setErrorMsg(
            `Demo organizer login failed (${error.message}). Create and auto-confirm demo@example.com in Supabase Auth (password: CrowdPulse123), then try again.`,
          );
        } else {
          setErrorMsg(`Demo organizer login failed: ${error.message}`);
        }
        return;
      }

      if (!data.session) {
        setErrorMsg(
          "Demo organizer login did not return a session. Confirm demo@example.com is auto-confirmed in Supabase Auth and try again.",
        );
        return;
      }

      window.location.href = "/events";
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Demo organizer login failed: ${err.message}`
          : "Demo organizer login failed due to a network error.",
      );
    } finally {
      setDemoLoading(false);
    }
  };

  const handleDemoAttendeeLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDemoAttendeeLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: "attendee@example.com",
        password: "CrowdPulse123",
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (
          msg.includes("invalid login credentials") ||
          error.code === "invalid_credentials"
        ) {
          setErrorMsg(
            `Demo attendee login failed (${error.message}). Create and auto-confirm attendee@example.com in Supabase Auth (password: CrowdPulse123) and set user_metadata role to "attendee", then try again.`,
          );
        } else {
          setErrorMsg(`Demo attendee login failed: ${error.message}`);
        }
        return;
      }

      if (!data.session) {
        setErrorMsg(
          'Demo attendee login did not return a session. Confirm attendee@example.com is auto-confirmed in Supabase Auth with role: "attendee" metadata.',
        );
        return;
      }

      window.location.href = "/events";
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Demo attendee login failed: ${err.message}`
          : "Demo attendee login failed due to a network error.",
      );
    } finally {
      setDemoAttendeeLoading(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSignOutLoading(true);
    const result = await signOutFromSupabase();
    setSignOutLoading(false);
    if (result.error) {
      setErrorMsg(result.error);
      return;
    }
    setActiveEmail(null);
    await navigate({ to: "/login", replace: true });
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
    <div className="min-h-screen bg-transparent text-white flex items-center justify-center p-4 py-8">
      <SpotlightCard className="w-full max-w-md bg-[#12131A]/75 border border-white/10 backdrop-blur-xl rounded-2xl p-6 shadow-2xl shadow-black/40">
        <div className="relative z-10 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-mono tracking-widest text-[#8B5CF6] uppercase">
            CrowdPulse // Live Ops
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {authMode === "login" ? "Login to CrowdPulse" : "Sign Up for CrowdPulse"}
          </h1>
          <p className="text-sm text-zinc-400">
            {authMode === "login"
              ? "Manage live events, join as field staff, or view attendee passes."
              : "Create your organizer or attendee account to get started."}
          </p>
        </div>

        {/* Login | Sign Up Tab Toggle */}
        <div className="grid grid-cols-2 rounded-lg border border-[#26262B] bg-[#0D0D0F] p-1">
          <button
            type="button"
            onClick={() => {
              setAuthMode("login");
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`py-1.5 rounded-md text-xs font-medium transition ${
              authMode === "login"
                ? "bg-[#8B5CF6] text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode("signup");
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`py-1.5 rounded-md text-xs font-medium transition ${
              authMode === "signup"
                ? "bg-[#8B5CF6] text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Sign Up
          </button>
        </div>

        {activeEmail && (
          <div className="rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 p-3 space-y-2.5">
            <p className="text-xs text-zinc-200">
              Logged in as <span className="font-mono text-white">{activeEmail}</span>
            </p>
            <div className="flex gap-2">
              <a
                href="/events"
                className="flex-1 text-center px-3 py-1.5 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-medium text-white transition"
              >
                Go to Events
              </a>
              <button
                type="button"
                disabled={signOutLoading}
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#26262B] bg-[#0D0D0F] hover:border-zinc-500 disabled:opacity-60 text-xs text-zinc-300 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                {signOutLoading ? "Signing out..." : "Sign Out"}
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
                href={`/events/${joinedEvent.id}`}
                className="flex-1 text-center px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition"
              >
                Open Command Center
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
            <>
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

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-mono uppercase text-zinc-400">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-mono uppercase text-zinc-400">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-mono uppercase text-zinc-400">
                    Organization / College / Club {role === "organizer" ? "*" : "(Optional)"}
                  </label>
                  <input
                    type="text"
                    required={role === "organizer"}
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={
                      role === "organizer"
                        ? "TechFest Organizing Committee"
                        : "College or company name"
                    }
                    className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>

                {role === "organizer" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-mono uppercase text-zinc-400">
                        Designation / Role
                      </label>
                      <input
                        type="text"
                        value={designation}
                        onChange={(e) => setDesignation(e.target.value)}
                        placeholder="Lead Coordinator"
                        className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#8B5CF6]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-mono uppercase text-zinc-400">
                        Typical Event Size
                      </label>
                      <select
                        value={eventSize}
                        onChange={(e) => setEventSize(e.target.value)}
                        className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#8B5CF6]"
                      >
                        <option value="">Select size</option>
                        {EVENT_SIZE_OPTIONS.map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono uppercase text-zinc-400">
                      Favorite Event Areas
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {ATTENDEE_INTERESTS.map((area) => {
                        const selected = interests.includes(area);
                        return (
                          <button
                            key={area}
                            type="button"
                            onClick={() => toggleInterest(area)}
                            className={`px-2.5 py-1 rounded-full border text-[11px] transition ${
                              selected
                                ? "bg-[#8B5CF6]/20 border-[#8B5CF6] text-white"
                                : "bg-[#0D0D0F] border-[#26262B] text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {area}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-mono uppercase text-zinc-400">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@venue.com"
                className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-mono uppercase text-zinc-400">Password</label>
              <input
                type="password"
                required
                minLength={authMode === "signup" ? 6 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={authMode === "signup" ? "Password (min 6 characters)" : "Password"}
                className="w-full bg-[#0D0D0F] border border-[#26262B] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#8B5CF6]"
              />
              {authMode === "signup" && (
                <p
                  className={`text-[11px] ${
                    password.length > 0 && password.length < 6
                      ? "text-amber-400"
                      : "text-zinc-500"
                  }`}
                >
                  {passwordStrengthHint}
                </p>
              )}
            </div>

            {authMode === "signup" && (
              <div className="space-y-1">
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className={`w-full bg-[#0D0D0F] border rounded-lg px-3.5 py-2.5 text-sm focus:outline-none ${
                    passwordsMismatch
                      ? "border-red-500/60 focus:border-red-500"
                      : "border-[#26262B] focus:border-[#8B5CF6]"
                  }`}
                />
                {passwordsMismatch && (
                  <p className="text-[11px] text-red-400">Passwords do not match.</p>
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={authLoading || demoLoading || demoAttendeeLoading || passwordsMismatch}
            className="w-full bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-60 text-white font-medium py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition"
          >
            {authLoading
              ? authMode === "login"
                ? "Logging in..."
                : "Creating account..."
              : authMode === "login"
                ? "Login"
                : "Sign Up"}
            {!authLoading && <ArrowRight className="w-4 h-4" />}
          </button>

          {authMode === "login" && (
            <div className="space-y-2">
              <button
                type="button"
                disabled={authLoading || demoLoading || demoAttendeeLoading}
                onClick={handleDemoLogin}
                className="w-full border border-[#26262B] bg-[#0D0D0F] hover:border-[#8B5CF6] disabled:opacity-60 text-zinc-200 font-medium py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition"
              >
                {demoLoading ? "Logging in as Demo Organizer..." : "Try Demo Organizer"}
              </button>
              <button
                type="button"
                disabled={authLoading || demoLoading || demoAttendeeLoading}
                onClick={handleDemoAttendeeLogin}
                className="w-full border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-60 text-emerald-300 font-medium py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition"
              >
                {demoAttendeeLoading ? "Logging in as Demo Attendee..." : "Try Demo Attendee"}
              </button>
            </div>
          )}
        </form>

        <p className="text-center text-xs text-zinc-400">
          {authMode === "login" ? "Need a CrowdPulse account?" : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setAuthMode(authMode === "login" ? "signup" : "login");
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className="text-[#8B5CF6] hover:underline font-medium"
          >
            {authMode === "login" ? "Sign Up" : "Login"}
          </button>
        </p>
        </div>
      </SpotlightCard>
    </div>
  );
}