-- RIVAL profile extension and competition foundation
alter table public.rival_profiles add column if not exists username text;
alter table public.rival_profiles add column if not exists bio text not null default '';
alter table public.rival_profiles add column if not exists avatar_url text;
create unique index if not exists rival_profiles_username_unique on public.rival_profiles (lower(username)) where username is not null and username <> '';
