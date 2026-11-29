-- RIVAL: add optional profile avatar URL without changing existing profile data.
alter table public.rival_profiles
add column if not exists avatar_url text;

-- Ask PostgREST/Supabase API to refresh its schema cache.
notify pgrst, 'reload schema';
