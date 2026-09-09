import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
const supabaseServiceKey = import.meta.env.SUPABASE_SERVICE_ROLE_KEY;

// Public client — respects RLS (for read-only public data)
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Admin client — bypasses RLS (for server-side writes only, NEVER expose to client)
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);