import { supabase } from "./supabase";

export type EventStatus = "live" | "upcoming" | "ended";

export type CrowdReportType =
  | "queue_packed"
  | "needs_water_ac"
  | "moving_fast"
  | "gate_issue";

export type CrowdReportStatus = "open" | "acknowledged" | "resolved";

export interface CrowdReport {
  id: string;
  event_id: string;
  zone_id: string;
  user_id: string | null;
  reporter_name: string | null;
  report_type: CrowdReportType;
  note: string | null;
  status: CrowdReportStatus;
  created_at: string;
}

export interface EventFeedback {
  id: string;
  event_id: string;
  user_id: string;
  attendee_name: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
}

export type AnnouncementSeverity = "info" | "warning" | "urgent";

export interface EventAnnouncement {
  id: string;
  event_id: string;
  created_by: string | null;
  message: string;
  severity: AnnouncementSeverity;
  is_active: boolean;
  created_at: string;
}

export interface SavedZone {
  id: string;
  event_id: string;
  zone_id: string;
  user_id: string;
  created_at: string;
}

export interface VoucherClaim {
  id: string;
  event_id: string;
  dispatch_log_id: string;
  user_id: string;
  claim_code: string;
  claimed_at: string;
}

export const REPORT_TYPE_META: Record<
  CrowdReportType,
  { label: string; badge: string }
> = {
  queue_packed: {
    label: "Queue is packed",
    badge: "border-red-500/30 bg-red-500/15 text-red-300",
  },
  needs_water_ac: {
    label: "Needs water / AC",
    badge: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  },
  moving_fast: {
    label: "Moving fast",
    badge: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  },
  gate_issue: {
    label: "Gate issue",
    badge: "border-rose-500/30 bg-rose-500/15 text-rose-300",
  },
};

export const SEVERITY_META: Record<
  AnnouncementSeverity,
  { label: string; card: string; badge: string }
> = {
  info: {
    label: "Info",
    card: "border-[#8B5CF6]/40 bg-[#8B5CF6]/10",
    badge: "border-[#8B5CF6]/40 bg-[#8B5CF6]/20 text-[#C4B5FD]",
  },
  warning: {
    label: "Warning",
    card: "border-amber-500/40 bg-amber-500/10",
    badge: "border-amber-500/40 bg-amber-500/20 text-amber-300",
  },
  urgent: {
    label: "Urgent",
    card: "border-red-500/40 bg-red-500/10",
    badge: "border-red-500/40 bg-red-500/20 text-red-300",
  },
};

export function makeVoucherClaimCode(logId: string): string {
  const cleaned = logId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return `CP-${(cleaned || "PASS01").slice(0, 6)}`;
}

export async function deleteEventWithDependents(
  eventId: string,
): Promise<{ error: string | null }> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    return { error: "Sign in required to create or edit events." };
  }

  // Re-read current status first so we never delete an event that went live in another tab.
  const { data: currentEvent, error: statusError } = await supabase
    .from("events")
    .select("status")
    .eq("id", eventId)
    .maybeSingle();

  if (statusError) {
    return { error: statusError.message };
  }

  if (!currentEvent) {
    return { error: "Event no longer exists." };
  }

  if ((currentEvent as { status?: string }).status === "live") {
    return { error: "Live events cannot be deleted — end the event first." };
  }

  // Rely on Postgres ON DELETE CASCADE for crowd_reports, event_feedback,
  // event_announcements, attendee_saved_zones, and voucher_claims.
  const { error: deleteErr } = await supabase
    .from("events")
    .delete()
    .eq("id", eventId);

  if (!deleteErr) {
    return { error: null };
  }

  if (deleteErr.code === "23503") {
    const { error: logErr } = await supabase
      .from("dispatch_logs")
      .delete()
      .eq("event_id", eventId);
    if (logErr) {
      return { error: logErr.message };
    }

    const { error: zoneErr } = await supabase
      .from("zones")
      .delete()
      .eq("event_id", eventId);
    if (zoneErr) {
      return { error: zoneErr.message };
    }

    const { error: retryErr } = await supabase
      .from("events")
      .delete()
      .eq("id", eventId);
    return { error: retryErr ? retryErr.message : null };
  }

  return { error: deleteErr.message };
}
