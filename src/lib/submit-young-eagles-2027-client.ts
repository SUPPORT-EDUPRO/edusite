import type { SubmitYoungEagles2027Result } from '@/lib/submit-public-registration';
import type { YoungEagles2027RegistrationState } from '@/lib/young-eagles-2027-registration';
import { YOUNG_EAGLES_SCHOOL_NAME, YOUNG_EAGLES_SLUG } from '@/lib/young-eagles-registration';

const SUBMIT_FAILED_MESSAGE = 'Failed to submit registration. Please try again.';

/** The saved application, plus whether the parent confirmation email was actually sent. */
export type SubmitYoungEagles2027ClientResult = SubmitYoungEagles2027Result & {
  confirmationEmailSent: boolean;
};

/**
 * Sends the application to the server, which fixes the tenant and fee itself,
 * and requests the parent confirmation in the same server call. Older servers still require
 * the separate confirmation endpoint, so their response falls back to that path.
 */
export async function submitYoungEagles2027ToServer(
  values: YoungEagles2027RegistrationState,
  fetchImpl: typeof fetch = fetch,
): Promise<SubmitYoungEagles2027ClientResult> {
  let response: Response;
  try {
    response = await fetchImpl('/api/registrations/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values, sendConfirmation: true }),
    });
  } catch {
    throw new Error('We could not reach the server. Check your connection and try again.');
  }

  const payload = (await response.json().catch(() => null)) as {
    error?: string;
    registration?: SubmitYoungEagles2027Result;
    confirmationEmailSent?: boolean;
  } | null;

  if (!response.ok || !payload?.registration) {
    throw new Error(payload?.error || SUBMIT_FAILED_MESSAGE);
  }

  const registration = payload.registration;
  if (typeof payload.confirmationEmailSent === 'boolean') {
    return { ...registration, confirmationEmailSent: payload.confirmationEmailSent };
  }

  // Compatibility with an older server during a rolling deployment.
  let confirmationEmailSent = false;
  try {
    const confirmation = await fetchImpl('/api/registrations/send-confirmation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        parentEmail: registration.guardianEmail,
        parentName: registration.guardianName,
        studentName: registration.childName,
        schoolName: YOUNG_EAGLES_SCHOOL_NAME,
        registrationFee: registration.registrationFeeAmount,
        discountApplied: registration.discountAmount > 0,
        discountAmount: registration.discountAmount,
        registrationId: registration.id,
        paymentReference: registration.paymentReference,
        organizationSlug: YOUNG_EAGLES_SLUG,
      }),
    });
    confirmationEmailSent = confirmation.ok;
  } catch {
    confirmationEmailSent = false;
  }

  return { ...registration, confirmationEmailSent };
}
