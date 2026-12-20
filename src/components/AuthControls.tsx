import { useEffect, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { AlertCircle, LogIn, LogOut } from "lucide-react";
import { signOutFromSupabase } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

interface UserInfo {
  email: string;
  fullName: string | null;
  role: string;
}

function toUserInfo(
  email: string | undefined,
  metadata: Record<string, unknown> | undefined,
): UserInfo | null {
  if (!email) return null;
  const rawName = metadata?.["full_name"];
  const fullName =
    typeof rawName === "string" && rawName.trim().length > 0 ? rawName.trim() : null;
  const rawRole = metadata?.["role"];
  const role = rawRole === "attendee" ? "Attendee" : "Organizer";
  return { email, fullName, role };
}

export function AuthControls() {
  const navigate = useNavigate();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const u = data.session?.user;
        setUser(toUserInfo(u?.email, u?.user_metadata));
        setAuthReady(true);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setAuthReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const u = session?.user;
      setUser(toUserInfo(u?.email, u?.user_metadata));
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    setErrorMsg(null);
    setSigningOut(true);
    const result = await signOutFromSupabase();
    setSigningOut(false);

    if (result.error) {
      setErrorMsg(result.error);
      return;
    }

    setUser(null);
    await navigate({ to: "/login", replace: true });
  };

  if (!authReady) {
    return <div className="h-9 w-28" aria-hidden="true" />;
  }

  const isLight = user?.role === "Attendee" || pathname.startsWith("/attendee");

  return (
    <div className="flex flex-col items-end gap-1.5 print:hidden">
      {user ? (
        <div
          className={`inline-flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 text-xs backdrop-blur-xl transition-colors duration-500 ${
            isLight
              ? "border-white/80 bg-white/75 text-[#0F172A] shadow-md shadow-slate-200/50"
              : "border-white/10 bg-[#141417]/75 text-white shadow-lg shadow-black/25"
          }`}
        >
          <div className="flex flex-col leading-tight min-w-0">
            {user.fullName && (
              <span
                className={`max-w-[160px] truncate font-medium ${
                  isLight ? "text-[#0F172A]" : "text-white"
                }`}
              >
                {user.fullName}
              </span>
            )}
            <span
              className={`max-w-[160px] truncate font-mono text-[11px] ${
                isLight ? "text-[#475569]" : "text-zinc-400"
              }`}
              title={user.email}
            >
              {user.email}
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase ${
              user.role === "Attendee"
                ? isLight
                  ? "border-teal-200 bg-teal-50 text-teal-700"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                : isLight
                  ? "border-slate-200 bg-slate-100 text-slate-700"
                  : "border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#C4B5FD]"
            }`}
          >
            {user.role}
          </span>
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium disabled:opacity-60 transition ${
              isLight
                ? "border-[#E2E8F0] bg-[#EDF2F7] text-[#0F172A] hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700"
                : "border-[#26262B] bg-[#0D0D0F] text-zinc-200 hover:border-[#8B5CF6] hover:text-white"
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            {signingOut ? "Signing out..." : "Sign Out"}
          </button>
        </div>
      ) : (
        <a
          href="/login"
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium backdrop-blur-xl transition ${
            isLight
              ? "border-white/80 bg-white/75 text-[#0F172A] hover:border-teal-500 hover:text-teal-700 shadow-md shadow-slate-200/50"
              : "border-white/10 bg-[#141417]/75 text-zinc-200 hover:border-[#8B5CF6] hover:text-white"
          }`}
        >
          <LogIn
            className={`w-3.5 h-3.5 ${isLight ? "text-[#0D9488]" : "text-[#8B5CF6]"}`}
          />
          Login
        </a>
      )}

      {errorMsg && (
        <p
          className={`inline-flex items-center gap-1 text-[11px] ${
            isLight ? "text-red-600" : "text-red-400"
          }`}
        >
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
}
