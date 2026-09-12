import { createClient } from '@supabase/supabase-js';
const supabase = createClient("https://khsbekxfvsloxrhwsjrv.supabase.co", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtoc2Jla3hmdnNsb3hyaHdzanJ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQzMzU1NzksImV4cCI6MjA4OTkxMTU3OX0.FWHIiadF5L0lIMe1gwskV-rf7SlXwr-HSx95k2y5G6U");
supabase.from("comments").select("novel_id").limit(1).then(console.log);
