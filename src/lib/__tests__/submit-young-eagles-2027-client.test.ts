import { submitYoungEagles2027ToServer } from '../submit-young-eagles-2027-client';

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

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

describe('submitYoungEagles2027ToServer confirmation email', () => {
  const values = {} as never;

  it('uses the server send result without a second request', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ registration: REGISTRATION, confirmationEmailSent: true }),
      );
    const result = await submitYoungEagles2027ToServer(values, fetchImpl);
    expect(result.confirmationEmailSent).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({
      values,
      sendConfirmation: true,
    });
  });

  it('keeps a saved application when the server reports an email failure', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ registration: REGISTRATION, confirmationEmailSent: false }),
      );
    const result = await submitYoungEagles2027ToServer(values, fetchImpl);
    expect(result).toEqual({ ...REGISTRATION, confirmationEmailSent: false });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('falls back to the second endpoint with an older server', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ registration: REGISTRATION }))
      .mockResolvedValueOnce(jsonResponse({ success: true }));

    const result = await submitYoungEagles2027ToServer(values, fetchImpl);

    expect(result).toEqual({ ...REGISTRATION, confirmationEmailSent: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1][0]).toBe('/api/registrations/send-confirmation');
  });

  it('keeps the saved registration but reports the email as not sent when the server refuses it', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ registration: REGISTRATION }))
      .mockResolvedValueOnce(jsonResponse({ error: 'Failed to send email' }, 500));

    const result = await submitYoungEagles2027ToServer(values, fetchImpl);

    expect(result).toEqual({ ...REGISTRATION, confirmationEmailSent: false });
  });

  it('reports the email as not sent when the confirmation request itself fails', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ registration: REGISTRATION }))
      .mockRejectedValueOnce(new Error('network down'));

    const result = await submitYoungEagles2027ToServer(values, fetchImpl);

    expect(result.confirmationEmailSent).toBe(false);
    expect(result.id).toBe('reg-1');
  });

  it('still throws when the application itself could not be saved', async () => {
    const fetchImpl = jest.fn().mockResolvedValueOnce(jsonResponse({ error: 'Nope' }, 400));

    await expect(submitYoungEagles2027ToServer(values, fetchImpl)).rejects.toThrow('Nope');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
