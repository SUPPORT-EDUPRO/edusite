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

import { getServiceRoleClient } from '@/lib/supabase';

const VALID_REGISTRATION_ID = '11111111-1111-1111-1111-111111111111';

function makeRequest(body: unknown): NextRequest {
  return { json: async () => body } as unknown as NextRequest;
}

/** A single-table Supabase client stub: `.from(table)` resolves the one queued row, every time. */
function makeSupabaseStub(responses: Record<string, unknown>) {
  return {
    from: jest.fn((table: string) => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          maybeSingle: jest.fn(async () => ({ data: responses[table] ?? null, error: null })),
        })),
      })),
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
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    errorSpy.mockRestore();
    jest.clearAllMocks();
  });

  it('rejects a missing or malformed registrationId before touching the database', async () => {
    const response = await POST(makeRequest({ registrationId: 'not-a-uuid', parentEmail: 'a@b.com' }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Missing required fields' });
    expect(getServiceRoleClient).not.toHaveBeenCalled();
  });

  it('returns the same 403 for an unknown registration as for a wrong email (does not reveal which)', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(makeSupabaseStub({ registration_requests: null }));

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
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, text: async () => '{}' });

    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      message: 'Confirmation email sent successfully',
    });
    expect(global.fetch).toHaveBeenCalledWith(
      'https://example.supabase.co/functions/v1/send-email',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer service-role-key' }),
      }),
    );
  });

  it('logs the full Resend/edge-function error body (not just the status) when the send fails', async () => {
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
    const resendErrorBody = JSON.stringify({ message: 'Domain not verified', name: 'validation_error' });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 422,
      text: async () => resendErrorBody,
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
      resendErrorBody,
    );
  });

  it('does not throw and still returns 500 when the failing response has no readable body', async () => {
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
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 502,
      text: async () => {
        throw new Error('stream already consumed');
      },
    });

    const response = await POST(
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }),
    );

    expect(response.status).toBe(500);
    expect(errorSpy).toHaveBeenCalledWith('Failed to send confirmation email:', 502, '');
  });

  it('returns 500 without crashing when NEXT_PUBLIC_SUPABASE_URL is not configured', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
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
      makeRequest({ registrationId: VALID_REGISTRATION_ID, parentEmail: 'jane@example.com' }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Supabase URL is not configured' });
    expect(global.fetch).not.toHaveBeenCalled();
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
