/**
 * Browser-side calls for the admin screens. All data access goes through API routes, which
 * check the signed-in user's role and school on the server.
 */
export async function adminApi<T = any>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: 'no-store',
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || `Request failed (${response.status})`);
  }
  return result as T;
}

/**
 * Approve through the server route, which creates the parent and learner first and marks the
 * registration approved last. An uploaded proof of payment that is not yet verified is
 * verified first, because the route refuses a fee-paying registration without it.
 */
export async function approveRegistration(registration: {
  id: string;
  proof_of_payment_url?: string | null;
  payment_verified?: boolean | null;
}): Promise<void> {
  if (registration.proof_of_payment_url && !registration.payment_verified) {
    await adminApi('/api/registrations/verify-payment', 'POST', {
      registrationId: registration.id,
      verified: true,
    });
  }
  await adminApi('/api/registrations/approve', 'POST', { registrationId: registration.id });
}
