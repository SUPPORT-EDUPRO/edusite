import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://bppuzibjlxgfwrujzfsz.supabase.co',
  'REDACTED_USE_SUPABASE_SERVICE_ROLE_KEY_ENV_________________________________________________________________________________________________________________________________________________________________________________'
)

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
