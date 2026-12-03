import { CURRENT_ACADEMIC_YEAR, defaultPreferredStartDate } from '@/lib/academic-year';
import {
  buildYoungEagles2027RegistrationRow,
  persistYoungEagles2027Registration,
  splitPersonName,
} from '@/lib/persist-young-eagles-2027-registration';
import { initialYoungEagles2027RegistrationState } from '@/lib/young-eagles-2027-registration';
import { YOUNG_EAGLES_ORGANIZATION_ID } from '@/lib/young-eagles-registration';

const values = {
  ...initialYoungEagles2027RegistrationState,
  guardianLegalName: 'Naledi Mokoena',
  email: 'naledi@example.com',
  mobile: '+27 72 000 0000',
  relationship: 'Parent',
  childLegalName: 'Amahle Mokoena',
  childDateOfBirth: '2020-04-12',
  intendedStart: 'Start of the 2027 school year',
  emergencyContact: 'Thandiwe Mokoena',
  emergencyContactPhone: '0820001111',
  emergencyContactRelationship: 'Grandmother',
  siblingEnrolled: true,
  termsConsent: true,
  contactConsent: true,
  mediaPermission: 'yes' as const,
};

const campaign = {
  id: 'campaign-sibling',
  organizationId: YOUNG_EAGLES_ORGANIZATION_ID,
  code: 'SIBLING',
  name: 'Sibling waiver',
  discountType: 'waive_registration' as const,
  discountValue: 0,
  discountAmount: 400,
  finalAmount: 0,
  remaining: 8,
  maxRedemptions: 20,
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  autoApply: false,
};

describe('persistYoungEagles2027Registration', () => {
  it('splits a child legal name without inventing a surname', () => {
    expect(splitPersonName('Amahle Mokoena')).toEqual({
      firstName: 'Amahle',
      lastName: 'Mokoena',
    });
    expect(splitPersonName('Amahle')).toEqual({
      firstName: 'Amahle',
      lastName: 'Amahle',
    });
  });

  it('builds a Young Eagles 2027 insert for the live tenant only', () => {
    const built = buildYoungEagles2027RegistrationRow({
      organizationId: YOUNG_EAGLES_ORGANIZATION_ID,
      values,
      campaign,
    });

    expect(built.row.organization_id).toBe(YOUNG_EAGLES_ORGANIZATION_ID);
    expect(built.row.academic_year).toBe(CURRENT_ACADEMIC_YEAR);
    expect(built.row.preferred_start_date).toBe(defaultPreferredStartDate());
    expect(built.row.student_first_name).toBe('Amahle');
    expect(built.row.student_last_name).toBe('Mokoena');
    expect(built.row.sibling_enrolled).toBe(true);
    expect(built.row.campaign_applied).toBe('campaign-sibling');
    expect(built.row.coupon_code).toBe('SIBLING');
    expect(built.row.discount_amount).toBe(400);
    expect(built.row.registration_fee_amount).toBe(0);
    expect(built.row.terms_accepted).toBe(true);
    expect(built.paymentReferenceBase).toBe(`AMAHLE MOKOENA-${CURRENT_ACADEMIC_YEAR}`);
    expect(built.row.payment_reference).toBe(`AMAHLE MOKOENA-${CURRENT_ACADEMIC_YEAR}`);
    // Must match the live `registration_requests.emergency_contact_relationship` column
    // (migrations/add_registration_fields.sql) and what the EduDash sync edge function
    // reads back (supabase/functions/sync-registration-to-edudash/index.ts) — a mismatch
    // here breaks every submission, not just ones with an emergency contact filled in.
    expect(built.row).not.toHaveProperty('emergency_contact_relation');
    expect(built.row.emergency_contact_name).toBe('Thandiwe Mokoena');
    expect(built.row.emergency_contact_phone).toBe('0820001111');
    expect(built.row.emergency_contact_relationship).toBe('Grandmother');
  });

  it('rejects a forged organization id', () => {
    expect(() =>
      buildYoungEagles2027RegistrationRow({
        organizationId: '00000000-0000-0000-0000-000000000000',
        values,
        campaign: null,
      }),
    ).toThrow('Young Eagles registration can only be submitted for Young Eagles Preschool.');
  });

  it('persists a pending row and rejects a duplicate child', async () => {
    let inserted = null as Record<string, unknown> | null;
    const client = {
      from() {
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          async ilike() {
            return { data: [] };
          },
          async maybeSingle() {
            return { data: inserted ? { id: 'existing', status: 'pending' } : null };
          },
          insert(row: Record<string, unknown>) {
            inserted = row;
            return {
              select() {
                return this;
              },
              async single() {
                return { data: { id: 'reg-1' }, error: null };
              },
            };
          },
        };
      },
    };

    const first = await persistYoungEagles2027Registration(client as never, {
      organizationId: YOUNG_EAGLES_ORGANIZATION_ID,
      values,
      campaign: null,
    });
    expect(first.id).toBe('reg-1');
    expect(first.paymentReference).toBe(`AMAHLE MOKOENA-${CURRENT_ACADEMIC_YEAR}`);
    expect(inserted?.academic_year).toBe(CURRENT_ACADEMIC_YEAR);
    expect(inserted?.organization_id).toBe(YOUNG_EAGLES_ORGANIZATION_ID);
    expect(inserted?.status).toBe('pending');
    expect(inserted?.payment_reference).toBe(`AMAHLE MOKOENA-${CURRENT_ACADEMIC_YEAR}`);

    await expect(
      persistYoungEagles2027Registration(client as never, {
        organizationId: YOUNG_EAGLES_ORGANIZATION_ID,
        values,
        campaign: null,
      }),
    ).rejects.toThrow('already exists');
  });

  it('appends a disambiguating suffix when the name reference is already in use', async () => {
    const client = {
      from() {
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          async ilike(_column: string, pattern: string) {
            const base = pattern.replace(/%$/, '');
            return { data: [{ payment_reference: base }] };
          },
          async maybeSingle() {
            return { data: null };
          },
          insert(row: Record<string, unknown>) {
            return {
              select() {
                return this;
              },
              async single() {
                expect(row.payment_reference).toBe(`AMAHLE MOKOENA-${CURRENT_ACADEMIC_YEAR}-2`);
                return { data: { id: 'reg-2' }, error: null };
              },
            };
          },
        };
      },
    };

    const result = await persistYoungEagles2027Registration(client as never, {
      organizationId: YOUNG_EAGLES_ORGANIZATION_ID,
      values,
      campaign: null,
    });
    expect(result.paymentReference).toBe(`AMAHLE MOKOENA-${CURRENT_ACADEMIC_YEAR}-2`);
  });
});
