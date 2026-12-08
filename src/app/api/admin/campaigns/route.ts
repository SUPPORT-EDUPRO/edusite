import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { forbiddenResponse, verifySuperAdmin } from '@/lib/auth-helpers';
import { getServiceRoleClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const CAMPAIGN_TYPES = new Set([
  'early_bird',
  'sibling_discount',
  'referral_bonus',
  'seasonal_promo',
  'bundle_offer',
  'scholarship',
]);
const DISCOUNT_TYPES = new Set([
  'percentage',
  'fixed_amount',
  'waive_registration',
  'first_month_free',
]);

/** GET /api/admin/campaigns - all campaigns, for the platform admin. */
export async function GET() {
  if (!(await verifySuperAdmin())) {
    return forbiddenResponse('SuperAdmin access required');
  }

  try {
    const { data, error } = await getServiceRoleClient()
      .from('marketing_campaigns')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ success: true, data: data ?? [] });
  } catch (error) {
    console.error('GET /api/admin/campaigns error:', error);
    return NextResponse.json({ error: 'Failed to load campaigns' }, { status: 500 });
  }
}

/**
 * POST /api/admin/campaigns - create a campaign for the signed-in admin's own organisation.
 * The organisation comes from their profile, never from the request. Redemption counters are
 * owned by DashPro and are not writable here.
 */
export async function POST(request: NextRequest) {
  const admin = await verifySuperAdmin();
  if (!admin) {
    return forbiddenResponse('SuperAdmin access required');
  }

  try {
    if (!admin.organization_id) {
      return NextResponse.json(
        { error: 'Could not determine your organization. Please contact support.' },
        { status: 400 },
      );
    }

    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const promoCode =
      typeof body.promo_code === 'string' ? body.promo_code.trim().toUpperCase() : '';
    if (
      !name ||
      !promoCode ||
      !CAMPAIGN_TYPES.has(body.campaign_type) ||
      !DISCOUNT_TYPES.has(body.discount_type)
    ) {
      return NextResponse.json({ error: 'Invalid campaign details' }, { status: 400 });
    }

    const { error } = await getServiceRoleClient()
      .from('marketing_campaigns')
      .insert({
        organization_id: admin.organization_id,
        name,
        promo_code: promoCode,
        campaign_type: body.campaign_type,
        description: body.description || null,
        terms_conditions: body.terms_conditions || null,
        discount_type: body.discount_type,
        discount_value: ['percentage', 'fixed_amount'].includes(body.discount_type)
          ? body.discount_value
          : null,
        max_redemptions: body.max_redemptions,
        start_date: body.start_date,
        end_date: body.end_date,
        active: body.active === true,
      });

    if (error) {
      console.error('POST /api/admin/campaigns error:', error);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error('POST /api/admin/campaigns error:', error);
    return NextResponse.json({ error: 'Failed to create campaign' }, { status: 500 });
  }
}
