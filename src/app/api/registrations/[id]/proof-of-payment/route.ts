import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { PROOF_OF_PAYMENTS_BUCKET, resolveStoredProofOfPayment } from '@/lib/proof-of-payment-view';
import {
  assertCanManageSchool,
  registrationAuthErrorResponse,
  requireRegistrationStaff,
} from '@/lib/registration-staff-auth';
import { getServiceRoleClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const SIGNED_URL_SECONDS = 300;

/**
 * GET /api/registrations/[id]/proof-of-payment
 * Sends staff of the registration's school to a short-lived link for the uploaded file.
 */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const staff = await requireRegistrationStaff();
    const supabase = getServiceRoleClient();

    const { data, error } = await supabase
      .from('registration_requests')
      .select('organization_id, proof_of_payment_url')
      .eq('id', params.id)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 });
    }
    assertCanManageSchool(staff, data.organization_id);

    const stored = resolveStoredProofOfPayment(
      data.proof_of_payment_url,
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),
    );
    if (!stored) {
      return NextResponse.json({ error: 'No proof of payment to show' }, { status: 404 });
    }
    if (stored.kind === 'redirect') return NextResponse.redirect(stored.url);

    const { data: signed, error: signError } = await supabase.storage
      .from(PROOF_OF_PAYMENTS_BUCKET)
      .createSignedUrl(stored.path, SIGNED_URL_SECONDS);
    if (signError || !signed?.signedUrl) {
      console.error('[Proof of payment view]', signError?.message ?? 'no signed URL');
      return NextResponse.json({ error: 'The file could not be opened' }, { status: 404 });
    }
    return NextResponse.redirect(signed.signedUrl);
  } catch (error) {
    const authResponse = registrationAuthErrorResponse(error);
    if (authResponse) return authResponse;
    console.error('[Proof of payment view] Unexpected error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred' }, { status: 500 });
  }
}
