import { headers } from 'next/headers';
import Link from 'next/link';

import { CURRENT_ACADEMIC_YEAR } from '@/lib/academic-year';
import { createClient } from '@/lib/auth';
import { summarizeDashboardCampaignCounters } from '@/lib/dashboard-campaign-counters';
import { resolveRegistrationSchoolId } from '@/lib/registration-staff-policy';
import { getServiceRoleClient } from '@/lib/supabase';

export const metadata = { title: 'Dashboard | Young Eagles' };

export default async function TenantDashboard() {
  const supabase = getServiceRoleClient();
  const authSupabase = createClient();
  const headersList = headers();

  // Get tenant context from middleware
  const tenantId = headersList.get('x-tenant-id');

  if (!tenantId) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-2xl font-bold text-red-600">Error</h2>
        <p className="mt-2 text-gray-600">No organization context found.</p>
      </div>
    );
  }

  const {
    data: { user },
  } = await authSupabase.auth.getUser();
  const { data: registrationProfile } = user
    ? await supabase
        .from('profiles')
        .select('preschool_id, organization_id')
        .eq('id', user.id)
        .maybeSingle()
    : { data: null };
  const registrationSchoolId = resolveRegistrationSchoolId(registrationProfile) ?? tenantId;

  // Get organization info
  const { data: organization } = await supabase
    .from('organizations')
    .select('*')
    .eq('id', tenantId)
    .single();

  // Get centre info
  const { data: centre } = await supabase
    .from('centres')
    .select('id, name, domain, plan')
    .eq('organization_id', tenantId)
    .single();

  // Get registration stats
  const { data: registrations } = await supabase
    .from('registration_requests')
    .select('id, status')
    .eq('organization_id', registrationSchoolId)
    .eq('academic_year', CURRENT_ACADEMIC_YEAR);

  const pendingCount = registrations?.filter((r) => r.status === 'pending').length || 0;
  const approvedCount = registrations?.filter((r) => r.status === 'approved').length || 0;
  const totalCount = registrations?.length || 0;

  // DashPro owns these counters and syncs them into EduSitePro. Keep the tile
  // tenant-scoped and never reconstruct the counts from local registrations.
  const { data: earlybirdCampaign } = await supabase
    .from('marketing_campaigns')
    .select('id, max_redemptions, confirmed_redemptions, reserved_redemptions')
    .eq('organization_id', registrationSchoolId)
    .eq('active', true)
    .ilike('promo_code', 'EARLYBIRD')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const earlybirdCounters = earlybirdCampaign
    ? summarizeDashboardCampaignCounters(earlybirdCampaign)
    : null;

  // Get pages count
  const { count: pagesCount } = await supabase
    .from('pages')
    .select('id', { count: 'exact', head: true })
    .eq('centre_id', centre?.id);

  const stats = [
    {
      label: 'Pending Registrations',
      value: String(pendingCount),
      change: `${CURRENT_ACADEMIC_YEAR} awaiting review`,
      icon: '⏳',
      href: '/dashboard/registrations?status=pending',
      color: 'bg-yellow-50 text-yellow-700',
    },
    {
      label: 'Approved Students',
      value: String(approvedCount),
      change: `${CURRENT_ACADEMIC_YEAR} registrations`,
      icon: '✅',
      href: '/dashboard/registrations?status=approved',
      color: 'bg-green-50 text-green-700',
    },
    {
      label: 'Total Applications',
      value: String(totalCount),
      change: `${CURRENT_ACADEMIC_YEAR} academic year`,
      icon: '📋',
      href: '/dashboard/registrations',
      color: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'Website Pages',
      value: String(pagesCount || 0),
      change: 'Published pages',
      icon: '📄',
      href: '/dashboard/pages',
      color: 'bg-purple-50 text-purple-700',
    },
    ...(earlybirdCounters
      ? [
          {
            label: 'EARLYBIRD Spots Left',
            value:
              earlybirdCounters.remaining == null
                ? 'Unlimited'
                : String(earlybirdCounters.remaining),
            change: `${earlybirdCounters.confirmed} confirmed · ${earlybirdCounters.reserved} reserved`,
            icon: '🎟️',
            href: '/dashboard/campaigns',
            color: 'bg-amber-50 text-amber-700',
          },
        ]
      : []),
  ];

  const quickActions = [
    {
      href: '/dashboard/registrations',
      title: 'Manage Registrations',
      desc: 'Review and approve new student applications',
      icon: '👥',
      color: 'bg-blue-50 text-blue-700',
    },
    {
      href: '/dashboard/content',
      title: 'Edit Website',
      desc: 'Update your website content and pages',
      icon: '✏️',
      color: 'bg-purple-50 text-purple-700',
    },
    {
      href: centre?.domain || organization?.custom_domain || '/',
      title: 'View Live Website',
      desc: 'See your public website',
      icon: '🌐',
      color: 'bg-green-50 text-green-700',
      external: true,
    },
    {
      href: '/dashboard/settings',
      title: 'Settings',
      desc: 'Configure your organization',
      icon: '⚙️',
      color: 'bg-amber-50 text-amber-700',
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Welcome Banner */}
      <div className="rounded-lg bg-gradient-to-r from-amber-600 to-amber-700 p-6 text-white sm:p-8">
        <h2 className="mb-2 text-xl font-bold sm:text-2xl">Welcome back!</h2>
        <p className="text-sm text-amber-100 sm:text-base">
          Manage your school&apos;s website, review student registrations, and track your online
          presence.
        </p>
        {organization?.name && <p className="mt-3 text-sm font-semibold">{organization.name}</p>}
      </div>

      {/* Stats Grid */}
      <div
        className={`grid grid-cols-2 gap-4 sm:gap-6 ${
          earlybirdCounters ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
        }`}
      >
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="rounded-lg bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-6"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className={`rounded px-2 py-1 text-xl sm:text-2xl ${stat.color}`}>
                {stat.icon}
              </span>
            </div>
            <div className="text-2xl font-bold text-stone-900 sm:text-3xl">{stat.value}</div>
            <div className="text-xs text-stone-600 sm:text-sm">{stat.label}</div>
            <div className="mt-1 text-xs text-stone-500">{stat.change}</div>
          </Link>
        ))}
      </div>

      {/* Quick Actions */}
      <div>
        <h3 className="mb-3 text-base font-semibold text-stone-900 sm:mb-4 sm:text-lg">
          Quick Actions
        </h3>
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
          {quickActions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              target={action.external ? '_blank' : undefined}
              className="group flex items-start gap-3 rounded-lg bg-white p-4 shadow-sm transition-all hover:shadow-md active:scale-[0.98] sm:gap-4 sm:p-6"
            >
              <div
                className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg sm:h-12 sm:w-12 ${action.color}`}
              >
                <span className="text-xl sm:text-2xl">{action.icon}</span>
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="flex items-center gap-2 truncate text-sm font-semibold text-stone-900 group-hover:text-amber-600 sm:text-base">
                  {action.title}
                  {action.external && <span className="text-xs">↗</span>}
                </h4>
                <p className="line-clamp-2 text-xs text-stone-600 sm:text-sm">{action.desc}</p>
              </div>
              <svg
                className="h-4 w-4 flex-shrink-0 text-stone-400 transition-transform group-hover:translate-x-1 sm:h-5 sm:w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Activity (Placeholder) */}
      <div>
        <h3 className="mb-3 text-base font-semibold text-stone-900 sm:mb-4 sm:text-lg">
          Recent Activity
        </h3>
        <div className="rounded-lg bg-white p-4 shadow-sm sm:p-6">
          <p className="text-sm text-stone-500">No recent activity to display.</p>
        </div>
      </div>
    </div>
  );
}
