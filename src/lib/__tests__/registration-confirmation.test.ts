import {
  generateRegistrationConfirmation,
  YOUNG_EAGLES_EMAIL_LOGO_URL,
} from '@/lib/email-templates/registration-confirmation';
import { YOUNG_EAGLES_BANKING } from '@/lib/young-eagles-contact';

const base = {
  parentName: 'Sample Parent',
  parentEmail: 'parent@example.com',
  studentName: 'Sample Child',
  schoolName: 'Young Eagles Preschool',
  registrationId: '00000000-0000-4000-8000-000000000001',
  registrationFee: 200,
  discountApplied: true,
  originalFee: 400,
  paymentReference: 'REG-2027-1700000000000-ABCDE',
};

describe('generateRegistrationConfirmation', () => {
  it('uses the payment reference everywhere and never the record id', () => {
    const { html, text } = generateRegistrationConfirmation(base);
    expect(html).toContain(base.paymentReference);
    expect(text).toContain(base.paymentReference);
    expect(html).not.toContain(base.registrationId);
    expect(text).not.toContain(base.registrationId);
  });

  it('puts the banking details before step 2', () => {
    const { html } = generateRegistrationConfirmation(base);
    const bank = html.indexOf(YOUNG_EAGLES_BANKING.accountNumber);
    const step2 = html.indexOf('Save Your Proof of Payment');
    expect(bank).toBeGreaterThan(-1);
    expect(bank).toBeLessThan(step2);
    expect(html).toContain(YOUNG_EAGLES_BANKING.branchCode);
  });

  it('explains the discount and the cash total without a percentage badge', () => {
    const { html } = generateRegistrationConfirmation(base);
    expect(html).toContain('you pay R200.00 instead of R400.00');
    expect(html).toContain('R220.00');
    expect(html).not.toContain('% OFF');
  });

  it('gives every gradient a solid colour for mail apps that ignore gradients', () => {
    const { html } = generateRegistrationConfirmation(base);
    const gradients = html.match(/linear-gradient/g) ?? [];
    const solids =
      html.match(/background-color: #667eea; background-image: linear-gradient/g) ?? [];
    expect(gradients.length).toBeGreaterThan(0);
    expect(solids.length).toBe(gradients.length);
  });

  it('escapes names typed into the public form', () => {
    const { html } = generateRegistrationConfirmation({
      ...base,
      parentName: '<b>Parent</b>',
      studentName: 'Child & "Co"',
    });
    expect(html).not.toContain('<b>Parent</b>');
    expect(html).toContain('&lt;b&gt;Parent&lt;/b&gt;');
    expect(html).toContain('Child &amp; &quot;Co&quot;');
  });

  it('does not promise a password by email', () => {
    const { html, text } = generateRegistrationConfirmation(base);
    expect(html).not.toMatch(/login credentials/i);
    expect(text).not.toMatch(/login credentials/i);
  });

  it('tells the family not to pay again when proof is already in', () => {
    const { html } = generateRegistrationConfirmation({ ...base, proofReceived: true });
    expect(html).toContain('Please do not pay again');
  });

  it("uses the child's name and surname as the bank reference", () => {
    const { html, text } = generateRegistrationConfirmation(base);
    expect(html).toContain(`>${base.studentName}</td>`);
    expect(text).toContain(`Reference: ${base.studentName}`);
    expect(text).toContain(`YOUR PAYMENT REFERENCE: ${base.studentName}`);
  });

  it('explains the two payment groups, the R100 late fee and the monthly reference', () => {
    const { html, text } = generateRegistrationConfirmation(base);
    for (const out of [html, text]) {
      expect(out).toContain('between the 25th and the 7th');
      expect(out).toContain('between the 15th and the 20th');
      expect(out).toContain('the 8th or the 21st');
      expect(out).toContain('R100 late fee');
      expect(out).toContain("your child's surname and their Young Eagles number");
      expect(out).not.toContain('5%');
    }
  });

  it('gives the start date, review time and early-bird end date', () => {
    const { html, text } = generateRegistrationConfirmation(base);
    for (const out of [html, text]) {
      expect(out).toContain('Monday 11 January 2027');
      expect(out).toContain('2 to 3 days');
      expect(out).toContain('register by 7 January 2027');
    }
  });

  it('shows the Young Eagles logo from a hosted https address with alt text', () => {
    const { html } = generateRegistrationConfirmation(base);
    expect(html).toContain(`src="${YOUNG_EAGLES_EMAIL_LOGO_URL}"`);
    expect(YOUNG_EAGLES_EMAIL_LOGO_URL.startsWith('https://')).toBe(true);
    expect(html).toContain('alt="Young Eagles Home Care Centre logo"');
  });

  it('shows a waived fee as R0.00 with no payment steps or cash handling fee', () => {
    const { html, text } = generateRegistrationConfirmation({
      ...base,
      registrationFee: 0,
      discountApplied: true,
      originalFee: 400,
    });
    for (const out of [html, text]) {
      expect(out).toContain('FEE WAIVED');
      expect(out).toContain('R0.00');
      expect(out).not.toMatch(/make your payment/i);
      expect(out).not.toContain('R20.00');
      expect(out).not.toContain(YOUNG_EAGLES_BANKING.accountNumber);
      expect(out).toContain('2 to 3 days');
    }
  });

  it('still shows the cash and ATM handling fee when there is a fee to pay', () => {
    const { html, text } = generateRegistrationConfirmation({
      ...base,
      discountApplied: false,
      registrationFee: 400,
      originalFee: 400,
    });
    for (const out of [html, text]) {
      expect(out).toMatch(/make your payment/i);
      expect(out).toContain('so you would pay R420.00');
    }
  });
});
