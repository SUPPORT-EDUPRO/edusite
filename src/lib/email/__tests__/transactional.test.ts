/**
 * @jest-environment node
 */
import { sendTransactionalEmail } from '../transactional';

const EMAIL = {
  to: 'parent@example.com',
  subject: 'Welcome',
  html: '<p>Hello</p>',
  kind: 'registration_confirmation',
  registrationId: 'reg-1',
  organizationId: 'org-1',
};
/** Staff-triggered sends know who acted; the public confirmation does not. */
const STAFF_EMAIL = { ...EMAIL, userId: 'staff-1' };

/**
 * The live public.email_logs table (project lvvvjywrmpcqrpvuptdi), as reported by the
 * young-eagles-day-care workspace's read-only check on 1 Dec 2026. `id`, `metadata` and
 * `created_at` have defaults.
 */
const EMAIL_LOG_COLUMNS = [
  'id',
  'organization_id',
  'user_id',
  'recipient',
  'subject',
  'status',
  'message_id',
  'error_message',
  'metadata',
  'created_at',
];
const EMAIL_LOG_REQUIRED = ['organization_id', 'user_id', 'recipient', 'subject', 'status'];
const EMAIL_LOG_STATUSES = ['sent', 'failed', 'test_mode', 'queued'];

function expectValidEmailLogRow(row: Record<string, unknown>) {
  expect(Object.keys(row).filter((key) => !EMAIL_LOG_COLUMNS.includes(key))).toEqual([]);
  for (const column of EMAIL_LOG_REQUIRED) expect(row[column]).toEqual(expect.any(String));
  expect(EMAIL_LOG_STATUSES).toContain(row.status);
}

function makeSupabase(insertResult: { error: { message: string } | null } = { error: null }) {
  const insert = jest.fn(async () => insertResult);
  const from = jest.fn(() => ({ insert }));
  return { client: { from } as never, from, insert };
}

describe('sendTransactionalEmail', () => {
  const originalEnv = { ...process.env };
  let errorSpy: jest.SpyInstance;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.RESEND_API_KEY = 're_test_key';
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    (global.fetch as unknown) = jest.fn();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    errorSpy.mockRestore();
    logSpy.mockRestore();
  });

  it('sends straight through Resend with the API key and returns the message id', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 'msg_123' }),
    });

    const result = await sendTransactionalEmail(EMAIL);

    expect(result).toEqual({ ok: true, messageId: 'msg_123', status: 200 });
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_test_key');
    const sent = JSON.parse(init.body);
    expect(sent.to).toEqual(['parent@example.com']);
    expect(sent.subject).toBe('Welcome');
    expect(sent.html).toBe('<p>Hello</p>');
    expect(sent.from).toContain('@edudashpro.org.za');
  });

  it('records a "sent" row that matches the live email_logs columns', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 'msg_123' }),
    });
    const { client, from, insert } = makeSupabase();

    await sendTransactionalEmail(STAFF_EMAIL, client);

    expect(from).toHaveBeenCalledWith('email_logs');
    expect(insert).toHaveBeenCalledTimes(1);
    const [row] = insert.mock.calls[0] as unknown as [Record<string, unknown>];
    expectValidEmailLogRow(row);
    expect(row).toEqual({
      organization_id: 'org-1',
      user_id: 'staff-1',
      recipient: 'parent@example.com',
      subject: 'Welcome',
      status: 'sent',
      message_id: 'msg_123',
      error_message: null,
      metadata: {
        provider: 'resend',
        kind: 'registration_confirmation',
        registration_id: 'reg-1',
        source: 'edusitepro',
      },
    });
  });

  it.each([
    ['no signed-in user', { userId: undefined }],
    ['no organization', { userId: 'staff-1', organizationId: undefined }],
  ])(
    'skips the insert that must fail when there is %s, and logs the message id without the address',
    async (_label, missing) => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ id: 'msg_public' }),
      });
      const { client, insert } = makeSupabase();

      const result = await sendTransactionalEmail({ ...EMAIL, ...missing }, client);

      expect(result.ok).toBe(true);
      expect(insert).not.toHaveBeenCalled();
      const logged = JSON.stringify(logSpy.mock.calls);
      expect(logged).toContain('msg_public');
      expect(logged).toContain('reg-1');
      expect(logged).not.toContain('parent@example.com');
    },
  );

  it('removes email addresses from a Resend error before it is returned, stored or logged', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 422,
      text: async () => JSON.stringify({ message: 'Invalid recipient parent@example.com.' }),
    });
    const { client, insert } = makeSupabase();

    const publicResult = await sendTransactionalEmail(EMAIL, client);
    await sendTransactionalEmail(STAFF_EMAIL, client);

    expect(publicResult.error).toBe('Invalid recipient [email].');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ error_message: 'Invalid recipient [email].' }),
    );
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain('parent@example.com');
  });

  it('uses the established school name as the default sender', async () => {
    delete process.env.REGISTRATION_EMAIL_FROM;
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 'msg_from' }),
    });

    await sendTransactionalEmail(EMAIL);

    const [, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(JSON.parse(init.body).from).toBe('Young Eagles Preschool <noreply@edudashpro.org.za>');
  });

  it('returns the Resend error message and records a "failed" row when Resend rejects the send', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 422,
      text: async () =>
        JSON.stringify({ name: 'validation_error', message: 'Domain not verified' }),
    });
    const { client, insert } = makeSupabase();

    const result = await sendTransactionalEmail(STAFF_EMAIL, client);

    expect(result).toEqual({ ok: false, status: 422, error: 'Domain not verified' });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', error_message: 'Domain not verified' }),
    );
  });

  it('falls back to the HTTP status when the failing body is not JSON', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 502,
      text: async () => '<html>Bad gateway</html>',
    });

    const result = await sendTransactionalEmail(EMAIL);

    expect(result).toEqual({ ok: false, status: 502, error: 'Resend returned HTTP 502' });
  });

  it('fails clearly, without calling Resend, when RESEND_API_KEY is not set', async () => {
    delete process.env.RESEND_API_KEY;
    const { client, insert } = makeSupabase();

    const result = await sendTransactionalEmail(STAFF_EMAIL, client);

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/RESEND_API_KEY/);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
  });

  it('never throws on a network error and reports it as a failed send', async () => {
    (global.fetch as jest.Mock).mockRejectedValue(new Error('socket hang up'));

    const result = await sendTransactionalEmail(EMAIL);

    expect(result).toEqual({ ok: false, error: 'socket hang up' });
  });

  it('still reports a successful send when the email_logs insert fails, and logs the reason', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 'msg_9' }),
    });
    const { client } = makeSupabase({ error: { message: 'column "x" does not exist' } });

    const result = await sendTransactionalEmail(STAFF_EMAIL, client);

    expect(result.ok).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(
      '[email_logs] could not record email:',
      'column "x" does not exist',
    );
  });

  it('still reports a successful send when the email_logs insert itself throws, and logs the reason', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 'msg_10' }),
    });
    const insert = jest.fn(() => {
      throw new Error('connection terminated');
    });
    const client = { from: jest.fn(() => ({ insert })) } as never;

    const result = await sendTransactionalEmail(STAFF_EMAIL, client);

    expect(result.ok).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(
      '[email_logs] could not record email:',
      'connection terminated',
    );
  });

  it('falls back to the HTTP status when a JSON error body has no usable message field', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ name: 'validation_error', message: '   ' }),
    });

    const result = await sendTransactionalEmail(EMAIL);

    expect(result).toEqual({ ok: false, status: 400, error: 'Resend returned HTTP 400' });
  });

  it('leaves messageId unset when a successful Resend response has no string id', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({}),
    });

    const result = await sendTransactionalEmail(EMAIL);

    expect(result).toEqual({ ok: true, messageId: undefined, status: 200 });
  });

  it('reports a generic network error when fetch rejects with a non-Error value', async () => {
    (global.fetch as jest.Mock).mockRejectedValue('timeout');

    const result = await sendTransactionalEmail(EMAIL);

    expect(result).toEqual({ ok: false, error: 'Network error' });
  });

  it('stores null, not undefined, when a failed send has no error message or registration id', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => '',
    });
    const { client, insert } = makeSupabase();

    await sendTransactionalEmail({ ...STAFF_EMAIL, registrationId: undefined }, client);

    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        error_message: 'Resend returned HTTP 500',
      }),
    );
    const [row] = insert.mock.calls[0] as unknown as [Record<string, unknown>];
    expect((row.metadata as Record<string, unknown>).registration_id).toBeNull();
  });

  it('logs null, not undefined, for a skipped public send with no registration id', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 'msg_public' }),
    });
    const { client, insert } = makeSupabase();

    await sendTransactionalEmail({ ...EMAIL, registrationId: undefined, userId: undefined }, client);

    expect(insert).not.toHaveBeenCalled();
    const [, loggedPayload] = logSpy.mock.calls[0];
    expect(loggedPayload.registrationId).toBeNull();
  });

  it('logs "unknown error" when the email_logs insert throws a non-Error value', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ id: 'msg_11' }),
    });
    const insert = jest.fn(() => {
      throw 'connection pool exhausted';
    });
    const client = { from: jest.fn(() => ({ insert })) } as never;

    const result = await sendTransactionalEmail(STAFF_EMAIL, client);

    expect(result.ok).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith('[email_logs] could not record email:', 'unknown error');
  });

  it('does not put the API key or recipient address in any console output', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ message: 'API key is invalid' }),
    });

    await sendTransactionalEmail(EMAIL);

    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).not.toContain('re_test_key');
    expect(logged).not.toContain('parent@example.com');
  });
});
