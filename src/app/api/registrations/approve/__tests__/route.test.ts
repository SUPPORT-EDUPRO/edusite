/**
 * @jest-environment node
 */
/**
 * Tests for POST /api/registrations/approve
 *
 * Covers: auth/authorization delegation, the business-rule guards (already approved, not
 * pending, unverified payment, missing email), the happy path for an already-linked
 * parent/learner, and the full new-parent-and-new-learner path through to the welcome
 * email - including, per this session's logging fix, that a failed welcome-email send logs
 * the sanitized error alongside the status and still returns a 200 success response
 * (the approval itself must not be undone by an email failure).
 *
 * Supabase is stubbed with a small fluent/thenable chain so the route's mix of
 * `await supabase.from(...).select(...).maybeSingle()` and bare
 * `await supabase.from(...).update(...).eq(...)` calls both resolve to the queued result,
 * in the exact order the route issues them.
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

// Not exercised by any scenario below (needsLink is always false), but imported by the
// route, so it must resolve to something that does not throw at import/call time.
jest.mock('@/lib/auth', () => ({
  createClient: jest.fn(() => ({ rpc: jest.fn().mockResolvedValue({ error: null }) })),
}));

jest.mock('@/lib/email/transactional', () => ({
  schoolSender: jest.fn((schoolName: string) => `${schoolName} <noreply@example.com>`),
  sendTransactionalEmail: jest.fn(),
}));

import { sendTransactionalEmail } from '@/lib/email/transactional';
import {
  assertCanManageSchool,
  registrationAuthErrorResponse,
  requireRegistrationStaff,
} from '@/lib/registration-staff-auth';
import { getServiceRoleClient } from '@/lib/supabase';

const REGISTRATION_ID = '33333333-3333-3333-3333-333333333333';

function makeRequest(body: unknown): NextRequest {
  return { json: async () => body } as unknown as NextRequest;
}

/** A fluent builder that is also thenable, so both `.maybeSingle()`/`.single()` and a bare
 *  `await supabase.from(...).update(...).eq(...)` resolve to the same queued result. */
function chain(result: unknown) {
  const handler: Record<string, unknown> = {};
  for (const method of [
    'select',
    'eq',
    'ilike',
    'is',
    'like',
    'order',
    'limit',
    'insert',
    'update',
    'upsert',
  ]) {
    handler[method] = jest.fn(() => handler);
  }
  handler.maybeSingle = jest.fn(async () => result);
  handler.single = jest.fn(async () => result);
  handler.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return handler;
}

interface QueuedCall {
  table: string;
  result: unknown;
}

function makeSupabaseStub(queue: QueuedCall[], authAdminCreateUser?: unknown) {
  const remaining = [...queue];
  const fromMock = jest.fn((table: string) => {
    const next = remaining.shift();
    if (!next) throw new Error(`Unexpected extra supabase.from('${table}') call - queue was empty`);
    if (next.table !== table) {
      throw new Error(
        `Expected supabase.from('${next.table}') next but the route called '${table}'`,
      );
    }
    return chain(next.result);
  });
  return {
    from: fromMock,
    rpc: jest.fn().mockResolvedValue({ error: null }),
    auth: { admin: { createUser: jest.fn(async () => authAdminCreateUser) } },
    assertQueueDrained: () => remaining.length === 0,
  };
}

const BASE_REGISTRATION = {
  id: REGISTRATION_ID,
  organization_id: 'org-1',
  status: 'pending',
  registration_fee_amount: 0,
  registration_fee_waived: false,
  payment_verified: false,
  guardian_phone: '0821234567',
  student_first_name: 'Sam',
  student_last_name: 'Parent',
  student_dob: '2020-01-01',
  student_gender: 'male',
  preferred_start_date: null,
  academic_year: null,
  guardian_address: null,
  campaign_applied: null,
  synced_from_edusite: false,
};

describe('POST /api/registrations/approve', () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    (global.fetch as unknown) = jest.fn();
    (sendTransactionalEmail as jest.Mock).mockResolvedValue({
      ok: true,
      messageId: 'msg_1',
      status: 200,
    });
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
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
    errorSpy.mockRestore();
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
    expect(getServiceRoleClient).not.toHaveBeenCalled();
  });

  it('returns 400 when registrationId is missing', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(makeSupabaseStub([]));

    const response = await POST(makeRequest({}));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Registration ID is required' });
  });

  it('returns 404 when the registration does not exist', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub([
        { table: 'registration_requests', result: { data: null, error: { message: 'none' } } },
      ]),
    );

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Registration not found' });
  });

  it('defers to registrationAuthErrorResponse when the staff member may not manage this school', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub([
        { table: 'registration_requests', result: { data: BASE_REGISTRATION, error: null } },
      ]),
    );
    const forbidden = new Error('Forbidden');
    (assertCanManageSchool as jest.Mock).mockImplementation(() => {
      throw forbidden;
    });
    (registrationAuthErrorResponse as jest.Mock).mockReturnValue(
      NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    );

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(403);
  });

  it('rejects approving a registration that is already approved', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub([
        {
          table: 'registration_requests',
          result: { data: { ...BASE_REGISTRATION, status: 'approved' }, error: null },
        },
      ]),
    );

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Registration already approved' });
  });

  it('rejects a registration that is not pending (e.g. rejected)', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub([
        {
          table: 'registration_requests',
          result: { data: { ...BASE_REGISTRATION, status: 'rejected' }, error: null },
        },
      ]),
    );

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Only pending registrations can be approved' });
  });

  it('blocks approval when a registration fee is owed but has not been verified', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub([
        {
          table: 'registration_requests',
          result: {
            data: { ...BASE_REGISTRATION, registration_fee_amount: 400, payment_verified: false },
            error: null,
          },
        },
      ]),
    );

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'Payment must be verified before approval. Please verify the proof of payment first.',
    });
  });

  it('rejects a registration with no guardian email', async () => {
    (getServiceRoleClient as jest.Mock).mockReturnValue(
      makeSupabaseStub([
        {
          table: 'registration_requests',
          result: { data: { ...BASE_REGISTRATION, guardian_email: '' }, error: null },
        },
      ]),
    );

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Registration has no guardian email' });
  });

  it('approves an already-linked parent and learner without sending any email', async () => {
    const registration = {
      ...BASE_REGISTRATION,
      guardian_name: 'Jane Parent',
      guardian_email: 'JANE@EXAMPLE.COM',
      edudash_student_id: 'student-1',
    };
    const existingProfile = {
      id: 'parent-1',
      role: 'parent',
      preschool_id: 'org-1',
      organization_id: 'org-1',
    };
    const studentRow = {
      id: 'student-1',
      student_id: 'YOU-26-0001',
      first_name: 'Sam',
      last_name: 'Parent',
    };

    const supabase = makeSupabaseStub([
      { table: 'registration_requests', result: { data: registration, error: null } },
      { table: 'profiles', result: { data: existingProfile, error: null } },
      { table: 'students', result: { data: studentRow, error: null } },
      { table: 'students', result: { error: null } }, // the else-branch parent/guardian re-link update
      { table: 'student_fees', result: { count: 1 } }, // fees already exist: skip fee creation entirely
      { table: 'registration_requests', result: { data: [{ id: REGISTRATION_ID }], error: null } },
    ]);
    (getServiceRoleClient as jest.Mock).mockReturnValue(supabase);

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      message: 'Registration approved successfully',
      data: {
        parent: {
          email: 'jane@example.com',
          appDownloadLinks: {
            android: 'https://edudashpro.org.za',
            ios: 'https://edudashpro.org.za',
          },
        },
        student: { id: 'student-1', studentId: 'YOU-26-0001', name: 'Sam Parent', created: false },
      },
    });
    expect(sendTransactionalEmail).not.toHaveBeenCalled();
    expect(supabase.assertQueueDrained()).toBe(true);
  });

  it(
    'creates a new parent and learner, and - when the welcome email send fails - logs the ' +
      'sanitized error with the status while still returning the approval as a success',
    async () => {
      const registration = {
        ...BASE_REGISTRATION,
        guardian_name: 'New Parent',
        guardian_email: 'new.parent@example.com',
        edudash_student_id: null,
      };
      const newStudentRow = {
        id: 'student-new-1',
        student_id: 'TES-26-0001',
        first_name: 'Sam',
        last_name: 'Parent',
      };

      const supabase = makeSupabaseStub(
        [
          { table: 'registration_requests', result: { data: registration, error: null } },
          { table: 'profiles', result: { data: null, error: null } }, // no existing profile -> create one
          { table: 'profiles', result: { error: null } }, // profile upsert for the new account
          { table: 'students', result: { data: null } }, // name/DOB lookup: no existing learner
          { table: 'preschools', result: { data: { name: 'Test School' } } }, // student-id prefix lookup
          { table: 'students', result: { data: [] } }, // existing student_id sequence scan
          { table: 'students', result: { data: newStudentRow, error: null } }, // insert the new learner
          { table: 'student_fees', result: { count: 0 } }, // no fees yet
          { table: 'fee_structures', result: { data: [] } }, // none configured: nothing to bill yet
          {
            table: 'registration_requests',
            result: { data: [{ id: REGISTRATION_ID }], error: null },
          },
          { table: 'preschools', result: { data: { name: 'Test School' } } }, // school name for the welcome email
        ],
        { data: { user: { id: 'new-parent-id' } }, error: null },
      );
      (getServiceRoleClient as jest.Mock).mockReturnValue(supabase);
      (sendTransactionalEmail as jest.Mock).mockResolvedValue({
        ok: false,
        status: 502,
        error: 'Resend returned HTTP 502',
      });

      const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

      expect(response.status).toBe(200);
      const payload = await response.json();
      expect(payload.success).toBe(true);
      expect(payload.data.student).toEqual({
        id: 'student-new-1',
        studentId: 'TES-26-0001',
        name: 'Sam Parent',
        created: true,
      });
      expect(sendTransactionalEmail).toHaveBeenCalledTimes(1);
      expect(sendTransactionalEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'new.parent@example.com',
          kind: 'parent_welcome',
          registrationId: REGISTRATION_ID,
          organizationId: 'org-1',
          userId: 'staff-1',
        }),
        expect.anything(),
      );
      // Keep staff diagnostics without passing an unsanitized provider body through the route.
      expect(errorSpy).toHaveBeenCalledWith(
        '[approve] Welcome email failed:',
        502,
        'Resend returned HTTP 502',
      );
      expect(supabase.assertQueueDrained()).toBe(true);
    },
  );

  it.each([
    ['parent account', 'Failed to create the parent account'],
    ['learner', 'Failed to create the learner'],
  ])('leaves the status unchanged when the %s sync fails', async (step, message) => {
    const registration = {
      ...BASE_REGISTRATION,
      guardian_name: 'New Parent',
      guardian_email: 'new.parent@example.com',
      edudash_student_id: null,
    };
    const upToParent: QueuedCall[] = [
      { table: 'registration_requests', result: { data: registration, error: null } },
      { table: 'profiles', result: { data: null, error: null } },
    ];
    const upToLearner: QueuedCall[] = [
      ...upToParent,
      { table: 'profiles', result: { error: null } },
      { table: 'students', result: { data: null } },
      { table: 'preschools', result: { data: { name: 'Test School' } } },
      { table: 'students', result: { data: [] } },
      { table: 'students', result: { data: null, error: { code: 'XX000', message: 'down' } } },
    ];
    const supabase =
      step === 'learner'
        ? makeSupabaseStub(upToLearner, { data: { user: { id: 'new-id' } }, error: null })
        : makeSupabaseStub(upToParent, { data: { user: null }, error: { message: 'auth down' } });
    (getServiceRoleClient as jest.Mock).mockReturnValue(supabase);

    const response = await POST(makeRequest({ registrationId: REGISTRATION_ID }));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: message });
    // The only registration_requests call is the initial read, so no status write happened.
    expect(supabase.from.mock.calls.filter(([t]) => t === 'registration_requests')).toHaveLength(1);
    expect(supabase.assertQueueDrained()).toBe(true);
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
