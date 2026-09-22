-- Revoke all access to reading_history from anon role
REVOKE ALL PRIVILEGES ON TABLE public.reading_history FROM anon;

-- Revoke all access to profiles from anon role to protect 'role' and 'email' columns
REVOKE ALL PRIVILEGES ON TABLE public.profiles FROM anon;

-- Grant selective SELECT back to anon ONLY for columns needed by the public UI (comments, etc)
GRANT SELECT (id, username, avatar_url) ON TABLE public.profiles TO anon;
