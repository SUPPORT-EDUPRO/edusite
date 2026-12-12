import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Missing required environment variables: NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.'
  )
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey)

const { data: authUsers, error: authError } = await supabase.auth.admin.listUsers()
console.log('Auth Users:', JSON.stringify(authUsers?.users?.map(u => ({
  id: u.id,
  email: u.email,
  role: u.role,
  created_at: u.created_at
})), null, 2))

const { data: profiles, error: profileError } = await supabase
  .from('user_profiles')
  .select('*')
  .order('created_at', { ascending: true })

console.log('\nUser Profiles:', JSON.stringify(profiles?.map(p => ({
  user_id: p.user_id,
  email: p.email,
  role: p.role,
  organization_id: p.organization_id,
  is_platform_admin: p.is_platform_admin
})), null, 2))
