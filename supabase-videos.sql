-- Run once in Supabase SQL Editor to enable the shared RIVAL video library.
create table if not exists public.rival_videos (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rival_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  duration text not null,
  description text not null default '',
  youtube_url text not null,
  points integer not null default 10 check (points between 0 and 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.rival_video_completions (
  video_id uuid not null references public.rival_videos(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (video_id, user_id)
);

alter table public.rival_videos enable row level security;
alter table public.rival_video_completions enable row level security;

drop policy if exists "video read room members" on public.rival_videos;
create policy "video read room members" on public.rival_videos
for select using (public.is_rival_room_member(room_id));

drop policy if exists "video insert room members" on public.rival_videos;
create policy "video insert room members" on public.rival_videos
for insert with check (user_id = auth.uid() and public.is_rival_room_member(room_id));

drop policy if exists "video update creator" on public.rival_videos;
create policy "video update creator" on public.rival_videos
for update using (user_id = auth.uid() and public.is_rival_room_member(room_id))
with check (user_id = auth.uid() and public.is_rival_room_member(room_id));

drop policy if exists "video delete creator" on public.rival_videos;
create policy "video delete creator" on public.rival_videos
for delete using (user_id = auth.uid() and public.is_rival_room_member(room_id));

drop policy if exists "completion read room members" on public.rival_video_completions;
create policy "completion read room members" on public.rival_video_completions
for select using (exists (
  select 1 from public.rival_videos v
  where v.id = video_id and public.is_rival_room_member(v.room_id)
));

drop policy if exists "completion insert self" on public.rival_video_completions;
create policy "completion insert self" on public.rival_video_completions
for insert with check (user_id = auth.uid() and exists (
  select 1 from public.rival_videos v
  where v.id = video_id and public.is_rival_room_member(v.room_id)
));

drop policy if exists "completion delete self" on public.rival_video_completions;
create policy "completion delete self" on public.rival_video_completions
for delete using (user_id = auth.uid());

do $$
begin
  alter publication supabase_realtime add table public.rival_videos;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.rival_video_completions;
exception when duplicate_object then null;
end $$;
