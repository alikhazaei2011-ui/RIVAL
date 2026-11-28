-- RIVAL online MVP schema. Run once in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.rival_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'بازیکن',
  created_at timestamptz not null default now()
);

create table if not exists public.rival_rooms (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(6),'hex'),1,8)),
  title text not null default 'رقابت دونفره',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.rival_room_members (
  room_id uuid not null references public.rival_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(room_id,user_id)
);

create table if not exists public.rival_activities (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rival_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null default 'سایر',
  points integer not null check(points between 1 and 100),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.is_rival_room_member(target_room uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.rival_room_members where room_id=target_room and user_id=auth.uid()); $$;

alter table public.rival_profiles enable row level security;
alter table public.rival_rooms enable row level security;
alter table public.rival_room_members enable row level security;
alter table public.rival_activities enable row level security;

create policy "profile read self or room mate" on public.rival_profiles for select using (id=auth.uid() or exists (
 select 1 from public.rival_room_members mine join public.rival_room_members theirs on mine.room_id=theirs.room_id where mine.user_id=auth.uid() and theirs.user_id=id));
create policy "profile insert self" on public.rival_profiles for insert with check(id=auth.uid());
create policy "profile update self" on public.rival_profiles for update using(id=auth.uid()) with check(id=auth.uid());
create policy "room read members" on public.rival_rooms for select using(public.is_rival_room_member(id));
create policy "room create authenticated" on public.rival_rooms for insert with check(auth.uid()=created_by);
create policy "room member read own rooms" on public.rival_room_members for select using(public.is_rival_room_member(room_id));
create policy "join room as self" on public.rival_room_members for insert with check(user_id=auth.uid() and (select count(*) from public.rival_room_members m where m.room_id=room_id)<2);
create policy "activity read room members" on public.rival_activities for select using(public.is_rival_room_member(room_id));
create policy "activity insert self" on public.rival_activities for insert with check(user_id=auth.uid() and public.is_rival_room_member(room_id));
create policy "activity update self" on public.rival_activities for update using(user_id=auth.uid() and public.is_rival_room_member(room_id)) with check(user_id=auth.uid());
create policy "activity delete self" on public.rival_activities for delete using(user_id=auth.uid() and public.is_rival_room_member(room_id));

-- Keep the membership cap safe under concurrent requests.
create or replace function public.join_rival_room(code text)
returns uuid language plpgsql security definer set search_path=public
as $$
declare target uuid; member_count integer;
begin
 if auth.uid() is null then raise exception 'ابتدا وارد حساب شو'; end if;
 select id into target from public.rival_rooms where invite_code=upper(trim(code));
 if target is null then raise exception 'کد دعوت پیدا نشد'; end if;
 perform pg_advisory_xact_lock(hashtext(target::text));
 select count(*) into member_count from public.rival_room_members where room_id=target;
 if exists(select 1 from public.rival_room_members where room_id=target and user_id=auth.uid()) then return target; end if;
 if member_count>=2 then raise exception 'ظرفیت این رقابت تکمیل است'; end if;
 insert into public.rival_room_members(room_id,user_id) values(target,auth.uid());
 return target;
end; $$;
revoke all on function public.join_rival_room(text) from public;
grant execute on function public.join_rival_room(text) to authenticated;

drop function if exists public.create_rival_room(text);
create function public.create_rival_room(room_title text default 'رقابت دونفره')
returns jsonb language plpgsql security definer set search_path=public
as $
declare
 target uuid;
 result jsonb;
begin
 if auth.uid() is null then raise exception 'ابتدا وارد حساب شو'; end if;

 insert into public.rival_rooms(title,created_by)
 values(coalesce(nullif(trim(room_title),''),'رقابت دونفره'),auth.uid())
 returning id into target;

 insert into public.rival_room_members(room_id,user_id)
 values(target,auth.uid());

 select jsonb_build_object('id',r.id,'invite_code',r.invite_code,'title',r.title)
 into result
 from public.rival_rooms r
 where r.id=target;

 return result;
end;
$;
revoke all on function public.create_rival_room(text) from public;
grant execute on function public.create_rival_room(text) to authenticated;

-- Enable realtime for shared activity updates.
alter publication supabase_realtime add table public.rival_activities;
