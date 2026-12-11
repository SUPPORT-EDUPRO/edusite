import { NextRequest, NextResponse } from 'next/server';

import { schoolSender, sendTransactionalEmail } from '@/lib/email/transactional';
import { generateRegistrationConfirmation } from '@/lib/email-templates/registration-confirmation';
import { YOUNG_EAGLES_PRIMARY_EMAIL } from '@/lib/young-eagles-contact';
import {
  assertCanManageSchool,
  registrationAuthErrorResponse,
  requireRegistrationStaff,
} from '@/lib/registration-staff-auth';
import { getServiceRoleClient } from '@/lib/supabase';

/**
 * POST /api/registrations/resend-email
 *
 * Resend the registration confirmation email to a parent
 */
export async function POST(request: NextRequest) {
  try {
    const staff = await requireRegistrationStaff();

    // Use service role client for admin operations
    const supabase = getServiceRoleClient();

    // Get request body
    const { registrationId } = await request.json();

    if (!registrationId) {
      return NextResponse.json({ error: 'Registration ID is required' }, { status: 400 });
    }

    // Get registration details
    const { data: registration, error: regError } = await supabase
      .from('registration_requests')
      .select('*')
      .eq('id', registrationId)
      .single();

    if (regError || !registration) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 });
    }

    assertCanManageSchool(staff, registration.organization_id);

    // Get organization details for school name
    const { data: orgData } = await supabase
      .from('preschools')
      .select('name')
      .eq('id', registration.organization_id)
      .single();

    const schoolName = orgData?.name || 'Young Eagles Education Centre';

    // The fee and discount come from the saved application (a waived fee is 0, not the full fee).
    const registrationFee = Number(registration.registration_fee_amount ?? 0);
    const discountAmount = Number(registration.discount_amount ?? 0);

    // Generate email content
    const emailContent = generateRegistrationConfirmation({
      parentName: registration.guardian_name,
      parentEmail: registration.guardian_email,
      studentName: `${registration.student_first_name} ${registration.student_last_name}`,
      schoolName: schoolName,
      registrationId: registration.id,
      registrationFee,
      discountApplied: discountAmount > 0,
      originalFee: registrationFee + discountAmount,
      paymentReference: registration.payment_reference,
      proofReceived: Boolean(registration.proof_of_payment_url || registration.payment_verified),
    });

    const sent = await sendTransactionalEmail(
      {
        to: registration.guardian_email,
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text,
        replyTo: YOUNG_EAGLES_PRIMARY_EMAIL.label,
        from: schoolSender(schoolName),
        kind: 'registration_confirmation_resend',
        registrationId: registration.id,
        organizationId: registration.organization_id,
        userId: staff.userId,
      },
      supabase,
    );

    if (!sent.ok) {
      console.error('Failed to send email:', sent.status, sent.error);
      return NextResponse.json(
        { error: `Failed to send email: ${sent.error || 'Unknown error'}` },
        { status: 500 },
      );
    }

    console.log('Confirmation email resent for registration:', registration.id);

    return NextResponse.json({
      success: true,
      message: 'Email resent successfully',
      data: {
        email: registration.guardian_email,
        registrationId: registration.id,
      },
    });
  } catch (error) {
    const authResponse = registrationAuthErrorResponse(error);
    if (authResponse) return authResponse;
    console.error('Resend email error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
