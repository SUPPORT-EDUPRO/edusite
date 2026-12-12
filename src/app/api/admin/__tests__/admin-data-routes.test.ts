/**
 * @jest-environment node
 */
import type { NextRequest } from 'next/server';

import { verifySuperAdmin } from '@/lib/auth-helpers';
import { RegistrationAuthError, requireRegistrationStaff } from '@/lib/registration-staff-auth';
import { getServiceRoleClient } from '@/lib/supabase';

import { GET as getRegistration } from '../../registrations/[id]/route';
import { DELETE, PATCH } from '../campaigns/[id]/route';
import { GET as getCampaigns, POST } from '../campaigns/route';
import { GET as getProfiles } from '../profiles/route';

jest.mock('@/lib/supabase', () => ({ getServiceRoleClient: jest.fn() }));
jest.mock('@/lib/auth', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/auth-helpers', () => ({
  verifySuperAdmin: jest.fn(),
  forbiddenResponse: () => Response.json({ error: 'no' }, { status: 403 }),
}));
jest.mock('@/lib/registration-staff-auth', () => ({
  ...jest.requireActual('@/lib/registration-staff-auth'),
  requireRegistrationStaff: jest.fn(),
}));

const request = (body: unknown = {}) => ({ json: async () => body }) as unknown as NextRequest;
const context = { params: { id: 'x' } };

function db(result: unknown) {
  const chain: Record<string, jest.Mock> & { then?: unknown } = {};
  for (const method of ['from', 'select', 'eq', 'order', 'insert', 'update', 'delete']) {
    chain[method] = jest.fn(() => chain);
  }
  chain.maybeSingle = jest.fn(async () => result);
  chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  (getServiceRoleClient as jest.Mock).mockReturnValue(chain);
  return chain;
}

const principal = {
  userId: 'u',
  role: 'principal',
  isSuperAdmin: false,
  preschoolId: 'school-a',
  organizationId: 'school-a',
};

beforeEach(() => jest.clearAllMocks());

it('refuses every platform route to a non-super-admin without touching the database', async () => {
  (verifySuperAdmin as jest.Mock).mockResolvedValue(null);
  const responses = await Promise.all([
    getProfiles(),
    getCampaigns(),
    POST(request()),
    PATCH(request(), context),
    DELETE(request(), context),
  ]);
  expect(responses.map((r) => r.status)).toEqual([403, 403, 403, 403, 403]);
  expect(getServiceRoleClient).not.toHaveBeenCalled();
});

it('creates a campaign for the admin organisation, ignoring ids and counters sent in', async () => {
  (verifySuperAdmin as jest.Mock).mockResolvedValue({ organization_id: 'mine' });
  const chain = db({ error: null });

  const response = await POST(
    request({
      organization_id: 'someone-else',
      current_redemptions: 99,
      name: 'N',
      promo_code: 'abc',
      campaign_type: 'early_bird',
      discount_type: 'percentage',
      discount_value: 10,
    }),
  );

  expect(response.status).toBe(201);
  const row = chain.insert!.mock.calls[0]![0];
  expect(row.organization_id).toBe('mine');
  expect(row.promo_code).toBe('ABC');
  expect(row).not.toHaveProperty('current_redemptions');
});

it('lets PATCH change only the slot limit and active flag', async () => {
  (verifySuperAdmin as jest.Mock).mockResolvedValue({});
  const chain = db({ data: [{ id: 'x' }], error: null });
  await PATCH(request({ max_redemptions: 5, confirmed_redemptions: 1 }), context);
  expect(chain.update).toHaveBeenCalledWith({ max_redemptions: 5 });
});

it("refuses a principal another school's registration", async () => {
  (requireRegistrationStaff as jest.Mock).mockResolvedValue(principal);
  db({ data: { id: 'x', organization_id: 'school-b' }, error: null });
  const response = await getRegistration(request(), context);
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: 'Forbidden' });
});

it("returns the principal's own registration with the school name", async () => {
  (requireRegistrationStaff as jest.Mock).mockResolvedValue(principal);
  db({ data: { id: 'x', organization_id: 'school-a', preschools: { name: 'A' } }, error: null });
  const response = await getRegistration(request(), context);
  expect((await response.json()).data.organizations).toEqual({ name: 'A' });
});

it('answers 401 when nobody is signed in', async () => {
  (requireRegistrationStaff as jest.Mock).mockRejectedValue(
    new RegistrationAuthError('Unauthorized', 401),
  );
  expect((await getRegistration(request(), context)).status).toBe(401);
});
