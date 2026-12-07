const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://bppuzibjlxgfwrujzfsz.supabase.co';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseKey) {
  console.error('Missing required environment variable: NEXT_PUBLIC_SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

(async () => {
  console.log('Checking classes for Young Eagles (ba79097c-1b93-4b48-bcbe-df73878ab4d1)...\n');
  
  const { data, error } = await supabase
    .from('classes')
    .select('*')
    .eq('organization_id', 'ba79097c-1b93-4b48-bcbe-df73878ab4d1')
    .order('grade_level');
  
  if (error) {
    console.error('Error:', error);
  } else if (data && data.length > 0) {
    console.log(`Found ${data.length} classes:\n`);
    data.forEach(cls => {
      console.log(`- ${cls.name} (Grade: ${cls.grade_level}, Year: ${cls.academic_year}, Active: ${cls.active})`);
      console.log(`  Age Range: ${cls.age_range || 'N/A'}`);
      console.log(`  Type: ${cls.class_type || 'N/A'}`);
      console.log(`  Capacity: ${cls.current_students || 0}/${cls.max_students || 'N/A'}`);
      console.log('');
    });
  } else {
    console.log('No classes found.');
  }
})();
