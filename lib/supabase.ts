"use client";

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  // Keep local builds working; runtime UI shows setup guidance.
  console.warn("Missing Supabase environment variables.");
}

export const supabase = createClient(url ?? "https://example.supabase.co", anonKey ?? "placeholder");

export const isSupabaseConfigured = Boolean(url && anonKey);
