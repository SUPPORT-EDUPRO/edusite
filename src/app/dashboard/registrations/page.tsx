import RegistrationsList from '@/components/dashboard/RegistrationsList';
import { CURRENT_ACADEMIC_YEAR } from '@/lib/academic-year';
import { createClient } from '@/lib/auth';
import { resolveRegistrationSchoolId } from '@/lib/registration-staff-policy';
import { getServiceRoleClient } from '@/lib/supabase';

export const metadata = { title: 'Registrations | Dashboard' };

interface Registration {
  id: string;
  organization_id: string;
  student_first_name: string;
  student_last_name: string;
  student_dob: string | null;
  student_gender: string | null;
  guardian_name: string;
  guardian_email: string;
  guardian_phone: string | null;
  guardian_address: string | null;
  preferred_class: string | null;
  preferred_start_date: string | null;
  registration_fee_amount: number | null;
  discount_amount: number | null;
  coupon_code: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'waitlisted';
  created_at: string;
  approved_at: string | null;
  approved_by: string | null;
  payment_reference: string | null;
  proof_of_payment_url: string | null;
  payment_verified: boolean | null;
  payment_date: string | null;
  payment_amount: number | null;
  academic_year: string | null;
  organizations?: {
    name: string;
  };
}

export default async function RegistrationsPage({
  searchParams,
}: {
  searchParams: { status?: string; year?: string };
}) {
  const selectedYear =
    searchParams.year === 'all' ? null : searchParams.year || CURRENT_ACADEMIC_YEAR;
  const authSupabase = createClient();
  const supabase = getServiceRoleClient();

  // Revalidate the user before loading their server-side registration scope.
  const {
    data: { user },
  } = await authSupabase.auth.getUser();

  if (!user) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-2xl font-bold text-red-600">Error</h2>
        <p className="mt-2 text-gray-600">Not authenticated.</p>
      </div>
    );
  }

  // Get user's organization from profile using service role client
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('preschool_id, organization_id, role')
    .eq('id', user.id)
    .single();

  if (profileError) {
    console.error('[RegistrationsPage] Profile error:', profileError);
  }

  const schoolId = resolveRegistrationSchoolId(profile);

  console.log('[RegistrationsPage] User:', user.email);
  console.log('[RegistrationsPage] School ID:', schoolId);
  console.log('[RegistrationsPage] Role:', profile?.role);

  if (!schoolId) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-2xl font-bold text-red-600">Error</h2>
        <p className="mt-2 text-gray-600">No organization context found.</p>
        <p className="mt-2 text-xs text-gray-500">
          This user is not associated with an organization
        </p>
      </div>
    );
  }

  // Get registrations for this organization
  let query = supabase
    .from('registration_requests')
    .select('*')
    .eq('organization_id', schoolId)
    .order('created_at', { ascending: false });

  // Filter by status if provided
  if (searchParams.status) {
    query = query.eq('status', searchParams.status);
  }

  // Filter by academic year if provided
  if (selectedYear) {
    query = query.eq('academic_year', selectedYear);
  }

  const { data: registrations, error } = await query;

  console.log('[RegistrationsPage] Query result:', {
    schoolId,
    count: registrations?.length || 0,
    error: error?.message,
  });

  if (error) {
    console.error('Error fetching registrations:', error);
    return (
      <div className="p-8 text-center">
        <h2 className="text-2xl font-bold text-red-600">Error</h2>
        <p className="mt-2 text-gray-600">Failed to load registrations.</p>
        <p className="mt-1 text-sm text-gray-500">{error.message}</p>
      </div>
    );
  }

  // Get stats and the distinct academic years on file, so a year without any
  // registrations yet doesn't silently disappear from the filter row.
  const allRegistrations = await supabase
    .from('registration_requests')
    .select('id, status, academic_year')
    .eq('organization_id', schoolId);

  const registrationsForSelectedYear = selectedYear
    ? (allRegistrations.data ?? []).filter((r) => r.academic_year === selectedYear)
    : (allRegistrations.data ?? []);
  const stats = {
    total: registrationsForSelectedYear.length,
    pending: registrationsForSelectedYear.filter((r) => r.status === 'pending').length,
    approved: registrationsForSelectedYear.filter((r) => r.status === 'approved').length,
    rejected: registrationsForSelectedYear.filter((r) => r.status === 'rejected').length,
  };

  const availableYears = Array.from(
    new Set(
      (allRegistrations.data ?? [])
        .map((r) => r.academic_year)
        .filter((year): year is string => Boolean(year)),
    ),
  ).sort((a, b) => b.localeCompare(a));
  if (!availableYears.includes(CURRENT_ACADEMIC_YEAR)) {
    availableYears.unshift(CURRENT_ACADEMIC_YEAR);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Registration Management</h1>
        <p className="mt-1 text-sm text-stone-600">
          Review and approve registration requests from parents
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-lg border-l-4 border-blue-500 bg-white p-4 shadow-sm">
          <div className="text-2xl font-bold text-stone-900">{stats.total}</div>
          <div className="text-sm text-stone-600">
            Total {selectedYear ? `(${selectedYear})` : '(All years)'}
          </div>
        </div>
        <div className="rounded-lg border-l-4 border-yellow-500 bg-white p-4 shadow-sm">
          <div className="text-2xl font-bold text-stone-900">{stats.pending}</div>
          <div className="text-sm text-stone-600">Pending</div>
        </div>
        <div className="rounded-lg border-l-4 border-green-500 bg-white p-4 shadow-sm">
          <div className="text-2xl font-bold text-stone-900">{stats.approved}</div>
          <div className="text-sm text-stone-600">Approved</div>
        </div>
        <div className="rounded-lg border-l-4 border-red-500 bg-white p-4 shadow-sm">
          <div className="text-2xl font-bold text-stone-900">{stats.rejected}</div>
          <div className="text-sm text-stone-600">Rejected</div>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-stone-200 pb-px">
        {(
          [
            { label: 'All', status: undefined },
            { label: 'Pending', status: 'pending' },
            { label: 'Approved', status: 'approved' },
            { label: 'Rejected', status: 'rejected' },
          ] as const
        ).map((tab) => {
          const params = new URLSearchParams();
          if (tab.status) params.set('status', tab.status);
          if (searchParams.year) params.set('year', searchParams.year);
          const href = `/dashboard/registrations${params.toString() ? `?${params.toString()}` : ''}`;
          const active = (searchParams.status ?? undefined) === tab.status;
          return (
            <a
              key={tab.label}
              href={href}
              className={`border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-sm ${
                active
                  ? 'border-amber-600 text-amber-600'
                  : 'border-transparent text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </a>
          );
        })}
      </div>

      {/* Academic Year Filter */}
      <div className="flex flex-wrap gap-2">
        {(() => {
          const params = new URLSearchParams();
          if (searchParams.status) params.set('status', searchParams.status);
          params.set('year', 'all');
          const href = `/dashboard/registrations?${params.toString()}`;
          const active = selectedYear === null;
          return (
            <a
              href={href}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'bg-amber-600 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              All years
            </a>
          );
        })()}
        {availableYears.map((year) => {
          const params = new URLSearchParams();
          params.set('year', year);
          if (searchParams.status) params.set('status', searchParams.status);
          const active = selectedYear === year;
          return (
            <a
              key={year}
              href={`/dashboard/registrations?${params.toString()}`}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'bg-amber-600 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {year}
              {year === CURRENT_ACADEMIC_YEAR ? ' (current)' : ''}
            </a>
          );
        })}
      </div>

      {/* Registrations List */}
      <RegistrationsList registrations={(registrations as Registration[]) || []} />
    </div>
  );
}
