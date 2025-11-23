import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://bppuzibjlxgfwrujzfsz.supabase.co',
  'REDACTED_USE_SUPABASE_SERVICE_ROLE_KEY_ENV_________________________________________________________________________________________________________________________________________________________________________________'
)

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
