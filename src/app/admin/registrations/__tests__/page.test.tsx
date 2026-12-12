import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import RegistrationsPage from '../page';

function buildRegistration(overrides: Record<string, unknown>) {
  return {
    id: 'reg-1',
    organization_id: 'org-1',
    student_first_name: 'Olivia',
    student_last_name: 'Martin',
    student_dob: '2021-05-01',
    student_gender: 'female',
    guardian_name: 'Parent Name',
    guardian_email: 'parent@example.com',
    guardian_phone: null,
    guardian_address: null,
    preferred_class: null,
    preferred_start_date: null,
    registration_fee_amount: 300,
    discount_amount: null,
    coupon_code: null,
    proof_of_payment_url: null,
    created_at: '2026-12-01T00:00:00Z',
    approved_at: null,
    approved_by: null,
    organizations: { name: 'Young Eagles' },
    status: 'pending',
    ...overrides,
  };
}

describe('admin registrations list (/admin/registrations)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('fetches every registration once (not scoped to the active status tab)', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<RegistrationsPage />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith('/api/registrations?status=all');
    // The default active tab is "Pending" — the fetch must not scope to it.
    expect(fetchMock.mock.calls[0]?.[0]).not.toContain('status=pending');
  });

  it('shows true organization-wide stat counts regardless of which tab is active', async () => {
    const allRegistrations = [
      buildRegistration({ id: 'reg-1', status: 'pending' }),
      buildRegistration({ id: 'reg-2', status: 'pending' }),
      buildRegistration({ id: 'reg-3', status: 'approved' }),
      buildRegistration({ id: 'reg-4', status: 'rejected' }),
    ];
    // URL-sensitive, like the real /api/registrations route: a status-scoped
    // request gets back only that subset, so this fails the old way (fetching
    // ?status=pending by default) just as it would against the live server.
    jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const status = new URL(String(url), 'http://localhost').searchParams.get('status');
      const data =
        !status || status === 'all'
          ? allRegistrations
          : allRegistrations.filter((r) => r.status === status);
      return new Response(JSON.stringify({ success: true, data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<RegistrationsPage />);

    // The default tab is "Pending", but the stat cards must reflect ALL four
    // rows, not just the two the active tab would otherwise have scoped to.
    await waitFor(() => expect(screen.queryByText('Loading registrations...')).toBeNull());
    expect(screen.getByText('Pending', { selector: 'p' }).nextSibling?.textContent).toBe('2');
    expect(screen.getByText('Approved', { selector: 'p' }).nextSibling?.textContent).toBe('1');
    expect(screen.getByText('Rejected', { selector: 'p' }).nextSibling?.textContent).toBe('1');
    expect(screen.getByText('Total', { selector: 'p' }).nextSibling?.textContent).toBe('4');
  });

  it('filters the table client-side when a status tab is clicked, without re-fetching', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: [
            buildRegistration({ id: 'reg-1', status: 'pending', student_first_name: 'Olivia' }),
            buildRegistration({ id: 'reg-2', status: 'approved', student_first_name: 'Tshepang' }),
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const user = userEvent.setup();
    render(<RegistrationsPage />);

    // Default tab is "Pending": only the pending row shows at first.
    await waitFor(() => expect(screen.getByText('Olivia Martin')).toBeVisible());
    expect(screen.queryByText('Tshepang Martin')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Approved' }));

    expect(screen.queryByText('Olivia Martin')).toBeNull();
    expect(screen.getByText('Tshepang Martin')).toBeVisible();
    // Switching tabs is a client-side filter, not a new network request.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
