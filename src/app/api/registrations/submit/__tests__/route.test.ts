/**
 * @jest-environment node
 */
/**
 * Tests for POST /api/registrations/submit - focused on the staff notification: it must be sent
 * with the dedicated functions key (via dispatchStaffNotification) and a failed dispatch must
 * never lose the saved application.
 */
import type { NextRequest } from 'next/server';

import { POST } from '../route';

jest.mock('@/lib/supabase', () => ({ getServiceRoleClient: jest.fn(() => ({ from: jest.fn() })) }));
jest.mock('@/lib/submit-public-registration', () => ({
  ...jest.requireActual('@/lib/submit-public-registration'),
  submitYoungEagles2027Application: jest.fn(),
}));
jest.mock('@/lib/notifications/dispatch', () => ({ dispatchStaffNotification: jest.fn() }));

import { dispatchStaffNotification } from '@/lib/notifications/dispatch';
import { submitYoungEagles2027Application } from '@/lib/submit-public-registration';

const REGISTRATION = {
  id: 'reg-1',
  paymentReference: 'REG-2027-1',
  registrationFeeAmount: 400,
  discountAmount: 0,
  campaignCode: null,
  guardianEmail: 'parent@example.com',
  guardianName: 'Parent Name',
  childName: 'Olivia Martin',
};

function makeRequest(): NextRequest {
  return {
    headers: new Headers({ 'x-forwarded-for': `203.0.113.${Math.floor(Math.random() * 250)}` }),
    json: async () => ({ values: {} }),
  } as unknown as NextRequest;
}

describe('POST /api/registrations/submit staff notification', () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    (submitYoungEagles2027Application as jest.Mock).mockResolvedValue(REGISTRATION);
    (dispatchStaffNotification as jest.Mock).mockResolvedValue({ ok: true, status: 200 });
  });

  afterEach(() => {
    errorSpy.mockRestore();
    jest.clearAllMocks();
  });

  it('notifies staff through the functions-key dispatcher helper with the registration details', async () => {
    const response = await POST(makeRequest());

    expect(response.status).toBe(200);
    expect(dispatchStaffNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: 'child_registration_submitted',
        registration_id: 'reg-1',
        child_name: 'Olivia Martin',
        parent_name: 'Parent Name',
        send_immediately: true,
      }),
    );
  });

  it('still returns the saved registration, and logs the failure, when the dispatch is rejected', async () => {
    (dispatchStaffNotification as jest.Mock).mockResolvedValue({
      ok: false,
      status: 401,
      error: 'notifications-dispatcher returned HTTP 401',
    });

    const response = await POST(makeRequest());

    expect(response.status).toBe(200);
    expect((await response.json()).registration.id).toBe('reg-1');
    expect(errorSpy).toHaveBeenCalledWith(
      '[Registration notification]',
      'notifications-dispatcher returned HTTP 401',
    );
  });
});
