import type { SupabaseClient } from '@supabase/supabase-js';

import { CURRENT_ACADEMIC_YEAR } from '@/lib/academic-year';
import {
  applyRegistrationFeeDiscount,
  isCampaignInDateWindow,
  MARKETING_CAMPAIGN_COUNTER_COLUMNS,
  MARKETING_CAMPAIGN_PUBLIC_COLUMNS,
  type MarketingCampaignRow,
  type RegistrationCampaignView,
  toRegistrationCampaignView,
} from '@/lib/registration-campaign';
import { YOUNG_EAGLES_REGISTRATION_FEE_RAND } from '@/lib/young-eagles-fees';
import { YOUNG_EAGLES_ORGANIZATION_ID } from '@/lib/young-eagles-registration';

export const YOUNG_EAGLES_EARLYBIRD_CODE = 'EARLYBIRD';

type EarlybirdQueryClient = Pick<SupabaseClient, 'from'>;

export interface CampaignAllocationRow {
  status?: string | null;
  proof_of_payment_url?: string | null;
  payment_verified?: boolean | null;
}

export interface YoungEaglesEarlybirdOffer {
  organizationId: string;
  campaignId: string;
  academicYear: string;
  code: string;
  name: string;
  discount: {
    type: string;
    value: number;
    amountRand: number;
  };
  registrationFee: {
    originalRand: number;
    payableRand: number;
  };
  allocation: {
    capacity: number | null;
    confirmed: number;
    reserved: number;
    remaining: number | null;
  };
  validity: {
    startsAt: string;
    endsAt: string;
  };
  available: boolean;
}

export function summarizeCampaignAllocation(
  rows: CampaignAllocationRow[],
  capacity: number | null,
  popReservationEnabled = true,
): YoungEaglesEarlybirdOffer['allocation'] {
  const confirmed = rows.filter((row) => row.status === 'approved').length;
  const reserved = popReservationEnabled
    ? rows.filter(
        (row) =>
          row.status === 'pending' &&
          (Boolean(row.proof_of_payment_url?.trim()) || row.payment_verified === true),
      ).length
    : 0;

  return {
    capacity,
    confirmed,
    reserved,
    remaining: capacity == null ? null : Math.max(0, capacity - confirmed - reserved),
  };
}

function nonNegativeCounter(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.max(0, Math.trunc(value));
}

export function summarizeCampaignCounterAllocation(
  campaign: MarketingCampaignRow,
): YoungEaglesEarlybirdOffer['allocation'] | null {
  const capacity = nonNegativeCounter(campaign.max_redemptions);
  const confirmed = nonNegativeCounter(campaign.confirmed_redemptions);
  const reserved = nonNegativeCounter(campaign.reserved_redemptions);

  // DashPro maintains these counters across every registration source. Missing
  // values make the offer unavailable rather than showing a guessed count.
  if (confirmed == null || reserved == null) return null;

  return {
    capacity,
    confirmed,
    reserved,
    remaining: capacity == null ? null : Math.max(0, capacity - confirmed - reserved),
  };
}

function toOffer(
  campaign: MarketingCampaignRow,
  allocation: YoungEaglesEarlybirdOffer['allocation'],
): YoungEaglesEarlybirdOffer | null {
  const code = campaign.promo_code?.trim();
  if (!code) return null;

  const discount = applyRegistrationFeeDiscount(campaign, YOUNG_EAGLES_REGISTRATION_FEE_RAND);
  if (discount.discountAmount <= 0) return null;

  return {
    organizationId: campaign.organization_id,
    campaignId: campaign.id,
    academicYear: CURRENT_ACADEMIC_YEAR,
    code,
    name: campaign.name?.trim() || code,
    discount: {
      type: discount.discountType,
      value: discount.discountValue,
      amountRand: discount.discountAmount,
    },
    registrationFee: {
      originalRand: YOUNG_EAGLES_REGISTRATION_FEE_RAND,
      payableRand: discount.finalAmount,
    },
    allocation,
    validity: {
      startsAt: campaign.start_date || '',
      endsAt: campaign.end_date || '',
    },
    available: allocation.remaining == null || allocation.remaining > 0,
  };
}

async function loadYoungEaglesEarlybirdOfferRecord(
  client: EarlybirdQueryClient,
  now = new Date(),
): Promise<{
  campaign: MarketingCampaignRow;
  offer: YoungEaglesEarlybirdOffer;
} | null> {
  const { data: campaign, error: campaignError } = await client
    .from('marketing_campaigns')
    .select(MARKETING_CAMPAIGN_PUBLIC_COLUMNS)
    .eq('organization_id', YOUNG_EAGLES_ORGANIZATION_ID)
    .eq('active', true)
    .ilike('promo_code', YOUNG_EAGLES_EARLYBIRD_CODE)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (campaignError) {
    throw new Error('The current early-bird offer could not be loaded.');
  }
  if (!campaign) return null;

  let typedCampaign = campaign as MarketingCampaignRow;
  if (!isCampaignInDateWindow(typedCampaign, now)) return null;

  // DashPro owns this allocation. A missing counter read must fail visibly;
  // local registrations cannot reconstruct redemptions from other sources.
  const { data: counterRow, error: counterError } = await client
    .from('marketing_campaigns')
    .select(MARKETING_CAMPAIGN_COUNTER_COLUMNS)
    .eq('id', typedCampaign.id)
    .maybeSingle();
  if (counterError || !counterRow) {
    throw new Error('The current early-bird allocation could not be loaded.');
  }
  typedCampaign = { ...typedCampaign, ...(counterRow as Partial<MarketingCampaignRow>) };

  const counterAllocation = summarizeCampaignCounterAllocation(typedCampaign);
  if (!counterAllocation) {
    throw new Error('The current early-bird allocation could not be loaded.');
  }
  const offer = toOffer(typedCampaign, counterAllocation);
  return offer ? { campaign: typedCampaign, offer } : null;
}

export async function loadYoungEaglesEarlybirdOffer(
  client: EarlybirdQueryClient,
  now = new Date(),
): Promise<YoungEaglesEarlybirdOffer | null> {
  return (await loadYoungEaglesEarlybirdOfferRecord(client, now))?.offer ?? null;
}

export async function loadActiveYoungEaglesEarlybirdCampaign(
  client: EarlybirdQueryClient,
  now = new Date(),
): Promise<RegistrationCampaignView | null> {
  const result = await loadYoungEaglesEarlybirdOfferRecord(client, now);
  if (!result?.offer.available) return null;

  return toRegistrationCampaignView(
    {
      ...result.campaign,
      current_redemptions: result.offer.allocation.confirmed + result.offer.allocation.reserved,
    },
    YOUNG_EAGLES_REGISTRATION_FEE_RAND,
  );
}
