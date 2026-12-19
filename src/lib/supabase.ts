import { createClient } from "@supabase/supabase-js";

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;

const supabaseUrl = env?.['VITE_SUPABASE_URL'] ?? "";
const supabaseKey = env?.['VITE_SUPABASE_PUBLISHABLE_KEY'] ?? "";

if (!supabaseUrl || !supabaseKey) {
  console.error(
    "Missing Supabase env vars. Check that .env is in venue-pulse-coordinator and restart npm run dev."
  );
}

export const supabase = createClient(supabaseUrl, supabaseKey);