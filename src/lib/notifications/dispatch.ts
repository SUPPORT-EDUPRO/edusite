/**
 * Staff notifications through the DashPro `notifications-dispatcher` edge function.
 *
 * The function authenticates callers by an exact match on the project's own secret key, which is
 * NOT the legacy service-role JWT this app uses for database access. That key is therefore held in
 * a separate, server-only variable (SUPABASE_FUNCTIONS_SECRET_KEY) and sent explicitly in the
 * Authorization header. There is deliberately no fallback to SUPABASE_SERVICE_ROLE_KEY: it is
 * rejected with 401, and sending it would only hide the missing configuration.
 */

export interface DispatchResult {
  ok: boolean;
  status?: number;
  error?: string;
}

export async function dispatchStaffNotification(
  body: Record<string, unknown>,
): Promise<DispatchResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const functionsKey = process.env.SUPABASE_FUNCTIONS_SECRET_KEY?.trim();

  if (!supabaseUrl) return { ok: false, error: 'NEXT_PUBLIC_SUPABASE_URL is not configured' };
  if (!functionsKey) return { ok: false, error: 'SUPABASE_FUNCTIONS_SECRET_KEY is not configured' };

  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/notifications-dispatcher`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${functionsKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (response.ok) return { ok: true, status: response.status };
    return {
      ok: false,
      status: response.status,
      error: `notifications-dispatcher returned HTTP ${response.status}`,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Network error' };
  }
}
