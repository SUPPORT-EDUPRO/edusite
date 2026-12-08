import { approveRegistration } from '@/lib/admin-api-client';

const respond = (ok: boolean, body: unknown) => ({
  ok,
  status: ok ? 200 : 500,
  json: async () => body,
});

describe('approveRegistration', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('calls only the approve route, and surfaces its failure without any other write', async () => {
    fetchMock.mockResolvedValue(respond(false, { error: 'Failed to create the learner' }));

    await expect(approveRegistration({ id: 'r1' })).rejects.toThrow('Failed to create the learner');

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/registrations/approve']);
  });

  it('verifies an uploaded proof of payment first, and stops if that fails', async () => {
    fetchMock.mockResolvedValue(respond(false, { error: 'Forbidden' }));

    await expect(
      approveRegistration({ id: 'r1', proof_of_payment_url: 'pop.png', payment_verified: false }),
    ).rejects.toThrow('Forbidden');

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/registrations/verify-payment',
    ]);
  });
});
