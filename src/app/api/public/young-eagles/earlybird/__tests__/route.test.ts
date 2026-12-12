/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { getServiceRoleClient } from '@/lib/supabase';
import { loadYoungEaglesEarlybirdOffer } from '@/lib/young-eagles-earlybird-offer';

import { GET, OPTIONS } from '../route';

jest.mock('@/lib/supabase', () => ({ getServiceRoleClient: jest.fn() }));
jest.mock('@/lib/young-eagles-earlybird-offer', () => ({
  loadYoungEaglesEarlybirdOffer: jest.fn(),
}));

const OFFER = {
  organizationId: 'ba79097c-1b93-4b48-bcbe-df73878ab4d1',
  campaignId: 'campaign-1',
  academicYear: '2027',
  code: 'EARLYBIRD',
  name: 'Young Eagles early bird',
  discount: { type: 'percentage', value: 50, amountRand: 200 },
  registrationFee: { originalRand: 400, payableRand: 200 },
  allocation: { capacity: 30, confirmed: 2, reserved: 1, remaining: 27 },
  validity: { startsAt: '2026-01-01', endsAt: '2026-12-31' },
  available: true,
};

function request(origin?: string, method = 'GET') {
  return new NextRequest('http://localhost/api/public/young-eagles/earlybird', {
    method,
    headers: origin ? { origin } : undefined,
  });
}

describe('public Young Eagles early-bird endpoint', () => {
  beforeEach(() => {
    (getServiceRoleClient as jest.Mock).mockReturnValue({ from: jest.fn() });
    (loadYoungEaglesEarlybirdOffer as jest.Mock).mockResolvedValue(OFFER);
  });

  afterEach(() => jest.clearAllMocks());

  it('returns only the public offer contract with a short CDN cache', async () => {
    const response = await GET(request('https://www.youngeagles.org.za'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.offer).toEqual(OFFER);
    expect(body.observedAt).toEqual(expect.any(String));
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
    );
    expect(response.headers.get('access-control-allow-origin')).toBe(
      'https://www.youngeagles.org.za',
    );
    expect(body).not.toHaveProperty('registrations');
  });

  it('does not grant browser CORS to an unlisted origin', async () => {
    const response = await GET(request('https://example.com'));
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('returns a stable not-found response when no current offer exists', async () => {
    (loadYoungEaglesEarlybirdOffer as jest.Mock).mockResolvedValue(null);
    const response = await GET(request());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'offer_unavailable' });
  });

  it('accepts preflight only for the two Young Eagles website origins', async () => {
    const allowed = await OPTIONS(request('https://youngeagles.org.za', 'OPTIONS'));
    const denied = await OPTIONS(request('https://example.com', 'OPTIONS'));

    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://youngeagles.org.za');
    expect(denied.status).toBe(403);
  });

  it('returns stable errors without database details', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (loadYoungEaglesEarlybirdOffer as jest.Mock).mockRejectedValue(
      new Error('sensitive database detail'),
    );

    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'temporarily_unavailable' });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
