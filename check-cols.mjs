import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://bppuzibjlxgfwrujzfsz.supabase.co',
  'REDACTED_USE_SUPABASE_SERVICE_ROLE_KEY_ENV_________________________________________________________________________________________________________________________________________________________________________________'
)

const { data, error } = await supabase
  .from('registration_requests')
  .select('*')
  .limit(1)

if (data && data[0]) {
  console.log('Available columns:', Object.keys(data[0]))
}
console.log('Error:', error)
