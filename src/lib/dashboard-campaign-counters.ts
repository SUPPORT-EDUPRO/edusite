export interface CampaignCounterSummary {
  capacity: number | null;
  confirmed: number;
  reserved: number;
  remaining: number | null;
}

function nonNegativeInteger(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.trunc(value));
}

export function summarizeDashboardCampaignCounters(input: {
  max_redemptions?: number | null;
  confirmed_redemptions?: number | null;
  reserved_redemptions?: number | null;
}): CampaignCounterSummary {
  const capacity = input.max_redemptions == null ? null : nonNegativeInteger(input.max_redemptions);
  const confirmed = nonNegativeInteger(input.confirmed_redemptions);
  const reserved = nonNegativeInteger(input.reserved_redemptions);

  return {
    capacity,
    confirmed,
    reserved,
    remaining: capacity == null ? null : Math.max(0, capacity - confirmed - reserved),
  };
}
