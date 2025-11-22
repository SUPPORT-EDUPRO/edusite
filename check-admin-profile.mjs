import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://bppuzibjlxgfwrujzfsz.supabase.co',
  'REDACTED_USE_SUPABASE_SERVICE_ROLE_KEY_ENV_________________________________________________________________________________________________________________________________________________________________________________'
)

const { data: authUser } = await supabase.auth.admin.listUsers()
const admin = authUser?.users?.find(u => u.email === 'admin@edudashpro.org.za')

console.log('Admin auth user:', admin?.id, admin?.email)

if (admin) {
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', admin.id)
    .single()
  
  console.log('Admin profile:', JSON.stringify(profile, null, 2))
}
