export type HealthResult =
  | { state: "connected" }
  | { state: "not-configured" }
  | { state: "failed"; detail: string };

/**
 * Setup check: confirms the Supabase Auth service answers with the configured
 * URL and publishable key. It does not test database tables.
 */
export async function checkSupabase(): Promise<HealthResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { state: "not-configured" };

  try {
    const response = await fetch(new URL("/auth/v1/health", url), {
      headers: { apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      return { state: "failed", detail: `Supabase returned HTTP ${response.status}.` };
    }
    return { state: "connected" };
  } catch {
    return { state: "failed", detail: "Supabase could not be reached." };
  }
}
