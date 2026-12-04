/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { requireRegistrationStaff } from '@/lib/registration-staff-auth';
import { getServiceRoleClient } from '@/lib/supabase';

import { POST } from '../route';

jest.mock('@/lib/supabase', () => ({ getServiceRoleClient: jest.fn() }));
jest.mock('@/lib/registration-staff-auth', () => ({
  requireRegistrationStaff: jest.fn(),
  assertCanManageSchool: jest.fn(),
  registrationAuthErrorResponse: jest.fn((error: Error) =>
    error.message === 'signed out' ? new Response(null, { status: 401 }) : null,
  ),
}));

const base = {
  id: '11111111-2222-4333-8444-555555555555',
  organization_id: 'school',
  guardian_name: 'Test Parent',
  guardian_email: 'parent@example.test',
  student_first_name: 'Test',
  student_last_name: 'Child',
  registration_fee_amount: 200,
  discount_amount: 200,
  payment_reference: 'REF',
  proof_of_payment_url: null as string | null,
  payment_verified: false,
};

const insert = jest.fn(async () => ({ error: null }));

function use(row: typeof base) {
  (getServiceRoleClient as jest.Mock).mockReturnValue({
    from: (table: string) => ({
      insert,
      select: () => ({
        eq: () => ({
          single: async () => ({ data: table === 'preschools' ? { name: 'Young Eagles' } : row }),
        }),
      }),
    }),
  });
}

const call = () =>
  POST(
    new NextRequest('http://localhost/api/registrations/resend-email', {
      method: 'POST',
      body: JSON.stringify({ registrationId: base.id }),
    }),
  );

describe('resend-email', () => {
  const fetchMock = jest.fn();
  const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body);

  beforeEach(() => {
    fetchMock.mockReset();
    insert.mockClear();
    global.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockResolvedValue(new Response('{"id":"m1"}', { status: 200 }));
    process.env.RESEND_API_KEY = 'test-key';
    (requireRegistrationStaff as jest.Mock).mockResolvedValue({ userId: 'staff' });
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('sends through Resend with the discounted fee and records the send', async () => {
    use(base);
    expect((await call()).status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.resend.com/emails');
    expect(sentBody().from).toBe('Young Eagles <noreply@edudashpro.org.za>');
    expect(sentBody().html).toContain('R400.00');
    expect(sentBody().html).toContain('R200.00');
    expect(sentBody().html).not.toContain('do not pay again');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'staff', organization_id: 'school', status: 'sent' }),
    );
  });

  it('tells a family with proof of payment not to pay again', async () => {
    use({ ...base, proof_of_payment_url: 'proof.pdf' });
    await call();
    expect(sentBody().html).toContain('Please do not pay again');
  });

  it('does not charge a waived fee', async () => {
    use({ ...base, registration_fee_amount: 0, discount_amount: 400 });
    await call();
    expect(sentBody().html).toContain('R0.00');
    expect(sentBody().html).toContain('FEE WAIVED');
  });

  it('reports a rejected send as a failure', async () => {
    use(base);
    fetchMock.mockResolvedValue(new Response('{"message":"API key is invalid"}', { status: 401 }));
    expect((await call()).status).toBe(500);
  });

  it('sends nothing when staff are signed out', async () => {
    use(base);
    (requireRegistrationStaff as jest.Mock).mockRejectedValue(new Error('signed out'));
    expect((await call()).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
