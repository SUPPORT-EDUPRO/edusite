/**
 * @jest-environment node
 */
/**
 * Tests for POST /api/registrations/proof-of-payment - focused on the staff notification: it goes
 * through dispatchStaffNotification (functions key) and a failed dispatch never fails the upload.
 */
import type { NextRequest } from 'next/server';

import { POST } from '../route';

const invoke = jest.fn();
const maybeSingle = jest.fn();

jest.mock('@/lib/supabase', () => ({
  getServiceRoleClient: jest.fn(() => ({
    from: jest.fn(() => {
      const chain: Record<string, unknown> = {};
      chain.select = jest.fn(() => chain);
      chain.eq = jest.fn(() => chain);
      chain.maybeSingle = maybeSingle;
      return chain;
    }),
    functions: { invoke },
  })),
}));
jest.mock('@/lib/notifications/dispatch', () => ({ dispatchStaffNotification: jest.fn() }));

import { dispatchStaffNotification } from '@/lib/notifications/dispatch';

function makeRequest(): NextRequest {
  const form = new FormData();
  form.set('reference', 'REG-2027-1792000000000-ABCDE');
  form.set('email', 'parent@example.com');
  form.set('file', new File(['%PDF-1.4 test'], 'proof.pdf', { type: 'application/pdf' }));
  return {
    headers: new Headers({ 'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 250)}` }),
    formData: async () => form,
  } as unknown as NextRequest;
}

describe('POST /api/registrations/proof-of-payment staff notification', () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    maybeSingle.mockResolvedValue({
      data: {
        id: 'reg-1',
        student_first_name: 'Olivia',
        student_last_name: 'Martin',
        guardian_name: 'Parent Name',
        registration_fee_amount: 400,
        payment_reference: 'REG-2027-1792000000000-ABCDE',
      },
      error: null,
    });
    invoke.mockResolvedValue({ data: { success: true }, error: null });
    (dispatchStaffNotification as jest.Mock).mockResolvedValue({ ok: true, status: 200 });
  });

  afterEach(() => {
    errorSpy.mockRestore();
    jest.clearAllMocks();
  });

  it('notifies staff with the functions-key dispatcher helper after a successful upload', async () => {
    const response = await POST(makeRequest());

    expect(response.status).toBe(200);
    expect(dispatchStaffNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: 'pop_uploaded',
        student_name: 'Olivia Martin',
        parent_name: 'Parent Name',
        send_immediately: true,
      }),
    );
    // Only the upload itself goes through supabase.functions.invoke.
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][0]).toBe('registration-pop-upload');
  });

  it('still reports the upload as successful when the staff notification is rejected', async () => {
    (dispatchStaffNotification as jest.Mock).mockResolvedValue({
      ok: false,
      status: 401,
      error: 'notifications-dispatcher returned HTTP 401',
    });

    const response = await POST(makeRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(errorSpy).toHaveBeenCalledWith(
      '[Proof of payment notification]',
      'notifications-dispatcher returned HTTP 401',
    );
  });
});
