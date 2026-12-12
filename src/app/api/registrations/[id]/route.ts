import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import {
  assertCanManageSchool,
  registrationAuthErrorResponse,
  requireRegistrationStaff,
} from '@/lib/registration-staff-auth';
import { getServiceRoleClient } from '@/lib/supabase';

/**
 * GET /api/registrations/[id]
 * One registration, only for staff who may manage the school it belongs to.
 */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const staff = await requireRegistrationStaff();

    const { data, error } = await getServiceRoleClient()
      .from('registration_requests')
      .select('*, preschools:organization_id ( name )')
      .eq('id', params.id)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 });
    }
    assertCanManageSchool(staff, data.organization_id);

    // The admin screens read the school name from `organizations`.
    const { preschools, ...row } = data;
    return NextResponse.json({ success: true, data: { ...row, organizations: preschools ?? null } });
  } catch (error) {
    const authResponse = registrationAuthErrorResponse(error);
    if (authResponse) return authResponse;
    console.error('[Registration API] Unexpected error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred' }, { status: 500 });
  }
}
