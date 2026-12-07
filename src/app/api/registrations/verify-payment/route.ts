import { NextRequest, NextResponse } from 'next/server';

import {
  assertCanManageSchool,
  registrationAuthErrorResponse,
  requireRegistrationStaff,
} from '@/lib/registration-staff-auth';
import { getServiceRoleClient } from '@/lib/supabase';

export async function POST(req: NextRequest) {
  try {
    const { registrationId, verified } = await req.json();

    if (typeof registrationId !== 'string' || typeof verified !== 'boolean') {
      return NextResponse.json(
        { error: 'Missing required fields: registrationId, verified' },
        { status: 400 },
      );
    }

    const staff = await requireRegistrationStaff();
    const supabase = getServiceRoleClient();
    const { data: registration, error: fetchError } = await supabase
      .from('registration_requests')
      .select('id, organization_id')
      .eq('id', registrationId)
      .maybeSingle();

    if (fetchError || !registration) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 });
    }
    assertCanManageSchool(staff, registration.organization_id);

    const { data, error } = await supabase
      .from('registration_requests')
      .update({
        payment_verified: verified,
        payment_date: verified ? new Date().toISOString() : null,
      })
      .eq('id', registrationId)
      .eq('organization_id', registration.organization_id)
      .select()
      .single();

    if (error) {
      console.error('Error verifying payment:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      data,
      message: verified ? 'Payment verified successfully' : 'Payment verification removed',
    });
  } catch (error: unknown) {
    const authResponse = registrationAuthErrorResponse(error);
    if (authResponse) return authResponse;
    console.error('Verify payment error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
