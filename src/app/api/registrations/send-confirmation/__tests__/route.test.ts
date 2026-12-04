/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { getServiceRoleClient } from '@/lib/supabase';

import { POST } from '../route';

jest.mock('@/lib/supabase', () => ({ getServiceRoleClient: jest.fn() }));

const ID = '11111111-2222-4333-8444-555555555555';
const row = {
  id: ID,
  organization_id: 'school',
  guardian_name: 'Test Parent',
  guardian_email: 'parent@example.test',
  student_first_name: 'Test',
  student_last_name: 'Child',
  registration_fee_amount: 400,
  discount_amount: 0,
  payment_reference: 'REF',
  created_at: new Date().toISOString(),
};

function client() {
  return {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: table === 'preschools' ? { name: 'School' } : row }),
        }),
      }),
    }),
  };
}

const call = (parentEmail: string) =>
  POST(
    new NextRequest('http://localhost/api/registrations/send-confirmation', {
      method: 'POST',
      body: JSON.stringify({ registrationId: ID, parentEmail }),
    }),
  );

describe('send-confirmation', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
    process.env.RESEND_API_KEY = 'test-key';
    (getServiceRoleClient as jest.Mock).mockReturnValue(client());
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('sends the saved parent the email directly through Resend', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: 'm1' }), { status: 200 }));
    expect((await call('parent@example.test')).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.resend.com/emails');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).to).toEqual(['parent@example.test']);
  });

  it('reports a rejected send as a failure', async () => {
    fetchMock.mockResolvedValue(new Response('{"message":"nope"}', { status: 403 }));
    expect((await call('parent@example.test')).status).toBe(500);
  });

  it('fails without a Resend key and sends nothing', async () => {
    delete process.env.RESEND_API_KEY;
    expect((await call('parent@example.test')).status).toBe(500);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a wrong address and sends nothing', async () => {
    expect((await call('someone@example.test')).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
