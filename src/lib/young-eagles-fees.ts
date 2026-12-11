export const YOUNG_EAGLES_REGISTRATION_FEE_RAND = 400;
export const YOUNG_EAGLES_AFTERCARE_FEE_RAND = 300;

/** Early-bird registration price for 2027, half of the normal fee, confirmed by the school (2026-12-11). */
export const YOUNG_EAGLES_EARLY_BIRD_FEE_RAND = 200;
export const YOUNG_EAGLES_EARLY_BIRD_END = '7 January 2027';

/** Flat late fee on monthly school fees paid after the family's last day (not a percentage). */
export const YOUNG_EAGLES_MONTHLY_LATE_FEE_RAND = 100;

/**
 * Monthly fee payment groups. Each family pays in one group; the last day is the day after the
 * window closes, and the late fee applies after it. Matches the EduDash Pro app's payment windows.
 */
export const YOUNG_EAGLES_PAYMENT_GROUPS = [
  { id: 'month_end', from: '25th', to: '7th', lastDay: '8th' },
  { id: 'mid_month', from: '15th', to: '20th', lastDay: '21st' },
] as const;

export const YOUNG_EAGLES_MONTHLY_FEES = [
  { id: 'baby', label: '6 months - 1 year', amountRand: 950 },
  { id: 'toddler', label: '1 - 3 years', amountRand: 720 },
  { id: 'preschool', label: '4 - 6 years', amountRand: 680 },
] as const;

export const YOUNG_EAGLES_AFTERCARE_FEE = {
  id: 'aftercare',
  label: 'Aftercare',
  amountRand: YOUNG_EAGLES_AFTERCARE_FEE_RAND,
} as const;

export function formatYoungEaglesRand(amountRand: number): string {
  return `R${amountRand}`;
}

export function formatYoungEaglesRandWithCents(amountRand: number): string {
  return `R${amountRand.toFixed(2)}`;
}
