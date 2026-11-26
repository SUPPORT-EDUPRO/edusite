require('dotenv').config({ path: '.env.local' });
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

async function resetPassword() {
  try {
    const { data, error } = await supabase.auth.admin.updateUserById(
      '080f1408-c08a-4bbf-affe-45403a28c775',
      { password: '#Olivia@17' }
    );

    if (error) {
      console.error('❌ Error:', error.message);
      process.exit(1);
    }

    console.log('✅ Password reset successfully for davecon12martin@outlook.com');
    console.log('📧 Email: davecon12martin@outlook.com');
    console.log('🔑 New password: #Olivia@17');
    console.log('\nUser can now login at: https://edusitepro.edudashpro.org.za/admin');
  } catch (err) {
    console.error('❌ Unexpected error:', err.message);
    process.exit(1);
  }
}

resetPassword();
