import type { NextRequest } from 'next/server';

if (typeof Response.json !== 'function') {
  Response.json = ((body: unknown, init?: ResponseInit) =>
    new Response(JSON.stringify(body), {
      ...init,
      headers: { 'content-type': 'application/json', ...init?.headers },
    })) as typeof Response.json;
}

jest.mock('@/lib/registration-staff-auth', () => ({
  assertCanManageSchool: jest.fn(),
  registrationAuthErrorResponse: jest.fn(() => null),
  requireRegistrationStaff: jest.fn(),
}));
jest.mock('@/lib/supabase', () => ({ getServiceRoleClient: jest.fn() }));

import { POST } from '@/app/api/registrations/verify-payment/route';
import {
  assertCanManageSchool,
  registrationAuthErrorResponse,
  requireRegistrationStaff,
} from '@/lib/registration-staff-auth';
import { getServiceRoleClient } from '@/lib/supabase';

function request(body: unknown) {
  return { json: async () => body } as unknown as NextRequest;
}

function query(result: { data: unknown; error: unknown }) {
  const builder: Record<string, jest.Mock> = {};
  for (const method of ['select', 'eq', 'update']) {
    builder[method] = jest.fn(() => builder);
  }
  builder.maybeSingle = jest.fn(async () => result);
  builder.single = jest.fn(async () => result);
  return builder;
}

describe('POST /api/registrations/verify-payment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (requireRegistrationStaff as jest.Mock).mockResolvedValue({
      userId: 'staff-1',
      role: 'principal',
      preschoolId: 'school-1',
      organizationId: 'org-1',
    });
  });

  it('rejects malformed input before creating an admin client', async () => {
    const response = await POST(request({ registrationId: 7, verified: 'yes' }));

    expect(response.status).toBe(400);
    expect(requireRegistrationStaff).not.toHaveBeenCalled();
    expect(getServiceRoleClient).not.toHaveBeenCalled();
  });

  it('checks the staff tenant before changing payment state', async () => {
    const lookup = query({ data: { id: 'registration-1', organization_id: 'school-1' }, error: null });
    const update = query({ data: { id: 'registration-1', payment_verified: true }, error: null });
    const from = jest.fn().mockReturnValueOnce(lookup).mockReturnValueOnce(update);
    (getServiceRoleClient as jest.Mock).mockReturnValue({ from });

    const response = await POST(request({ registrationId: 'registration-1', verified: true }));

    expect(response.status).toBe(200);
    expect(assertCanManageSchool).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'staff-1' }),
      'school-1',
    );
    expect(update.update).toHaveBeenCalledWith(
      expect.objectContaining({ payment_verified: true, payment_date: expect.any(String) }),
    );
    expect(update.eq).toHaveBeenCalledWith('organization_id', 'school-1');
  });

  it('does not update when the tenant guard rejects the caller', async () => {
    const lookup = query({ data: { id: 'registration-1', organization_id: 'school-2' }, error: null });
    const from = jest.fn().mockReturnValue(lookup);
    (getServiceRoleClient as jest.Mock).mockReturnValue({ from });
    (assertCanManageSchool as jest.Mock).mockImplementation(() => {
      throw new Error('Forbidden');
    });
    const authResponse = new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 });
    (registrationAuthErrorResponse as jest.Mock).mockReturnValue(authResponse);

    const response = await POST(request({ registrationId: 'registration-1', verified: true }));

    expect(response.status).toBe(403);
    expect(from).toHaveBeenCalledTimes(1);
    expect(lookup.update).not.toHaveBeenCalled();
  });
});
