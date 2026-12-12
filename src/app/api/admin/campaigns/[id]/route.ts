import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { forbiddenResponse, verifySuperAdmin } from '@/lib/auth-helpers';
import { getServiceRoleClient } from '@/lib/supabase';

type Context = { params: { id: string } };

/** PATCH /api/admin/campaigns/[id] - only the slot limit and the active switch. */
export async function PATCH(request: NextRequest, { params }: Context) {
  if (!(await verifySuperAdmin())) {
    return forbiddenResponse('SuperAdmin access required');
  }

  try {
    const body = await request.json();
    const updates: { max_redemptions?: number; active?: boolean } = {};
    if (Number.isInteger(body.max_redemptions) && body.max_redemptions >= 0) {
      updates.max_redemptions = body.max_redemptions;
    }
    if (typeof body.active === 'boolean') updates.active = body.active;
    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'Nothing valid to update' }, { status: 400 });
    }

    const { data, error } = await getServiceRoleClient()
      .from('marketing_campaigns')
      .update(updates)
      .eq('id', params.id)
      .select('id');

    if (error) {
      console.error('PATCH /api/admin/campaigns error:', error);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data?.length) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('PATCH /api/admin/campaigns error:', error);
    return NextResponse.json({ error: 'Failed to update campaign' }, { status: 500 });
  }
}

/** DELETE /api/admin/campaigns/[id] */
export async function DELETE(_request: NextRequest, { params }: Context) {
  if (!(await verifySuperAdmin())) {
    return forbiddenResponse('SuperAdmin access required');
  }

  try {
    const { data, error } = await getServiceRoleClient()
      .from('marketing_campaigns')
      .delete()
      .eq('id', params.id)
      .select('id');

    if (error) {
      console.error('DELETE /api/admin/campaigns error:', error);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data?.length) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/admin/campaigns error:', error);
    return NextResponse.json({ error: 'Failed to delete campaign' }, { status: 500 });
  }
}
