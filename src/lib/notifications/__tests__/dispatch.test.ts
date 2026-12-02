/**
 * @jest-environment node
 */
import { dispatchStaffNotification } from '../dispatch';

describe('dispatchStaffNotification', () => {
  const originalEnv = { ...process.env };
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_FUNCTIONS_SECRET_KEY = 'sb_secret_functions';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'legacy-service-role-jwt';
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    (global.fetch as unknown) = jest.fn();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    errorSpy.mockRestore();
  });

  it('calls notifications-dispatcher with the dedicated functions key, not the legacy service-role key', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{}',
    });

    const result = await dispatchStaffNotification({ event_type: 'pop_uploaded' });

    expect(result).toEqual({ ok: true, status: 200 });
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://example.supabase.co/functions/v1/notifications-dispatcher');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer sb_secret_functions');
    expect(JSON.stringify(init.headers)).not.toContain('legacy-service-role-jwt');
    expect(JSON.parse(init.body)).toEqual({ event_type: 'pop_uploaded' });
  });

  it('does not fall back to the legacy key: it reports a clear configuration error instead', async () => {
    delete process.env.SUPABASE_FUNCTIONS_SECRET_KEY;

    const result = await dispatchStaffNotification({ event_type: 'pop_uploaded' });

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/SUPABASE_FUNCTIONS_SECRET_KEY/);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('reports a clear configuration error when the Supabase URL is missing', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;

    const result = await dispatchStaffNotification({ event_type: 'pop_uploaded' });

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('reports a rejected dispatch with its status and logs it without the key', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => '{"error":"Unauthorized"}',
    });

    const result = await dispatchStaffNotification({ event_type: 'pop_uploaded' });

    expect(result).toEqual({
      ok: false,
      status: 401,
      error: 'notifications-dispatcher returned HTTP 401',
    });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain('sb_secret_functions');
  });

  it('never throws on a network error', async () => {
    (global.fetch as jest.Mock).mockRejectedValue(new Error('fetch failed'));

    await expect(dispatchStaffNotification({ event_type: 'x' })).resolves.toEqual({
      ok: false,
      error: 'fetch failed',
    });
  });

  it('reports a generic network error when the rejection is not an Error', async () => {
    (global.fetch as jest.Mock).mockRejectedValue('ECONNRESET');

    await expect(dispatchStaffNotification({ event_type: 'x' })).resolves.toEqual({
      ok: false,
      error: 'Network error',
    });
  });
});
