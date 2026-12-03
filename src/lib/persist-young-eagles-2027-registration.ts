import type { SupabaseClient } from '@supabase/supabase-js';

import { CURRENT_ACADEMIC_YEAR, defaultPreferredStartDate } from '@/lib/academic-year';
import {
  buildRegistrationCampaignPersistFields,
  type RegistrationCampaignView,
} from '@/lib/registration-campaign';
import type { YoungEagles2027RegistrationState } from '@/lib/young-eagles-2027-registration';
import { YOUNG_EAGLES_REGISTRATION_FEE_RAND } from '@/lib/young-eagles-fees';
import {
  YOUNG_EAGLES_ORGANIZATION_ID,
  YOUNG_EAGLES_SCHOOL_NAME,
} from '@/lib/young-eagles-registration';

type RegistrationQueryClient = Pick<SupabaseClient, 'from'>;

export interface PersistYoungEagles2027Input {
  organizationId: string;
  values: YoungEagles2027RegistrationState;
  campaign: RegistrationCampaignView | null;
}

export interface PersistYoungEagles2027Result {
  id: string;
  paymentReference: string;
  registrationFeeAmount: number;
  discountAmount: number;
  campaignCode: string | null;
}

export function splitPersonName(fullName: string): { firstName: string; lastName: string } {
  const trimmed = fullName.trim().replace(/\s+/g, ' ');
  const space = trimmed.indexOf(' ');
  if (space === -1) {
    return { firstName: trimmed, lastName: trimmed };
  }

  return {
    firstName: trimmed.slice(0, space),
    lastName: trimmed.slice(space + 1).trim(),
  };
}

const MAX_REFERENCE_NAME_LENGTH = 40;

function randomPaymentReference(): string {
  return `REG-${CURRENT_ACADEMIC_YEAR}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()}`;
}

/**
 * A human-readable, bank-statement-friendly starting point for the payment reference,
 * e.g. "AMAHLE MOKOENA-2027". Falls back to '' when the child's name has nothing a
 * parent could type into an EFT reference field (e.g. a non-Latin script), so the
 * caller can fall back to the old random reference instead of an empty one.
 */
export function buildPaymentReferenceBase(firstName: string, lastName: string): string {
  const clean = (value: string) => value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const name = [clean(firstName), clean(lastName)]
    .filter(Boolean)
    .join(' ')
    .slice(0, MAX_REFERENCE_NAME_LENGTH)
    .trim();
  return name ? `${name}-${CURRENT_ACADEMIC_YEAR}` : '';
}

/**
 * Appends -2, -3, ... when another registration at this school already used the
 * same name-based reference, so two "JOHN SMITH-2027" applications stay distinguishable
 * on a bank statement. Falls back to the old random format if the base is unusable.
 */
export async function resolveUniquePaymentReference(
  client: RegistrationQueryClient,
  organizationId: string,
  base: string,
): Promise<string> {
  if (!base) return randomPaymentReference();

  const { data } = await client
    .from('registration_requests')
    .select('payment_reference')
    .eq('organization_id', organizationId)
    .ilike('payment_reference', `${base}%`);

  const used = new Set(
    ((data ?? []) as { payment_reference: string | null }[]).map((entry) =>
      String(entry.payment_reference ?? '').toUpperCase(),
    ),
  );
  if (!used.has(base)) return base;

  for (let suffix = 2; suffix <= 99; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
  return randomPaymentReference();
}

export function buildYoungEagles2027RegistrationRow(input: PersistYoungEagles2027Input) {
  if (input.organizationId !== YOUNG_EAGLES_ORGANIZATION_ID) {
    throw new Error('Young Eagles registration can only be submitted for Young Eagles Preschool.');
  }

  const child = splitPersonName(input.values.childLegalName);
  const persistFields = buildRegistrationCampaignPersistFields({
    campaign: input.campaign,
    typedCode: input.campaign?.code,
    baseFeeRand: YOUNG_EAGLES_REGISTRATION_FEE_RAND,
  });
  const paymentReferenceBase = buildPaymentReferenceBase(child.firstName, child.lastName);

  return {
    paymentReferenceBase,
    persistFields,
    row: {
      organization_id: YOUNG_EAGLES_ORGANIZATION_ID,
      guardian_name: input.values.guardianLegalName.trim(),
      guardian_email: input.values.email.trim(),
      guardian_phone: input.values.mobile.trim(),
      guardian_address: input.values.address.trim() || null,
      secondary_guardian_relationship: input.values.relationship,
      student_first_name: child.firstName,
      student_last_name: child.lastName,
      student_dob: input.values.childDateOfBirth,
      emergency_contact_name: input.values.emergencyContact.trim() || null,
      emergency_contact_phone: input.values.emergencyContactPhone.trim() || null,
      emergency_contact_relationship: input.values.emergencyContactRelationship.trim() || null,
      preferred_start_date: defaultPreferredStartDate(),
      special_requests: [
        input.values.intendedStart,
        input.values.healthSupportDisclosure,
        input.values.alternateContact,
        input.values.communicationPreference,
      ]
        .map((value) => value.trim())
        .filter(Boolean)
        .join('\n'),
      coupon_code: persistFields.coupon_code,
      sibling_enrolled: input.values.siblingEnrolled,
      campaign_applied: persistFields.campaign_applied,
      discount_amount: persistFields.discount_amount,
      registration_fee_amount: persistFields.registration_fee_amount,
      registration_fee_paid: false,
      academic_year: CURRENT_ACADEMIC_YEAR,
      status: 'pending',
      priority_points: input.values.siblingEnrolled ? 5 : 0,
      consent_photography: input.values.mediaPermission === 'yes',
      consent_marketing: input.values.contactConsent,
      terms_accepted: input.values.termsConsent,
      payment_reference: paymentReferenceBase || randomPaymentReference(),
      documents: {
        source: 'young-eagles-2027',
        school_name: YOUNG_EAGLES_SCHOOL_NAME,
        child_preferred_name: input.values.childPreferredName || null,
        intended_start: input.values.intendedStart,
        document_preference: input.values.documentPreference,
        documents: {
          birth_certificate: input.values.birthCertificate,
          clinic_card: input.values.clinicCard,
          guardian_id: input.values.guardianId,
        },
        media_permission: input.values.mediaPermission,
        campaign: persistFields.campaign_snapshot,
      },
    },
  };
}

export async function persistYoungEagles2027Registration(
  client: RegistrationQueryClient,
  input: PersistYoungEagles2027Input,
): Promise<PersistYoungEagles2027Result> {
  const { paymentReferenceBase, persistFields, row } = buildYoungEagles2027RegistrationRow(input);
  const paymentReference = paymentReferenceBase
    ? await resolveUniquePaymentReference(client, YOUNG_EAGLES_ORGANIZATION_ID, paymentReferenceBase)
    : row.payment_reference;
  row.payment_reference = paymentReference;

  if (row.student_dob) {
    const { data: existing } = await client
      .from('registration_requests')
      .select('id, status')
      .eq('organization_id', YOUNG_EAGLES_ORGANIZATION_ID)
      .eq('student_first_name', row.student_first_name)
      .eq('student_last_name', row.student_last_name)
      .eq('student_dob', row.student_dob)
      .maybeSingle();

    if (existing) {
      throw new Error(
        `A registration for ${row.student_first_name} ${row.student_last_name} already exists. Please contact the school if you need to update information.`,
      );
    }
  }

  const { data, error } = await client
    .from('registration_requests')
    .insert(row)
    .select('id')
    .single();
  if (error || !data?.id) {
    throw new Error(error?.message || 'Failed to submit registration. Please try again.');
  }

  return {
    id: data.id,
    paymentReference,
    registrationFeeAmount: persistFields.registration_fee_amount,
    discountAmount: persistFields.discount_amount,
    campaignCode: persistFields.coupon_code,
  };
}
