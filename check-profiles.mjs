import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://bppuzibjlxgfwrujzfsz.supabase.co',
  'REDACTED_USE_SUPABASE_SERVICE_ROLE_KEY_ENV_________________________________________________________________________________________________________________________________________________________________________________'
)

const { data, error } = await supabase
  .from('user_profiles')
  .select('*')

console.log('Profiles:', JSON.stringify(data, null, 2))
console.log('Error:', error)
