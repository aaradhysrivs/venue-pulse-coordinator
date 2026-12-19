import { supabase } from "./supabase";

export interface SignOutResult {
  error: string | null;
}

export async function signOutFromSupabase(): Promise<SignOutResult> {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      return { error: error.message };
    }
    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not sign out. Please try again.",
    };
  }
}

