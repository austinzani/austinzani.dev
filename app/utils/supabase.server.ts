import { createClient } from "@supabase/supabase-js";

import type { Database } from "../../db_types";

/**
 * Creates a Supabase client for Remix loaders/actions.
 *
 * When an access token is provided, queries execute in the context of that
 * authenticated user so RLS policies apply as expected.
 */
export function createSupabaseServerClient(accessToken?: string) {
  const options = accessToken
    ? {
        global: {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      }
    : undefined;

  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
    options
  );
}

/**
 * Creates a privileged Supabase client with the service-role key. It bypasses
 * RLS, so use it only after the request has been authorized, and only for
 * what the user's own client can't do (e.g. issuing signed upload URLs).
 */
export function createSupabaseServiceClient() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for privileged Supabase access."
    );
  }

  return createClient<Database>(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
