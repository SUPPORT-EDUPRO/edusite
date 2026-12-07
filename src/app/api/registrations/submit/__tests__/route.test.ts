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
jest.mock('@/lib/email/transactional', () => ({ sendTransactionalEmail: jest.fn() }));
jest.mock('@/lib/email-templates/registration-confirmation', () => ({
  generateRegistrationConfirmation: jest.fn(() => ({
    subject: 'Received',
    html: '<p>Received</p>',
  })),
}));

import { sendTransactionalEmail } from '@/lib/email/transactional';
import { generateRegistrationConfirmation } from '@/lib/email-templates/registration-confirmation';
import { dispatchStaffNotification } from '@/lib/notifications/dispatch';
import { submitYoungEagles2027Application } from '@/lib/submit-public-registration';

const REGISTRATION = {
  id: 'reg-1',
  organizationId: 'ba79097c-1b93-4b48-bcbe-df73878ab4d1',
  campaignId: null,
  academicYear: '2027',
  paymentReference: 'REG-2027-1',
  registrationFeeAmount: 400,
  discountAmount: 0,
  campaignCode: null,
  guardianEmail: 'parent@example.com',
  guardianName: 'Parent Name',
  childName: 'Olivia Martin',
};

function makeRequest(sendConfirmation = false): NextRequest {
  return {
    headers: new Headers({ 'x-forwarded-for': `203.0.113.${Math.floor(Math.random() * 250)}` }),
    json: async () => ({ values: {}, sendConfirmation }),
  } as unknown as NextRequest;
}

describe('POST /api/registrations/submit staff notification', () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    (submitYoungEagles2027Application as jest.Mock).mockResolvedValue(REGISTRATION);
    (dispatchStaffNotification as jest.Mock).mockResolvedValue({ ok: true, status: 200 });
    (sendTransactionalEmail as jest.Mock).mockResolvedValue({ ok: true, status: 200 });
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

  it('sends the parent confirmation before responding when requested by the new client', async () => {
    const response = await POST(makeRequest(true));

    expect(response.status).toBe(200);
    expect((await response.json()).confirmationEmailSent).toBe(true);
    expect(sendTransactionalEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'parent@example.com',
        registrationId: 'reg-1',
        kind: 'registration_confirmation',
      }),
      expect.anything(),
    );
  });

  it('reports a failed send without losing the saved registration', async () => {
    (sendTransactionalEmail as jest.Mock).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'unavailable',
    });

    const response = await POST(makeRequest(true));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.registration.id).toBe('reg-1');
    expect(body.confirmationEmailSent).toBe(false);
  });

  it('keeps the saved registration if the mail helper throws unexpectedly', async () => {
    (sendTransactionalEmail as jest.Mock).mockRejectedValue(new Error('provider unavailable'));
    const response = await POST(makeRequest(true));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.registration.id).toBe('reg-1');
    expect(body.confirmationEmailSent).toBe(false);
  });

  it('keeps the saved registration if email content cannot be generated', async () => {
    (generateRegistrationConfirmation as jest.Mock).mockImplementationOnce(() => {
      throw new Error('invalid old fee');
    });
    const response = await POST(makeRequest(true));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.registration.id).toBe('reg-1');
    expect(body.confirmationEmailSent).toBe(false);
    expect(sendTransactionalEmail).not.toHaveBeenCalled();
  });

  it('keeps the saved registration if staff dispatch throws unexpectedly', async () => {
    (dispatchStaffNotification as jest.Mock).mockRejectedValue(new Error('network unavailable'));
    const response = await POST(makeRequest(true));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.registration.id).toBe('reg-1');
    expect(body.confirmationEmailSent).toBe(true);
  });

  it('does not send from submit for an older client that uses the second endpoint', async () => {
    const response = await POST(makeRequest());
    expect(response.status).toBe(200);
    expect(sendTransactionalEmail).not.toHaveBeenCalled();
  });
});
