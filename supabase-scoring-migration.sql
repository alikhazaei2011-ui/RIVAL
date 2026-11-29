-- RIVAL phase 4: append-only score ledger.
-- Safe to run again; preserves existing activities, videos, and completions.
create table if not exists public.rival_score_ledger (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rival_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  source_type text not null check (source_type in ('activity','video')),
  source_id uuid not null,
  points integer not null,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint rival_score_ledger_source_user_unique unique (source_type, source_id, user_id)
);

create index if not exists rival_score_ledger_room_user_created_idx
  on public.rival_score_ledger(room_id,user_id,created_at desc);

alter table public.rival_score_ledger enable row level security;
drop policy if exists "score ledger read room members" on public.rival_score_ledger;
create policy "score ledger read room members" on public.rival_score_ledger
for select using (public.is_rival_room_member(room_id));
-- Deliberately no client insert/update/delete policies: ledger entries are trigger-owned.

create or replace function public.rival_award_activity_points()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  if old.completed_at is null and new.completed_at is not null then
    insert into public.rival_score_ledger(room_id,user_id,source_type,source_id,points,reason,created_at)
    values(new.room_id,new.user_id,'activity',new.id,new.points,'تکمیل فعالیت: '||new.title,new.completed_at)
    on conflict (source_type,source_id,user_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists rival_activity_award_points on public.rival_activities;
create trigger rival_activity_award_points
after update of completed_at on public.rival_activities
for each row execute function public.rival_award_activity_points();

create or replace function public.rival_award_video_points()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v public.rival_videos%rowtype;
begin
  select * into v from public.rival_videos where id=new.video_id;
  if not found then raise exception 'ویدئو پیدا نشد'; end if;
  insert into public.rival_score_ledger(room_id,user_id,source_type,source_id,points,reason,created_at)
  values(v.room_id,new.user_id,'video',new.video_id,v.points,'تماشای ویدئو: '||v.title,new.completed_at)
  on conflict (source_type,source_id,user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists rival_video_award_points on public.rival_video_completions;
create trigger rival_video_award_points
after insert on public.rival_video_completions
for each row execute function public.rival_award_video_points();

-- Backfill prior completions without duplicating any future awards.
insert into public.rival_score_ledger(room_id,user_id,source_type,source_id,points,reason,created_at)
select a.room_id,a.user_id,'activity',a.id,a.points,'تکمیل فعالیت: '||a.title,a.completed_at
from public.rival_activities a where a.completed_at is not null
on conflict (source_type,source_id,user_id) do nothing;

insert into public.rival_score_ledger(room_id,user_id,source_type,source_id,points,reason,created_at)
select v.room_id,c.user_id,'video',v.id,v.points,'تماشای ویدئو: '||v.title,c.completed_at
from public.rival_video_completions c join public.rival_videos v on v.id=c.video_id
on conflict (source_type,source_id,user_id) do nothing;

do $$
begin
  alter publication supabase_realtime add table public.rival_score_ledger;
exception when duplicate_object then null;
end $$;
