// Supabase Configuration
const SUPABASE_URL = 'https://pkvrpqrtsehsenoirhrf.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBrdnJwcXJ0c2Voc2Vub2lyaHJmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQxMTQyNTIsImV4cCI6MjA3OTY5MDI1Mn0.bfmVXgD41AIF2NInNdT-6yMoCQZ8exiZ0V_Jc62BRyA';

// Initialize Supabase client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

