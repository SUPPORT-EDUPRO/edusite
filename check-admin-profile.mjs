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
