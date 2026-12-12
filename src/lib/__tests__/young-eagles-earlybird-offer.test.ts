import {
  loadActiveYoungEaglesEarlybirdCampaign,
  loadYoungEaglesEarlybirdOffer,
  summarizeCampaignAllocation,
  summarizeCampaignCounterAllocation,
} from '@/lib/young-eagles-earlybird-offer';

const campaign = {
  id: 'campaign-1',
  organization_id: 'ba79097c-1b93-4b48-bcbe-df73878ab4d1',
  name: 'Young Eagles early bird',
  promo_code: 'EARLYBIRD',
  discount_type: 'percentage',
  discount_value: 50,
  current_redemptions: 0,
  confirmed_redemptions: 0,
  reserved_redemptions: 0,
  max_redemptions: 30,
  pop_reservation_enabled: true,
  active: true,
  start_date: '2026-01-01',
  end_date: '2026-12-31',
  campaign_type: 'early_bird',
  auto_apply: true,
  featured: true,
};

function fakeClient(
  registrations: Array<Record<string, unknown>>,
  campaignRow: Record<string, unknown> = campaign,
  counterResult: { data: Record<string, unknown> | null; error: unknown } = {
    data: campaignRow,
    error: null,
  },
) {
  return {
    from(table: string) {
      const builder = {
        selectedColumns: '',
        select(columns: string) {
          builder.selectedColumns = columns;
          return builder;
        },
        eq() {
          return builder;
        },
        ilike() {
          return builder;
        },
        lte() {
          return builder;
        },
        gte() {
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        async maybeSingle() {
          if (table !== 'marketing_campaigns') return { data: null, error: null };
          if (builder.selectedColumns.includes('reserved_redemptions')) return counterResult;
          return { data: campaignRow, error: null };
        },
        async in() {
          return {
            data: table === 'registration_requests' ? registrations : [],
            error: null,
          };
        },
      };
      return builder;
    },
  };
}

describe('Young Eagles early-bird allocation', () => {
  it('counts approved registrations as confirmed spots', () => {
    expect(
      summarizeCampaignAllocation(
        [
          { status: 'approved', proof_of_payment_url: null, payment_verified: false },
          { status: 'approved', proof_of_payment_url: null, payment_verified: false },
        ],
        30,
      ),
    ).toEqual({ capacity: 30, confirmed: 2, reserved: 0, remaining: 28 });
  });

  it('reserves pending registrations only after POP or verified payment', () => {
    expect(
      summarizeCampaignAllocation(
        [
          { status: 'pending', proof_of_payment_url: 'proofs/one.pdf', payment_verified: false },
          { status: 'pending', proof_of_payment_url: null, payment_verified: true },
          { status: 'pending', proof_of_payment_url: null, payment_verified: false },
          {
            status: 'rejected',
            proof_of_payment_url: 'proofs/rejected.pdf',
            payment_verified: true,
          },
        ],
        30,
      ),
    ).toEqual({ capacity: 30, confirmed: 0, reserved: 2, remaining: 28 });
  });

  it('never returns a negative remaining count and supports unlimited campaigns', () => {
    const rows = Array.from({ length: 31 }, () => ({ status: 'approved' }));
    expect(summarizeCampaignAllocation(rows, 30).remaining).toBe(0);
    expect(summarizeCampaignAllocation(rows, null).remaining).toBeNull();
  });

  it('uses the database-maintained cross-source counters when both are available', () => {
    expect(
      summarizeCampaignCounterAllocation({
        ...campaign,
        current_redemptions: 7,
        confirmed_redemptions: 4,
        reserved_redemptions: 3,
        pop_reservation_enabled: true,
      }),
    ).toEqual({ capacity: 30, confirmed: 4, reserved: 3, remaining: 23 });
  });

  it('loads cross-source counters instead of a conflicting legacy row calculation', async () => {
    const legacyRows = Array.from({ length: 30 }, () => ({ status: 'approved' }));
    const client = fakeClient(legacyRows, {
      ...campaign,
      confirmed_redemptions: 4,
      reserved_redemptions: 3,
      pop_reservation_enabled: true,
    });

    await expect(
      loadYoungEaglesEarlybirdOffer(client as never, new Date('2026-12-05T10:00:00Z')),
    ).resolves.toMatchObject({
      allocation: { capacity: 30, confirmed: 4, reserved: 3, remaining: 23 },
      available: true,
    });
  });

  it('uses the synced reservation count even if the configuration flag is stale', () => {
    expect(
      summarizeCampaignCounterAllocation({
        ...campaign,
        confirmed_redemptions: 4,
        reserved_redemptions: 3,
        pop_reservation_enabled: false,
      }),
    ).toEqual({ capacity: 30, confirmed: 4, reserved: 3, remaining: 23 });
    expect(
      summarizeCampaignAllocation(
        [{ status: 'pending', proof_of_payment_url: 'proofs/one.pdf' }],
        30,
        false,
      ),
    ).toEqual({ capacity: 30, confirmed: 0, reserved: 0, remaining: 30 });
  });

  it('loads the public contract and active banner count from synced counters', async () => {
    const client = fakeClient(
      [
        { status: 'approved', proof_of_payment_url: null, payment_verified: false },
        { status: 'approved', proof_of_payment_url: null, payment_verified: false },
        { status: 'pending', proof_of_payment_url: 'proofs/one.pdf', payment_verified: false },
        { status: 'pending', proof_of_payment_url: null, payment_verified: false },
      ],
      { ...campaign, confirmed_redemptions: 2, reserved_redemptions: 1 },
    );

    await expect(
      loadYoungEaglesEarlybirdOffer(client as never, new Date('2026-12-05T10:00:00Z')),
    ).resolves.toMatchObject({
      organizationId: campaign.organization_id,
      campaignId: campaign.id,
      academicYear: '2027',
      code: 'EARLYBIRD',
      allocation: { capacity: 30, confirmed: 2, reserved: 1, remaining: 27 },
    });
    await expect(
      loadActiveYoungEaglesEarlybirdCampaign(client as never, new Date('2026-12-05T10:00:00Z')),
    ).resolves.toMatchObject({ code: 'EARLYBIRD', remaining: 27, maxRedemptions: 30 });
  });

  it('fails visibly when the synced counter columns are unavailable', async () => {
    const registrations = [
      { status: 'approved', proof_of_payment_url: null, payment_verified: false },
      { status: 'pending', proof_of_payment_url: 'proofs/one.pdf', payment_verified: false },
    ];
    const legacyCampaign = { ...campaign };
    delete (legacyCampaign as Partial<typeof campaign>).pop_reservation_enabled;
    const client = fakeClient(registrations, legacyCampaign, {
      data: null,
      error: { code: '42703', message: 'column does not exist' },
    });

    await expect(
      loadYoungEaglesEarlybirdOffer(client as never, new Date('2026-12-05T10:00:00Z')),
    ).rejects.toThrow('The current early-bird allocation could not be loaded.');
  });

  it('does not hold a spot for an application awaiting proof of payment', async () => {
    const client = fakeClient(
      [{ status: 'pending', proof_of_payment_url: null, payment_verified: false }],
      { ...campaign, current_redemptions: 4 },
    );

    await expect(
      loadYoungEaglesEarlybirdOffer(client as never, new Date('2026-12-05T10:00:00Z')),
    ).resolves.toMatchObject({
      allocation: { capacity: 30, confirmed: 0, reserved: 0, remaining: 30 },
    });
  });

  it('does not auto-apply an exhausted offer', async () => {
    const registrations = Array.from({ length: 30 }, () => ({ status: 'approved' }));
    await expect(
      loadActiveYoungEaglesEarlybirdCampaign(
        fakeClient(registrations, { ...campaign, confirmed_redemptions: 30 }) as never,
        new Date('2026-12-05T10:00:00Z'),
      ),
    ).resolves.toBeNull();
  });

  it('does not reserve pending POP spots when the database setting is disabled', async () => {
    const disabledCampaign = { ...campaign, pop_reservation_enabled: false };
    const client = fakeClient(
      [{ status: 'pending', proof_of_payment_url: 'proofs/one.pdf', payment_verified: false }],
      disabledCampaign,
    ) as never;

    await expect(
      loadYoungEaglesEarlybirdOffer(client, new Date('2026-12-05T10:00:00Z')),
    ).resolves.toMatchObject({
      allocation: { capacity: 30, confirmed: 0, reserved: 0, remaining: 30 },
      available: true,
    });
  });

  it('uses both synced counters even when local rows and configuration disagree', async () => {
    const client = fakeClient(
      Array.from({ length: 9 }, () => ({ status: 'approved' })),
      {
        ...campaign,
        confirmed_redemptions: 4,
        reserved_redemptions: 3,
        pop_reservation_enabled: false,
      },
    );

    await expect(
      loadYoungEaglesEarlybirdOffer(client as never, new Date('2026-12-05T10:00:00Z')),
    ).resolves.toMatchObject({
      allocation: { capacity: 30, confirmed: 4, reserved: 3, remaining: 23 },
    });
  });
});
