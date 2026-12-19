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
    label: "Info (Mandatory)",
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

export const DEMO_EVENT_TITLE = "CrowdPulse Live Arena 2026 (Demo)";
export const DEMO_EVENT_CODE = "774411";

export function isDemoEvent(ev: {
  volunteer_join_code?: string | null;
  title?: string | null;
}): boolean {
  return (
    ev.volunteer_join_code === DEMO_EVENT_CODE ||
    Boolean(ev.title && ev.title.includes("(Demo)"))
  );
}

export function makeVoucherClaimCode(logId: string): string {
  const cleaned = logId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return `CP-${(cleaned || "PASS01").slice(0, 6)}`;
}

function randomSixDigits(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function launchOrOpenLiveDemoEvent(): Promise<{
  eventId: string | null;
  error: string | null;
  warning: string | null;
}> {
  const { data: sessionData } = await supabase.auth.getSession();
  const session = sessionData.session;
  if (!session) {
    return {
      eventId: null,
      error: "Login required to launch the Live Demo event.",
      warning: null,
    };
  }

  // Only reuse an existing LIVE demo event — never reopen an ended demo event.
  const { data: existingLive, error: lookupError } = await supabase
    .from("events")
    .select("id")
    .eq("status", "live")
    .or(`volunteer_join_code.eq.${DEMO_EVENT_CODE},title.eq.${DEMO_EVENT_TITLE}`)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lookupError) {
    return { eventId: null, error: lookupError.message, warning: null };
  }

  if (existingLive) {
    return {
      eventId: (existingLive as { id: string }).id,
      error: null,
      warning: null,
    };
  }

  // Check if 774411 is already used by an older (e.g. ended) event.
  const { data: codeTaken } = await supabase
    .from("events")
    .select("id")
    .eq("volunteer_join_code", DEMO_EVENT_CODE)
    .maybeSingle();

  const joinCode = codeTaken ? randomSixDigits() : DEMO_EVENT_CODE;

  const { data: createdEvent, error: evError } = await supabase
    .from("events")
    .insert({
      title: DEMO_EVENT_TITLE,
      venue: "Main Expo Ground — Live Demo",
      status: "live",
      start_time: new Date().toISOString(),
      end_time: null,
      expected_attendance: 4200,
      volunteer_join_code: joinCode,
    })
    .select("id")
    .single();

  if (evError || !createdEvent) {
    return {
      eventId: null,
      error: evError?.message ?? "Could not create Live Demo event.",
      warning: null,
    };
  }

  const eventId = (createdEvent as { id: string }).id;
  const warnings: string[] = [];

  const zoneSeed = [
    { name: "Main Entry Gate", zone_type: "gate", staff_count: 6, stress_index: 76 },
    { name: "Food Court Central", zone_type: "food", staff_count: 4, stress_index: 86 },
    { name: "Keynote Auditorium", zone_type: "stage", staff_count: 7, stress_index: 54 },
    { name: "Sponsor Expo Hall", zone_type: "expo", staff_count: 6, stress_index: 28 },
    { name: "Help & Medical Desk", zone_type: "helpdesk", staff_count: 4, stress_index: 34 },
    { name: "VIP Lounge", zone_type: "expo", staff_count: 3, stress_index: 42 },
  ].map((z) => ({ ...z, event_id: eventId }));

  const { data: insertedZones, error: zonesError } = await supabase
    .from("zones")
    .insert(zoneSeed)
    .select("id, name");

  if (zonesError) {
    warnings.push(`Zones seed warning: ${zonesError.message}`);
  }

  const zonesList = (insertedZones ?? []) as Array<{ id: string; name: string }>;
  const zoneByName = new Map(zonesList.map((z) => [z.name, z.id]));

  const foodZoneId = zoneByName.get("Food Court Central") ?? null;
  const gateZoneId = zoneByName.get("Main Entry Gate") ?? null;
  const expoZoneId = zoneByName.get("Sponsor Expo Hall") ?? null;

  const { error: logsError } = await supabase.from("dispatch_logs").insert([
    {
      event_id: eventId,
      zone_id: gateZoneId,
      action_type: "STAFF_DISPATCH",
      details: "Initial briefing: 6 staff assigned to Main Entry Gate.",
      recovered_revenue_inr: 400,
    },
    {
      event_id: eventId,
      zone_id: foodZoneId,
      action_type: "FLASH_VOUCHER",
      details: "Issued 20% off Voucher diversion from Food Court Central to Sponsor Expo Hall.",
      recovered_revenue_inr: 1200,
    },
    {
      event_id: eventId,
      zone_id: expoZoneId,
      action_type: "STAFF_DISPATCH",
      details: "Sponsor Expo Hall ready for overflow traffic.",
      recovered_revenue_inr: 0,
    },
  ]);

  if (logsError) {
    warnings.push(`Dispatch logs seed warning: ${logsError.message}`);
  }

  const { error: annError } = await supabase.from("event_announcements").insert({
    event_id: eventId,
    created_by: session.user.id,
    message:
      "Welcome to CrowdPulse Live Arena 2026! Check live queue estimates and claim vouchers to skip peak lines.",
    severity: "info",
    is_active: true,
  });

  if (annError) {
    warnings.push(`Announcement seed warning: ${annError.message}`);
  }

  if (foodZoneId && gateZoneId) {
    const { error: repError } = await supabase.from("crowd_reports").insert([
      {
        event_id: eventId,
        zone_id: foodZoneId,
        user_id: session.user.id,
        reporter_name: "Demo Ops Feed",
        report_type: "queue_packed",
        note: "Lunch rush building near the main counter.",
        status: "open",
      },
      {
        event_id: eventId,
        zone_id: gateZoneId,
        user_id: session.user.id,
        reporter_name: "Demo Ops Feed",
        report_type: "needs_water_ac",
        note: "Hydration station refill requested at Entry Gate.",
        status: "open",
      },
    ]);

    if (repError) {
      warnings.push(`Pulse checks seed warning: ${repError.message}`);
    }
  }

  return {
    eventId,
    error: null,
    warning: warnings.length > 0 ? warnings.join(" ") : null,
  };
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
