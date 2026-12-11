/**
 * Transactional email for registrations, sent straight through Resend.
 *
 * This helper uses Resend directly rather than calling the `send-email` Edge Function, keeping the
 * registration-email delivery path independent of cross-service function authentication.
 *
 * Staff-triggered sends are recorded in `email_logs` on a best-effort basis. The public confirmation
 * has no signed-in user, which the table requires, so it is only noted in the console for now. A logging problem never changes the send result, and
 * nothing here puts the recipient or any key into the console.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { YOUNG_EAGLES_SCHOOL_NAME } from '@/lib/young-eagles-registration';

const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = `${YOUNG_EAGLES_SCHOOL_NAME} <noreply@edudashpro.org.za>`;
const MAX_ERROR_LENGTH = 300;
const EMAIL_ADDRESS = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export interface TransactionalEmail {
  to: string;
  subject: string;
  html: string;
  /** Plain-text version, for mail apps that do not show HTML. */
  text?: string;
  /** Where a parent's reply goes; the sender itself is a no-reply address. */
  replyTo?: string;
  /** Short machine label stored with the log row, e.g. `registration_confirmation`. */
  kind: string;
  registrationId?: string;
  /** The registration's school: `email_logs.organization_id` (required by the table). */
  organizationId?: string;
  /** The signed-in staff member who triggered the send. Leave unset for public requests. */
  userId?: string;
  from?: string;
}

export interface TransactionalEmailResult {
  ok: boolean;
  messageId?: string;
  status?: number;
  error?: string;
}

type LogClient = Pick<SupabaseClient, 'from'>;

/** Provider and database errors can quote an address; keep it out of logs and stored rows. */
function cleanError(message: string): string {
  return message.replace(EMAIL_ADDRESS, '[email]').slice(0, MAX_ERROR_LENGTH);
}

/** Sender line for a school. Characters that would break the address header are dropped. */
export function schoolSender(schoolName: string): string {
  const name = schoolName
    .replace(/[<>"\r\n,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${name || YOUNG_EAGLES_SCHOOL_NAME} <noreply@edudashpro.org.za>`;
}

function resendErrorMessage(status: number, bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { message?: unknown } | null;
    if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
      return cleanError(parsed.message.trim());
    }
  } catch {
    // Not JSON (for example a gateway page): fall through to the status-only message.
  }
  return `Resend returned HTTP ${status}`;
}

/**
 * Records the outcome in `email_logs` (owned by the DashPro repo, which shares this database).
 * `organization_id` and `user_id` are NOT NULL there, so without both the insert is skipped and the
 * outcome is noted in the console instead. A user id is never invented or borrowed.
 */
async function recordEmail(
  supabase: LogClient | undefined,
  email: TransactionalEmail,
  result: TransactionalEmailResult,
): Promise<void> {
  if (!supabase) return;
  const status = result.ok ? 'sent' : 'failed';
  if (!email.organizationId || !email.userId) {
    console.log('[email_logs] not stored (needs a school and a signed-in user):', {
      registrationId: email.registrationId ?? null,
      kind: email.kind,
      status,
      messageId: result.messageId ?? null,
    });
    return;
  }
  try {
    const { error } = await supabase.from('email_logs').insert({
      organization_id: email.organizationId,
      user_id: email.userId,
      recipient: email.to,
      subject: email.subject,
      status,
      message_id: result.messageId ?? null,
      error_message: result.ok ? null : (result.error ?? null),
      metadata: {
        provider: 'resend',
        kind: email.kind,
        registration_id: email.registrationId ?? null,
        source: 'edusitepro',
      },
    });
    if (error) console.error('[email_logs] could not record email:', cleanError(error.message));
  } catch (error) {
    console.error(
      '[email_logs] could not record email:',
      error instanceof Error ? cleanError(error.message) : 'unknown error',
    );
  }
}

export async function sendTransactionalEmail(
  email: TransactionalEmail,
  supabase?: LogClient,
): Promise<TransactionalEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  let result: TransactionalEmailResult;

  if (!apiKey) {
    result = { ok: false, error: 'RESEND_API_KEY is not configured' };
  } else {
    try {
      const response = await fetch(RESEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: email.from ?? process.env.REGISTRATION_EMAIL_FROM?.trim() ?? DEFAULT_FROM,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          ...(email.text ? { text: email.text } : {}),
          ...(email.replyTo ? { reply_to: email.replyTo } : {}),
        }),
      });
      const bodyText = await response.text().catch(() => '');
      if (response.ok) {
        let messageId: string | undefined;
        try {
          const id = (JSON.parse(bodyText) as { id?: unknown } | null)?.id;
          if (typeof id === 'string') messageId = id;
        } catch {
          // A success without a readable id is still a success.
        }
        result = { ok: true, messageId, status: response.status };
      } else {
        result = {
          ok: false,
          status: response.status,
          error: resendErrorMessage(response.status, bodyText),
        };
      }
    } catch (error) {
      result = {
        ok: false,
        error: error instanceof Error ? cleanError(error.message) : 'Network error',
      };
    }
  }

  await recordEmail(supabase, email, result);
  return result;
}
