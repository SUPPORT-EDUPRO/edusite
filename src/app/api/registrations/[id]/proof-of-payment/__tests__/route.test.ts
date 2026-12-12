/** @jest-environment node */
import { NextRequest } from 'next/server';

import { requireRegistrationStaff } from '@/lib/registration-staff-auth';
import { getServiceRoleClient } from '@/lib/supabase';

import { GET } from '../route';

jest.mock('@/lib/supabase', () => ({ getServiceRoleClient: jest.fn() }));
jest.mock('@/lib/auth', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/registration-staff-auth', () => {
  const actual = jest.requireActual('@/lib/registration-staff-auth');
  return { ...actual, requireRegistrationStaff: jest.fn() };
});

const SCHOOL = 'school-1';
const OWN = 'https://own.supabase.co';
const createSignedUrl = jest.fn();

function useRow(proof: string | null, organizationId = SCHOOL) {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => ({
      data: { organization_id: organizationId, proof_of_payment_url: proof },
      error: null,
    }),
  };
  (getServiceRoleClient as jest.Mock).mockReturnValue({
    from: () => query,
    storage: { from: () => ({ createSignedUrl }) },
  });
}

const call = () =>
  GET(new NextRequest('http://localhost/api/registrations/r1/proof-of-payment'), {
    params: { id: 'r1' },
  });

describe('GET /api/registrations/[id]/proof-of-payment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = OWN;
    (requireRegistrationStaff as jest.Mock).mockResolvedValue({
      userId: 'u1',
      role: 'principal',
      isSuperAdmin: false,
      preschoolId: SCHOOL,
      organizationId: SCHOOL,
    });
    createSignedUrl.mockResolvedValue({ data: { signedUrl: `${OWN}/signed` }, error: null });
  });

  it('signs a stored object path and redirects to it', async () => {
    useRow('r1/123.jpg');
    const response = await call();
    expect(createSignedUrl).toHaveBeenCalledWith('r1/123.jpg', 300);
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(`${OWN}/signed`);
  });

  it('signs a legacy full URL on our own project', async () => {
    useRow(`${OWN}/storage/v1/object/public/proof-of-payments/r1/old%20file.pdf`);
    await call();
    expect(createSignedUrl).toHaveBeenCalledWith('r1/old file.pdf', 300);
  });

  it('passes through a legacy URL on the EduSite project', async () => {
    const legacy = 'https://bppuzibjlxgfwrujzfsz.supabase.co/storage/v1/object/public/x/a.jpg';
    useRow(legacy);
    const response = await call();
    expect(response.headers.get('location')).toBe(legacy);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it.each(['https://evil.example.com/a.jpg', 'javascript:alert(1)', null])(
    'refuses to open %s',
    async (value) => {
      useRow(value);
      const response = await call();
      expect(response.status).toBe(404);
      expect(createSignedUrl).not.toHaveBeenCalled();
    },
  );

  it('refuses staff of another school', async () => {
    useRow('r1/123.jpg', 'school-2');
    const response = await call();
    expect(response.status).toBe(403);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
