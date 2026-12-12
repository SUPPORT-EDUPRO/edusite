import {
  YOUNG_EAGLES_AFTERCARE_HOURS,
  YOUNG_EAGLES_BANKING,
  YOUNG_EAGLES_FIRST_DAY_2027,
  YOUNG_EAGLES_LATEST_PICKUP_BEFORE_AFTERCARE,
  YOUNG_EAGLES_MAPS_URL,
  YOUNG_EAGLES_OFFICE_HOURS,
  YOUNG_EAGLES_OPERATING_DAYS,
  YOUNG_EAGLES_PHYSICAL_ADDRESS,
  YOUNG_EAGLES_PRIMARY_EMAIL,
  YOUNG_EAGLES_PRIMARY_PHONE,
  YOUNG_EAGLES_REQUIRED_DOCUMENTS,
  YOUNG_EAGLES_SCHOOL_HOURS,
  YOUNG_EAGLES_WHATSAPP_URL,
} from '@/lib/young-eagles-contact';
import {
  formatYoungEaglesRand,
  formatYoungEaglesRandWithCents,
  YOUNG_EAGLES_AFTERCARE_FEE,
  YOUNG_EAGLES_EARLY_BIRD_END,
  YOUNG_EAGLES_MONTHLY_FEES,
  YOUNG_EAGLES_MONTHLY_LATE_FEE_RAND,
  YOUNG_EAGLES_PAYMENT_GROUPS,
  YOUNG_EAGLES_REGISTRATION_FEE_RAND,
} from '@/lib/young-eagles-fees';

/**
 * Registration Confirmation Email Template
 *
 * Sent immediately after a parent submits a registration.
 * Provides next steps and important information about the approval process.
 *
 * Layout notes: keeps the Young Eagles purple (#667eea → #764ba2). Every gradient has a solid
 * background-color first, because Outlook on Windows ignores gradients and would otherwise show
 * white text on white. The banking details sit inside step 1.
 *
 * References: the registration fee is paid with the child's name and surname, because a new family
 * has no Young Eagles number yet. Monthly fees are paid with the child's surname and their Young
 * Eagles number. The system code (REG-…) is kept for the upload link and as a fallback to quote.
 */

interface RegistrationConfirmationData {
  parentName: string;
  parentEmail: string;
  studentName: string;
  schoolName: string;
  registrationId: string;
  registrationFee?: number;
  discountApplied?: boolean;
  originalFee?: number;
  paymentReference?: string;
  /** The family has already uploaded (or had verified) their proof of payment. */
  proofReceived?: boolean;
}

/** Cash and ATM deposits carry a bank handling fee that the school passes on. */
export const REGISTRATION_CASH_FEE_RAND = 20;

/** Age bands as the school words them, matching the EduDash Pro fee settings. */
const MONTHLY_FEE_AGE_LABELS: Record<string, string> = {
  baby: '6 to 12 months',
  toddler: '1 to 3 years',
  preschool: '4 to 6 years',
};

const PURPLE = '#667eea';
/** The Young Eagles logo, served from the site's public folder so mail apps can load it. */
export const YOUNG_EAGLES_EMAIL_LOGO_URL =
  'https://edusitepro.edudashpro.org.za/images/schools/young-eagles-logo.png';
const PURPLE_GRADIENT = `background-color: ${PURPLE}; background-image: linear-gradient(135deg, #667eea 0%, #764ba2 100%);`;

/** Names and the school come from the public form, so they are escaped before going into HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function rand(amount: number): string {
  return `R${amount.toFixed(2)}`;
}

function stepNumber(n: number, color: string): string {
  return `<div style="background-color: ${color}; color: #ffffff; width: 44px; height: 44px; line-height: 44px; border-radius: 22px; display: inline-block; text-align: center; font-size: 20px; font-weight: 700; margin-bottom: 12px;">${n}</div>`;
}

export function generateRegistrationConfirmation(data: RegistrationConfirmationData): {
  subject: string;
  html: string;
  text: string;
} {
  const {
    registrationId,
    registrationFee = YOUNG_EAGLES_REGISTRATION_FEE_RAND,
    discountApplied = false,
    originalFee = YOUNG_EAGLES_REGISTRATION_FEE_RAND,
    paymentReference,
    proofReceived = false,
  } = data;

  const parentName = escapeHtml(data.parentName);
  const studentName = escapeHtml(data.studentName);
  const schoolName = escapeHtml(data.schoolName);

  // The bank reference for the registration fee is the child's name and surname.
  const bankReference = data.studentName.trim();
  // The system code links the upload page to this registration. The record id is only a fallback.
  const reference = paymentReference || registrationId.slice(-12);
  const referenceHtml = escapeHtml(reference);
  const uploadUrl = `https://edusitepro.edudashpro.org.za/upload-payment?ref=${encodeURIComponent(
    paymentReference || registrationId,
  )}`;
  const whatsappUrl = `${YOUNG_EAGLES_WHATSAPP_URL}?text=${encodeURIComponent(
    `Hi, I have a question about the registration for ${bankReference} (code ${reference})`,
  )}`;

  const feeWaived = registrationFee <= 0;
  const showDiscount = discountApplied && !feeWaived && originalFee > registrationFee;
  const cashTotal = registrationFee + REGISTRATION_CASH_FEE_RAND;

  const subject = `Registration received for ${data.studentName}: next steps`;

  const feeHtml = feeWaived
    ? `<span style="color: #28a745; font-size: 26px; font-weight: bold;">FEE WAIVED</span><br><span style="color: #555555; font-size: 15px;">${rand(0)}. Your registration fee has been waived, so there is nothing to pay.</span>`
    : showDiscount
      ? `<span style="color: #28a745; font-size: 26px; font-weight: bold;">${rand(registrationFee)}</span> <span style="text-decoration: line-through; color: #888888; font-size: 17px;">${rand(originalFee)}</span><br><span style="color: #155724; font-size: 15px;">Discount applied: you pay ${rand(registrationFee)} instead of ${rand(originalFee)}. The early-bird price is for families who register by ${YOUNG_EAGLES_EARLY_BIRD_END}.</span>`
      : `<span style="color: #333333; font-size: 26px; font-weight: bold;">${rand(registrationFee)}</span>`;

  const [monthEndGroup, midMonthGroup] = YOUNG_EAGLES_PAYMENT_GROUPS;
  const paymentGroupsSentence = `pay between the ${monthEndGroup.from} and the ${monthEndGroup.to}, or between the ${midMonthGroup.from} and the ${midMonthGroup.to}, whichever suits you`;

  const feeRows = YOUNG_EAGLES_MONTHLY_FEES.map(
    (tier) => `
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #e1bee7; color: #333333; font-size: 16px;">${MONTHLY_FEE_AGE_LABELS[tier.id] ?? tier.label}</td>
                  <td style="padding: 12px 0; border-bottom: 1px solid #e1bee7; color: #333333; font-size: 16px; font-weight: 600; text-align: right; white-space: nowrap;">${formatYoungEaglesRand(tier.amountRand)}.00</td>
                </tr>`,
  ).join('');

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Registration Received</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 0;">
        <table role="presentation" style="max-width: 600px; width: 100%; background-color: #ffffff; border-collapse: collapse;">

          <!-- Header -->
          <tr>
            <td style="${PURPLE_GRADIENT} padding: 28px 24px 36px; text-align: center;">
              <img src="${YOUNG_EAGLES_EMAIL_LOGO_URL}" width="96" height="96" alt="Young Eagles Home Care Centre logo" style="display: block; margin: 0 auto 16px; width: 96px; height: 96px; border: 0; border-radius: 50%; background-color: #ffffff; color: #ffffff; font-size: 13px;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; line-height: 1.25; font-weight: 700;">Registration Received!</h1>
              <p style="margin: 12px 0 0; color: #ffffff; font-size: 18px;">Thank you for choosing ${schoolName}</p>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding: 28px 20px;">

              <p style="margin: 0 0 20px; color: #333333; font-size: 17px; line-height: 1.6;">
                Dear ${parentName},
              </p>

              <p style="margin: 0 0 20px; color: #333333; font-size: 17px; line-height: 1.6;">
                We've received your registration for <strong>${studentName}</strong>. ${
                  feeWaived
                    ? 'We will review the application and let you know the outcome.'
                    : 'Once your payment is confirmed, we review the application and let you know the outcome.'
                }
              </p>
              ${
                proofReceived
                  ? '<p style="background-color: #e8f5e9; border: 2px solid #28a745; border-radius: 8px; padding: 16px; color: #1b5e20; font-size: 16px; line-height: 1.5;"><strong>We already have your proof of payment. Please do not pay again.</strong> You can ignore the payment and upload steps below.</p>'
                  : ''
              }

              <!-- To Complete Registration -->
              <div style="${PURPLE_GRADIENT} border-radius: 8px; padding: 22px 18px; margin: 28px 0; text-align: center;">
                <h2 style="margin: 0 0 8px; color: #ffffff; font-size: 22px; font-weight: 700;">📋 To Complete Your Registration</h2>
                <p style="margin: 0; color: #ffffff; font-size: 16px;">${
                  feeWaived
                    ? 'There is nothing to pay. Here is what happens next.'
                    : 'Follow the steps below to finalise your application'
                }</p>
              </div>

              <!-- Fee and reference -->
              <div style="background-color: #f8f9fa; border-radius: 8px; padding: 20px 18px; margin: 0 0 28px;">
                <p style="margin: 0 0 6px; color: #555555; font-size: 15px;"><strong>Registration Fee:</strong></p>
                <p style="margin: 0 0 18px; line-height: 1.5;">${feeHtml}</p>
                ${
                  feeWaived
                    ? ''
                    : `<p style="margin: 0 0 6px; color: #555555; font-size: 15px;"><strong>Your Payment Reference:</strong></p>
                <p style="margin: 0 0 6px; color: ${PURPLE}; font-size: 20px; font-family: 'Courier New', monospace; font-weight: bold; word-break: break-word;">${studentName}</p>
                <p style="margin: 0; color: #555555; font-size: 14px; line-height: 1.5;">Please use your child's name and surname as the reference when you pay. It links your payment to ${studentName}.</p>`
                }
              </div>

              ${
                feeWaived
                  ? ''
                  : `
              <!-- Step 1: pay, with the banking details right here -->
              <div style="background-color: #f8f9fa; border-top: 5px solid ${PURPLE}; padding: 22px 18px; border-radius: 8px; margin-bottom: 18px;">
                <div style="text-align: center;">${stepNumber(1, PURPLE)}</div>
                <h3 style="margin: 0 0 10px; color: #333333; font-size: 19px; font-weight: 600; text-align: center;">Make Your Payment</h3>
                <p style="margin: 0 0 16px; color: #555555; font-size: 16px; line-height: 1.6;">
                  Transfer <strong style="color: #28a745;">${rand(registrationFee)}</strong> to this account, with your child's name and surname as the reference.
                </p>
                <table role="presentation" style="width: 100%; border-collapse: collapse; background-color: #e8f5e9; border-radius: 8px; font-size: 15px;">
                  <tr><td style="padding: 10px 12px 4px; color: #2e7d32; font-weight: 600; width: 40%;">Bank</td><td style="padding: 10px 12px 4px; color: #333333;">${YOUNG_EAGLES_BANKING.bank}</td></tr>
                  <tr><td style="padding: 4px 12px; color: #2e7d32; font-weight: 600;">Account Name</td><td style="padding: 4px 12px; color: #333333;">${YOUNG_EAGLES_BANKING.accountName}</td></tr>
                  <tr><td style="padding: 4px 12px; color: #2e7d32; font-weight: 600;">Account Number</td><td style="padding: 4px 12px; color: #333333; font-family: 'Courier New', monospace;">${YOUNG_EAGLES_BANKING.accountNumber}</td></tr>
                  <tr><td style="padding: 4px 12px; color: #2e7d32; font-weight: 600;">Branch Code</td><td style="padding: 4px 12px; color: #333333; font-family: 'Courier New', monospace;">${YOUNG_EAGLES_BANKING.branchCode}</td></tr>
                  <tr><td style="padding: 4px 12px 10px; color: #2e7d32; font-weight: 600;">Reference</td><td style="padding: 4px 12px 10px; color: #d32f2f; font-family: 'Courier New', monospace; font-weight: 700; word-break: break-word;">${studentName}</td></tr>
                </table>
                <p style="margin: 14px 0 0; color: #555555; font-size: 14px; line-height: 1.5;">
                  ${YOUNG_EAGLES_BANKING.accountName} is the registered name of ${schoolName}'s bank account.
                </p>
                <p style="margin: 10px 0 0; color: #555555; font-size: 14px; line-height: 1.5;">
                  Bank transfer (EFT) is free. You can also pay cash at the school office, ${YOUNG_EAGLES_OPERATING_DAYS} ${YOUNG_EAGLES_OFFICE_HOURS}, or with an ATM deposit. Both add a ${formatYoungEaglesRand(REGISTRATION_CASH_FEE_RAND)} fee, so you would pay ${rand(cashTotal)}.
                </p>
                <p style="margin: 14px 0 0; background-color: #fff3e0; border-radius: 6px; padding: 12px; color: #7a3e00; font-size: 14px; line-height: 1.5;">
                  🔒 We will never change these banking details by email or WhatsApp. If anyone tells you they have changed, please call us on <a href="${YOUNG_EAGLES_PRIMARY_PHONE.href}" style="color: #7a3e00;">${YOUNG_EAGLES_PRIMARY_PHONE.label}</a> before you pay.
                </p>
              </div>

              <!-- Step 2 -->
              <div style="background-color: #f8f9fa; border-top: 5px solid #28a745; padding: 22px 18px; border-radius: 8px; margin-bottom: 18px; text-align: center;">
                ${stepNumber(2, '#28a745')}
                <h3 style="margin: 0 0 10px; color: #333333; font-size: 19px; font-weight: 600;">Save Your Proof of Payment</h3>
                <p style="margin: 0; color: #555555; font-size: 16px; line-height: 1.6;">
                  After paying, take a screenshot or save the bank's confirmation slip.
                </p>
              </div>

              <!-- Step 3 -->
              <div style="background-color: #f8f9fa; border-top: 5px solid #ff9800; padding: 22px 18px; border-radius: 8px; margin-bottom: 18px; text-align: center;">
                ${stepNumber(3, '#ff9800')}
                <h3 style="margin: 0 0 10px; color: #333333; font-size: 19px; font-weight: 600;">Upload Your Proof of Payment</h3>
                <p style="margin: 0 0 18px; color: #555555; font-size: 16px; line-height: 1.6;">
                  Tap the button to upload it. Your registration code is filled in for you. We need this before we can approve the registration.
                </p>
                <a href="${uploadUrl}" style="${PURPLE_GRADIENT} display: inline-block; color: #ffffff; text-decoration: none; padding: 15px 28px; border-radius: 8px; font-weight: 700; font-size: 17px;">
                  📤 Upload Proof of Payment
                </a>
              </div>

              `
              }

              <!-- Step 4 -->
              <div style="background-color: #f8f9fa; border-top: 5px solid #9c27b0; padding: 22px 18px; border-radius: 8px; margin-bottom: 28px; text-align: center;">
                ${feeWaived ? '' : stepNumber(4, '#9c27b0')}
                <h3 style="margin: 0 0 10px; color: #333333; font-size: 19px; font-weight: 600;">Wait for Approval</h3>
                <p style="margin: 0; color: #555555; font-size: 16px; line-height: 1.6;">
                  We ${feeWaived ? 'review' : 'check your payment and review'} the registration within <strong>2 to 3 days</strong>. Once the registration is approved, we email you how to sign in to the EduDash Pro parent app, with your child's Young Eagles number.
                </p>
              </div>

              <!-- Monthly Pricing Information -->
              <div style="background-color: #f3e5f5; border-radius: 8px; padding: 22px 18px; margin: 0 0 28px;">
                <h3 style="margin: 0 0 14px; color: #6a1b9a; font-size: 20px; font-weight: 600; text-align: center;">💰 Monthly Fees</h3>
                <table role="presentation" style="width: 100%; border-collapse: collapse;">
                  <tr>
                    <td style="padding: 0 0 8px; border-bottom: 2px solid #e1bee7; color: #6a1b9a; font-size: 15px; font-weight: 600;">Child's age</td>
                    <td style="padding: 0 0 8px; border-bottom: 2px solid #e1bee7; color: #6a1b9a; font-size: 15px; font-weight: 600; text-align: right;">Per month</td>
                  </tr>${feeRows}
                  <tr>
                    <td style="padding: 12px 0; color: #333333; font-size: 16px;">${YOUNG_EAGLES_AFTERCARE_FEE.label} (optional extra)</td>
                    <td style="padding: 12px 0; color: #333333; font-size: 16px; font-weight: 600; text-align: right; white-space: nowrap;">${formatYoungEaglesRandWithCents(YOUNG_EAGLES_AFTERCARE_FEE.amountRand)}</td>
                  </tr>
                </table>
                <p style="margin: 14px 0 0; color: #555555; font-size: 14px; line-height: 1.5;">
                  Your child's group goes by their age on the first day of the year.
                </p>
                <p style="margin: 8px 0 0; color: #555555; font-size: 14px; line-height: 1.5;">
                  Monthly fees are separate from the once-off registration fee.
                </p>
                <p style="margin: 14px 0 0; color: #333333; font-size: 15px; line-height: 1.6;">
                  <strong>When to pay:</strong> ${paymentGroupsSentence}. Your last day is the ${monthEndGroup.lastDay} or the ${midMonthGroup.lastDay}, depending on your group, and a ${formatYoungEaglesRand(YOUNG_EAGLES_MONTHLY_LATE_FEE_RAND)} late fee applies after that.
                </p>
                <p style="margin: 10px 0 0; color: #333333; font-size: 15px; line-height: 1.6;">
                  <strong>Reference for monthly fees:</strong> your child's surname and their Young Eagles number. We send you the number once the registration is approved.
                </p>
              </div>

              <!-- Starting school -->
              <div style="background-color: #fff8e1; border-radius: 8px; padding: 22px 18px; margin: 0 0 28px;">
                <h3 style="margin: 0 0 12px; color: #7a4f00; font-size: 20px; font-weight: 600; text-align: center;">🎒 Starting School</h3>
                <p style="margin: 0 0 10px; color: #333333; font-size: 16px; line-height: 1.6;">
                  The first school day is <strong>${YOUNG_EAGLES_FIRST_DAY_2027}</strong>.
                </p>
                <p style="margin: 0 0 6px; color: #333333; font-size: 16px; line-height: 1.6;">Please have these documents ready for the school:</p>
                <ul style="margin: 0 0 12px; padding-left: 22px; color: #333333; font-size: 16px; line-height: 1.6;">
                  ${YOUNG_EAGLES_REQUIRED_DOCUMENTS.map((doc) => `<li>${doc.charAt(0).toUpperCase()}${doc.slice(1)}</li>`).join('')}
                </ul>
                <p style="margin: 0; color: #555555; font-size: 14px; line-height: 1.5;">
                  The registration fee is non-refundable. To withdraw your child, please give us 30 days' notice. We can't accept withdrawals in term 4.
                </p>
              </div>

              <!-- Support -->
              <div style="background-color: #e3f2fd; border-radius: 8px; padding: 22px 18px; margin: 0 0 28px; text-align: center;">
                <h3 style="margin: 0 0 12px; color: #0d47a1; font-size: 20px; font-weight: 600;">💬 Need Help?</h3>
                <p style="margin: 0 0 14px; color: #555555; font-size: 16px; line-height: 1.6;">
                  Questions about paying, registering or uploading? Please give your child's name and surname, or your registration code <strong style="font-family: 'Courier New', monospace; word-break: break-all;">${referenceHtml}</strong>.
                </p>
                <p style="margin: 0 0 10px; color: #555555; font-size: 16px;">
                  📧 <a href="${YOUNG_EAGLES_PRIMARY_EMAIL.href}" style="color: ${PURPLE}; text-decoration: none;">${YOUNG_EAGLES_PRIMARY_EMAIL.label}</a>
                </p>
                <p style="margin: 0 0 10px; color: #555555; font-size: 16px;">
                  📞 <a href="${YOUNG_EAGLES_PRIMARY_PHONE.href}" style="color: ${PURPLE}; text-decoration: none;">${YOUNG_EAGLES_PRIMARY_PHONE.label}</a>
                </p>
                <a href="${whatsappUrl}" style="display: inline-block; margin-top: 8px; background-color: #25D366; color: #ffffff; padding: 13px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 16px;">
                  💬 Chat on WhatsApp
                </a>
              </div>

              <!-- Visit us -->
              <div style="background-color: #f8f5ff; border-radius: 8px; padding: 20px 18px; margin: 0 0 28px; border-left: 6px solid #7651d6;">
                <h3 style="margin: 0 0 10px; color: #4b2fa8; font-size: 19px; font-weight: 600;">🕒 School hours and location</h3>
                <p style="margin: 0; color: #555555; font-size: 16px; line-height: 1.7;">
                  ${YOUNG_EAGLES_OPERATING_DAYS}<br>
                  School day ${YOUNG_EAGLES_SCHOOL_HOURS}<br>
                  Aftercare ${YOUNG_EAGLES_AFTERCARE_HOURS}<br>
                  Children collected after ${YOUNG_EAGLES_LATEST_PICKUP_BEFORE_AFTERCARE} join aftercare.<br>
                  ${YOUNG_EAGLES_PHYSICAL_ADDRESS}<br>
                  <a href="${YOUNG_EAGLES_MAPS_URL}" style="color: ${PURPLE};">Directions on Google Maps</a>
                </p>
              </div>

              <p style="margin: 0; color: #333333; font-size: 17px; line-height: 1.6; text-align: center;">
                We look forward to welcoming ${studentName} to our learning community!
              </p>

              <p style="margin: 20px 0 0; color: #333333; font-size: 17px; line-height: 1.6; text-align: center;">
                Best regards,<br>
                <strong>${schoolName} Admin Team</strong>
              </p>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8f9fa; padding: 22px 20px; text-align: center; border-top: 1px solid #e9ecef;">
              <p style="margin: 0 0 8px; color: #6c757d; font-size: 13px;">
                © ${new Date().getFullYear()} ${schoolName} powered by EduDash Pro
              </p>
              <p style="margin: 0; color: #6c757d; font-size: 12px; line-height: 1.5;">
                You're receiving this because a registration for ${studentName} was submitted on the ${schoolName} website. Registration code: ${referenceHtml}. You can reply to this email to reach the school.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const monthlyFeeLines = YOUNG_EAGLES_MONTHLY_FEES.map(
    (tier) =>
      `${MONTHLY_FEE_AGE_LABELS[tier.id] ?? tier.label}: ${formatYoungEaglesRand(tier.amountRand)}.00 per month`,
  ).join('\n');

  const text = `
REGISTRATION RECEIVED

Dear ${data.parentName},

We've received your registration for ${data.studentName} at ${data.schoolName}. ${
    feeWaived
      ? 'We will review the application and let you know the outcome.'
      : 'Once your payment is confirmed, we review the application and let you know the outcome.'
  }
${proofReceived ? '\nWe already have your proof of payment. Please do not pay again.\n' : ''}
REGISTRATION FEE: ${
    feeWaived
      ? `FEE WAIVED (${rand(0)}). There is nothing to pay.`
      : showDiscount
        ? `${rand(registrationFee)} (discount applied: you pay ${rand(registrationFee)} instead of ${rand(originalFee)}. The early-bird price is for families who register by ${YOUNG_EAGLES_EARLY_BIRD_END}.)`
        : rand(registrationFee)
  }
${
  feeWaived
    ? ''
    : `YOUR PAYMENT REFERENCE: ${bankReference}
Please use your child's name and surname as the reference when you pay.

STEP 1: MAKE YOUR PAYMENT
Transfer ${rand(registrationFee)} to:
Bank: ${YOUNG_EAGLES_BANKING.bank}
Account name: ${YOUNG_EAGLES_BANKING.accountName}
Account number: ${YOUNG_EAGLES_BANKING.accountNumber}
Branch code: ${YOUNG_EAGLES_BANKING.branchCode}
Reference: ${bankReference}

${YOUNG_EAGLES_BANKING.accountName} is the registered name of ${data.schoolName}'s bank account.
Bank transfer (EFT) is free. You can also pay cash at the school office, ${YOUNG_EAGLES_OPERATING_DAYS} ${YOUNG_EAGLES_OFFICE_HOURS}, or with an ATM deposit. Both add a ${formatYoungEaglesRand(REGISTRATION_CASH_FEE_RAND)} fee, so you would pay ${rand(cashTotal)}.
We will never change these banking details by email or WhatsApp. If anyone tells you they have changed, please call us on ${YOUNG_EAGLES_PRIMARY_PHONE.label} before you pay.

STEP 2: SAVE YOUR PROOF OF PAYMENT
After paying, take a screenshot or save the bank's confirmation slip.

STEP 3: UPLOAD YOUR PROOF OF PAYMENT
${uploadUrl}
Your registration code (${reference}) is filled in for you.

`
}${feeWaived ? 'WHAT HAPPENS NEXT' : 'STEP 4: WAIT FOR APPROVAL'}
We ${feeWaived ? 'review' : 'check your payment and review'} the registration within 2 to 3 days. Once the registration is approved, we email you how to sign in to the EduDash Pro parent app, with your child's Young Eagles number.

MONTHLY FEES
${monthlyFeeLines}
${YOUNG_EAGLES_AFTERCARE_FEE.label} (optional extra): ${formatYoungEaglesRandWithCents(YOUNG_EAGLES_AFTERCARE_FEE.amountRand)} per month
Your child's group goes by their age on the first day of the year.
Monthly fees are separate from the once-off registration fee.
When to pay: ${paymentGroupsSentence}. Your last day is the ${monthEndGroup.lastDay} or the ${midMonthGroup.lastDay}, depending on your group, and a ${formatYoungEaglesRand(YOUNG_EAGLES_MONTHLY_LATE_FEE_RAND)} late fee applies after that.
Reference for monthly fees: your child's surname and their Young Eagles number. We send you the number once the registration is approved.

STARTING SCHOOL
The first school day is ${YOUNG_EAGLES_FIRST_DAY_2027}.
Please have these documents ready for the school:
${YOUNG_EAGLES_REQUIRED_DOCUMENTS.map((doc) => `- ${doc.charAt(0).toUpperCase()}${doc.slice(1)}`).join('\n')}
The registration fee is non-refundable. To withdraw your child, please give us 30 days' notice. We can't accept withdrawals in term 4.

NEED HELP? Please give your child's name and surname, or your registration code ${reference}.
Email: ${YOUNG_EAGLES_PRIMARY_EMAIL.label}
Phone: ${YOUNG_EAGLES_PRIMARY_PHONE.label}
WhatsApp: ${whatsappUrl}

SCHOOL HOURS AND LOCATION
${YOUNG_EAGLES_OPERATING_DAYS}
School day ${YOUNG_EAGLES_SCHOOL_HOURS}
Aftercare ${YOUNG_EAGLES_AFTERCARE_HOURS}
Children collected after ${YOUNG_EAGLES_LATEST_PICKUP_BEFORE_AFTERCARE} join aftercare.
${YOUNG_EAGLES_PHYSICAL_ADDRESS}
Directions: ${YOUNG_EAGLES_MAPS_URL}

We look forward to welcoming ${data.studentName}!

Best regards,
${data.schoolName} Admin Team

Registration code: ${reference}
© ${new Date().getFullYear()} ${data.schoolName} powered by EduDash Pro
  `.trim();

  return { subject, html, text };
}
