import { summarizeDashboardCampaignCounters } from '@/lib/dashboard-campaign-counters';

describe('summarizeDashboardCampaignCounters', () => {
  it('subtracts confirmed and reserved DashPro counters from capacity', () => {
    expect(
      summarizeDashboardCampaignCounters({
        max_redemptions: 30,
        confirmed_redemptions: 4,
        reserved_redemptions: 3,
      }),
    ).toEqual({ capacity: 30, confirmed: 4, reserved: 3, remaining: 23 });
  });

  it('clamps stale or malformed counters without showing negative spots', () => {
    expect(
      summarizeDashboardCampaignCounters({
        max_redemptions: 2,
        confirmed_redemptions: 4,
        reserved_redemptions: -1,
      }),
    ).toEqual({ capacity: 2, confirmed: 4, reserved: 0, remaining: 0 });
  });

  it('reports unlimited capacity when the campaign has no maximum', () => {
    expect(
      summarizeDashboardCampaignCounters({
        max_redemptions: null,
        confirmed_redemptions: 4,
        reserved_redemptions: 3,
      }),
    ).toEqual({ capacity: null, confirmed: 4, reserved: 3, remaining: null });
  });

  it('counts synced reservations even if configuration arrives stale', () => {
    expect(
      summarizeDashboardCampaignCounters({
        max_redemptions: 30,
        confirmed_redemptions: 4,
        reserved_redemptions: 3,
      }),
    ).toEqual({ capacity: 30, confirmed: 4, reserved: 3, remaining: 23 });
  });

  it('reduces remaining spots when the synced confirmed count increases', () => {
    const base = {
      max_redemptions: 30,
      reserved_redemptions: 0,
      pop_reservation_enabled: true,
    };
    expect(
      summarizeDashboardCampaignCounters({ ...base, confirmed_redemptions: 4 }).remaining,
    ).toBe(26);
    expect(
      summarizeDashboardCampaignCounters({ ...base, confirmed_redemptions: 5 }).remaining,
    ).toBe(25);
  });
});
