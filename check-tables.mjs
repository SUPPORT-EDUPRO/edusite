import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://bppuzibjlxgfwrujzfsz.supabase.co',
  'REDACTED_USE_SUPABASE_SERVICE_ROLE_KEY_ENV_________________________________________________________________________________________________________________________________________________________________________________'
)

const { data, error } = await supabase.rpc('exec_sql', {
  sql: `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE '%user%' OR table_name LIKE '%admin%' ORDER BY table_name;`
})

console.log('Tables:', data)
console.log('Error:', error)
