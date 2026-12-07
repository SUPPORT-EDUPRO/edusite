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

// Check table columns
const { data: columns } = await supabase.rpc('exec_sql', {
  sql: `
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'registration_requests' 
    AND table_schema = 'public'
    ORDER BY ordinal_position;
  `
})

console.log('Columns:', columns)
