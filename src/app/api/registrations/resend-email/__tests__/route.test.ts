/**
 * @jest-environment node
 */
/**
 * Tests for POST /api/registrations/resend-email
 *
 * Covers auth/authorization delegation, validation, not-found, the happy path, and
 * privacy-safe propagation of email-send failures from the transactional helper.
 */
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { POST } from '../route';

jest.mock('@/lib/supabase', () => ({
  getServiceRoleClient: jest.fn(),
}));

jest.mock('@/lib/registration-staff-auth', () => ({
  requireRegistrationStaff: jest.fn(),
  assertCanManageSchool: jest.fn(),
  registrationAuthErrorResponse: jest.fn(),
}));

import {
  assertCanManageSchool,
  registrationAuthErrorResponse,
  requireRegistrationStaff,
} from '@/lib/registration-staff-auth';
jest.mock('@/lib/email/transactional', () => ({
  sendTransactionalEmail: jest.fn(),
}));

import { sendTransactionalEmail } from '@/lib/email/transactional';
import { getServiceRoleClient } from '@/lib/supabase';

const REGISTRATION_ID = '22222222-2222-2222-2222-222222222222';

function makeRequest(body: unknown): NextRequest {
  return { json: async () => body } as unknown as NextRequest;
}

const REGISTRATION_ROW = {
  id: REGISTRATION_ID,
  organization_id: 'org-1',
  guardian_name: 'Jane Parent',
  guardian_email: 'jane@example.com',
  student_first_name: 'Sam',
  student_last_name: 'Parent',
  registration_fee_amount: 400,
  discount_amount: 0,
  payment_reference: 'REF-1',
};

function makeSupabaseStub({
  registration = REGISTRATION_ROW,
  regError = null as unknown,
  schoolName = 'Young Eagles Education Centre',
}: {
  registration?: typeof REGISTRATION_ROW | null;
  regError?: unknown;
  schoolName?: string | null;
} = {}) {
  return {
    from: jest.fn((table: string) => {
      if (table === 'registration_requests') {
        return {
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: jest.fn(async () => ({ data: registration, error: regError })),
            })),
          })),
        };
      }
      if (table === 'preschools') {
        return {
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: jest.fn(async () => ({ data: schoolName ? { name: schoolName } : null })),
            })),
          })),
        };
      }
      throw new Error(`Unexpected supabase.from('${table}') call in this test`);
    }),
  };
}

describe('POST /api/registrations/resend-email', () => {
  const originalEnv = { ...process.env };
  let errorSpy: jest.SpyInstance;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    (global.fetch as unknown) = jest.fn();
    (sendTransactionalEmail as jest.Mock).mockResolvedValue({
      ok: true,
      messageId: 'msg_1',
      status: 200,
    });
    (requireRegistrationStaff as jest.Mock).mockResolvedValue({
      userId: 'staff-1',
      role: 'principal',
      isSuperAdmin: false,
      preschoolId: 'org-1',
      organizationId: 'org-1',
    });
    (assertCanManageSchool as jest.Mock).mockImplementation(() => undefined);
    (registrationAuthErrorResponse as jest.Mock).mockReturnValue(null);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    errorSpy.mockRestore();
    logSpy.mockRestore();
    jest.clearAllMocks();
  });

  it('defers to registrationAuthErrorResponse when the caller is not authenticated', async () => {
    const authError = new Error('Unauthorized');
    (requireRegistrationStaff as jest.Mock).mockRejectedValue(authError);
    (registrationAuthErrorResponse as jest.Mock).mockReturnValue(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    );

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(401);
    expect(registrationAuthErrorResponse).toHaveBeenCalledWith(authError);
    expect(getServiceRoleClient).not.toHaveBeenCalled();
  });

  it('returns 400 when registrationId is missing', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(makeSupabaseStub());

    const response = await POST(makeRequest({}));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Registration ID is required' });
  });

  it('returns 404 when the registration does not exist', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub({ registration: null, regError: { message: 'not found' } }),
    );

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Registration not found' });
  });

  it('defers to registrationAuthErrorResponse when the staff member may not manage this school', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(makeSupabaseStub());
    const forbidden = new Error('Forbidden');
    (assertCanManageSchool as jest.Mock).mockImplementation(() => {
      throw forbidden;
    });
    (registrationAuthErrorResponse as jest.Mock).mockReturnValue(
      NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    );

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(403);
    expect(registrationAuthErrorResponse).toHaveBeenCalledWith(forbidden);
  });

  it('resends the email and returns the guardian email and registration id on success', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(makeSupabaseStub());

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(200);
    expect(sendTransactionalEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'jane@example.com',
        kind: 'registration_confirmation_resend',
        registrationId: REGISTRATION_ID,
        organizationId: 'org-1',
        userId: 'staff-1',
      }),
      expect.anything(),
    );
    expect(global.fetch).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({
      success: true,
      message: 'Email resent successfully',
      data: { email: 'jane@example.com', registrationId: REGISTRATION_ID },
    });
  });

  it('preserves a waived fee and the saved original amount in a resend', async () => {
    const registration = { ...REGISTRATION_ROW, registration_fee_amount: 0, discount_amount: 400 };
    (getServiceRoleClient as jest.Mock).mockReturnValue(makeSupabaseStub({ registration }));

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));
    expect(response.status).toBe(200);
    const email = (sendTransactionalEmail as jest.Mock).mock.calls[0][0];
    expect(email.html).toContain('R0.00');
    expect(email.html).toContain('R400.00');
    expect(email.html).toContain('FEE WAIVED');
  });

  it('surfaces the Resend error to staff and logs the status when the send fails', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(makeSupabaseStub());
    (sendTransactionalEmail as jest.Mock).mockResolvedValue({
      ok: false,
      status: 429,
      error: 'Rate limit exceeded',
    });

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Failed to send email: Rate limit exceeded' });
    expect(errorSpy).toHaveBeenCalledWith('Failed to send email:', 429, 'Rate limit exceeded');
  });

  it('shows "Unknown error" when the failure carries no message', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(makeSupabaseStub());
    (sendTransactionalEmail as jest.Mock).mockResolvedValue({ ok: false, status: 502 });

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Failed to send email: Unknown error' });
  });

  it('returns Internal server error when an unexpected exception is thrown', async () => {
    (getServiceRoleClient as jest.Mock).mockImplementation(() => {
      throw new Error('boom');
    });
    (registrationAuthErrorResponse as jest.Mock).mockReturnValue(null);

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Internal server error' });
  });
});
