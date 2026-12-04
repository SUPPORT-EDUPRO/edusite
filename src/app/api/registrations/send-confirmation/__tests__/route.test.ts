/**
 * @jest-environment node
 */
/**
 * Tests for POST /api/registrations/send-confirmation
 *
 * Covers: input validation, the "unknown/expired/wrong-email" response, the happy path,
 * and - the behavior this session's logging fix targets - that an email-send failure logs
 * the full Resend/edge-function response body (not just the HTTP status) while still
 * returning the same 500 shape to the caller.
 */
import type { NextRequest } from 'next/server';

import { POST } from '../route';

jest.mock('@/lib/supabase', () => ({
  getServiceRoleClient: jest.fn(),
}));

jest.mock('@/lib/email/transactional', () => ({
  sendTransactionalEmail: jest.fn(),
}));

import { sendTransactionalEmail } from '@/lib/email/transactional';
import { getServiceRoleClient } from '@/lib/supabase';

const VALID_REGISTRATION_ID = '11111111-1111-1111-1111-111111111111';

function makeRequest(body: unknown): NextRequest {
  return { json: async () => body } as unknown as NextRequest;
}

/**
 * A single-table Supabase client stub: `.from(table).select()...` resolves the one queued
 * row, every time. `.update()` on `registration_requests` simulates the claim: it resolves
 * `claimResult` (defaulting to "claim succeeded") and records every update payload applied.
 */
function makeSupabaseStub(
  responses: Record<string, unknown>,
  options: { claimResult?: { data: unknown; error: unknown } } = {},
) {
  const claimResult = options.claimResult ?? { data: { id: 'claimed' }, error: null };
  const updates: unknown[] = [];
  return {
    updates,
    from: jest.fn((table: string) => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          maybeSingle: jest.fn(async () => ({ data: responses[table] ?? null, error: null })),
        })),
      })),
      update: jest.fn((payload: unknown) => {
        updates.push(payload);
        return {
          eq: jest.fn(() => ({
            is: jest.fn(() => ({
              select: jest.fn(() => ({
                maybeSingle: jest.fn(async () => claimResult),
              })),
            })),
            // The rollback-on-failure update ends the chain here (no `.is()`/`.select()`).
            then: (resolve: (value: unknown) => void) => resolve({ data: null, error: null }),
          })),
        };
      }),
    })),
  };
}

describe('POST /api/registrations/send-confirmation', () => {
  const originalEnv = { ...process.env };
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    (global.fetch as unknown) = jest.fn();
    (sendTransactionalEmail as jest.Mock).mockResolvedValue({
      ok: true,
      messageId: 'msg_1',
      status: 200,
    });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    errorSpy.mockRestore();
    jest.clearAllMocks();
  });

  it('rejects a missing or malformed registrationId before touching the database', async () => {
    const response = await POST(
      makeRequest({ registrationId: 'not-a-uuid', parentEmail: 'a@b.com' }),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Missing required fields' });
    expect(getServiceRoleClient).not.toHaveBeenCalled();
  });

  it('returns the same 403 for an unknown registration as for a wrong email (does not reveal which)', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub({ registration_requests: null }),
    );

    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'nobody@example.com' }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'This confirmation can no longer be sent.' });
  });

  it('returns 403 when the supplied email does not match the saved guardian email', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub({
        registration_requests: {
          id: VALID_REGISTRATION_ID,
          organization_id: 'org-1',
          guardian_name: 'Jane Parent',
          guardian_email: 'jane@example.com',
          student_first_name: 'Sam',
          student_last_name: 'Parent',
          registration_fee_amount: 400,
          discount_amount: 0,
          payment_reference: 'REF-1',
          created_at: new Date().toISOString(),
        },
      }),
    );

    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'wrong@example.com' }),
    );

    expect(response.status).toBe(403);
  });

  it('returns 403 once the 30 minute confirmation window has passed, even with the right email', async () => {
    const staleCreatedAt = new Date(Date.now() - 31 * 60 * 1000).toISOString();
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub({
        registration_requests: {
          id: VALID_REGISTRATION_ID,
          organization_id: 'org-1',
          guardian_name: 'Jane Parent',
          guardian_email: 'jane@example.com',
          student_first_name: 'Sam',
          student_last_name: 'Parent',
          registration_fee_amount: 400,
          discount_amount: 0,
          payment_reference: 'REF-1',
          created_at: staleCreatedAt,
        },
      }),
    );

    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }),
    );

    expect(response.status).toBe(403);
  });

  it('sends the confirmation email and returns success on the happy path', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub({
        registration_requests: {
          id: VALID_REGISTRATION_ID,
          organization_id: 'org-1',
          guardian_name: 'Jane Parent',
          guardian_email: 'jane@example.com',
          student_first_name: 'Sam',
          student_last_name: 'Parent',
          registration_fee_amount: 400,
          discount_amount: 0,
          payment_reference: 'REF-1',
          created_at: new Date().toISOString(),
        },
        preschools: { name: 'Young Eagles Preschool' },
      }),
    );
    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      message: 'Confirmation email sent successfully',
    });
    // The route delegates direct Resend handling to the transactional helper.
    expect(sendTransactionalEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'jane@example.com',
        kind: 'registration_confirmation',
        registrationId: VALID_REGISTRATION_ID,
        organizationId: 'org-1',
      }),
      expect.anything(),
    );
    // A public request has no signed-in user: none may be invented or borrowed.
    expect((sendTransactionalEmail as jest.Mock).mock.calls[0][0]).not.toHaveProperty('userId');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('claims the send before emailing, so a repeat call does not resend', async () => {
    const stub = makeSupabaseStub({
      registration_requests: {
        id: VALID_REGISTRATION_ID,
        organization_id: 'org-1',
        guardian_name: 'Jane Parent',
        guardian_email: 'jane@example.com',
        student_first_name: 'Sam',
        student_last_name: 'Parent',
        registration_fee_amount: 400,
        discount_amount: 0,
        payment_reference: 'REF-1',
        created_at: new Date().toISOString(),
      },
      preschools: { name: 'Young Eagles Preschool' },
    });
    (getServiceRoleClient as jest.Mock).mockReturnValue(stub);

    await POST(makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }));

    expect(stub.updates[0]).toEqual({
      confirmation_email_sent_at: expect.any(String),
    });
    expect(sendTransactionalEmail).toHaveBeenCalledTimes(1);
  });

  it('reports success without resending when the claim finds the send already taken', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub(
        {
          registration_requests: {
            id: VALID_REGISTRATION_ID,
            organization_id: 'org-1',
            guardian_name: 'Jane Parent',
            guardian_email: 'jane@example.com',
            student_first_name: 'Sam',
            student_last_name: 'Parent',
            registration_fee_amount: 400,
            discount_amount: 0,
            payment_reference: 'REF-1',
            created_at: new Date().toISOString(),
          },
        },
        { claimResult: { data: null, error: null } },
      ),
    );

    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      message: 'Confirmation email already sent',
    });
    expect(sendTransactionalEmail).not.toHaveBeenCalled();
  });

  it('releases the claim when the send fails, so a later retry is not blocked forever', async () => {
    const stub = makeSupabaseStub({
      registration_requests: {
        id: VALID_REGISTRATION_ID,
        organization_id: 'org-1',
        guardian_name: 'Jane Parent',
        guardian_email: 'jane@example.com',
        student_first_name: 'Sam',
        student_last_name: 'Parent',
        registration_fee_amount: 400,
        discount_amount: 0,
        payment_reference: 'REF-1',
        created_at: new Date().toISOString(),
      },
      preschools: { name: 'Young Eagles Preschool' },
    });
    (getServiceRoleClient as jest.Mock).mockReturnValue(stub);
    (sendTransactionalEmail as jest.Mock).mockResolvedValue({
      ok: false,
      status: 422,
      error: 'Domain not verified',
    });

    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }),
    );

    expect(response.status).toBe(500);
    expect(stub.updates[1]).toEqual({ confirmation_email_sent_at: null });
  });

  it('logs the Resend error (not just the status) when the send fails', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub({
        registration_requests: {
          id: VALID_REGISTRATION_ID,
          organization_id: 'org-1',
          guardian_name: 'Jane Parent',
          guardian_email: 'jane@example.com',
          student_first_name: 'Sam',
          student_last_name: 'Parent',
          registration_fee_amount: 400,
          discount_amount: 0,
          payment_reference: 'REF-1',
          created_at: new Date().toISOString(),
        },
        preschools: { name: 'Young Eagles Preschool' },
      }),
    );
    (sendTransactionalEmail as jest.Mock).mockResolvedValue({
      ok: false,
      status: 422,
      error: 'Domain not verified',
    });

    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Failed to send email' });
    // The regression this test guards: the status-only console.error this session replaced
    // with one that also carries Resend's actual error body, so a failure is diagnosable.
    expect(errorSpy).toHaveBeenCalledWith(
      'Failed to send confirmation email:',
      422,
      'Domain not verified',
    );
  });

  it('returns 500 and logs when an unexpected exception is thrown', async () => {
    (getServiceRoleClient as jest.Mock).mockImplementation(() => {
      throw new Error('database unreachable');
    });

    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Internal server error' });
    expect(errorSpy).toHaveBeenCalledWith('Email sending error:', expect.any(Error));
  });
});
