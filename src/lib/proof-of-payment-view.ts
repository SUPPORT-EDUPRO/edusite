/**
 * `proof_of_payment_url` holds either an object path in the private `proof-of-payments` bucket or a
 * legacy full Storage URL. A bare path is not a web address, so screens link to the staff-only view
 * route, which turns the stored value into something the browser can open.
 */
export const PROOF_OF_PAYMENTS_BUCKET = 'proof-of-payments';

/** Older rows copied from the EduSite database keep full URLs on that project. */
const LEGACY_STORAGE_HOSTS = ['bppuzibjlxgfwrujzfsz.supabase.co'];

export function proofOfPaymentViewHref(registrationId: string): string {
  return `/api/registrations/${registrationId}/proof-of-payment`;
}

export type StoredProofOfPayment = { kind: 'sign'; path: string } | { kind: 'redirect'; url: string };

/** Returns null for anything we must not open, so the route cannot redirect to an arbitrary site. */
export function resolveStoredProofOfPayment(
  value: string | null | undefined,
  supabaseUrl: string | null | undefined,
): StoredProofOfPayment | null {
  const stored = value?.trim();
  if (!stored) return null;

  if (!/^[a-z][a-z0-9+.-]*:/i.test(stored)) {
    const path = stored.replace(/^\/+/, '').replace(`${PROOF_OF_PAYMENTS_BUCKET}/`, '');
    return path ? { kind: 'sign', path } : null;
  }

  let url: URL;
  let ownHost: string | null = null;
  try {
    url = new URL(stored);
    ownHost = supabaseUrl ? new URL(supabaseUrl).host : null;
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;

  if (url.host === ownHost) {
    const marker = new RegExp(
      `^/storage/v1/object/(?:public|authenticated|sign)/${PROOF_OF_PAYMENTS_BUCKET}/(.+)$`,
    );
    const match = url.pathname.match(marker);
    return match?.[1] ? { kind: 'sign', path: decodeURIComponent(match[1]) } : null;
  }

  return LEGACY_STORAGE_HOSTS.includes(url.host) ? { kind: 'redirect', url: url.toString() } : null;
}
