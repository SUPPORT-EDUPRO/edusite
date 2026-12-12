import { NextResponse } from 'next/server';

import { forbiddenResponse, verifySuperAdmin } from '@/lib/auth-helpers';
import { getServiceRoleClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

/** GET /api/admin/profiles - every user profile, for the platform User Management screen. */
export async function GET() {
  if (!(await verifySuperAdmin())) {
    return forbiddenResponse('SuperAdmin access required');
  }

  try {
    const { data, error } = await getServiceRoleClient()
      .from('profiles')
      .select('id, email, full_name, role, organization_id, preschool_id, created_at, phone')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ success: true, data: data ?? [] });
  } catch (error) {
    console.error('GET /api/admin/profiles error:', error);
    return NextResponse.json({ error: 'Failed to load users' }, { status: 500 });
  }
}
