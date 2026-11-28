drop function if exists public.create_rival_room(text);

create function public.create_rival_room(room_title text default 'رقابت دونفره')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid;
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'ابتدا وارد حساب شو';
  end if;

  insert into public.rival_rooms(title, created_by)
  values (coalesce(nullif(trim(room_title), ''), 'رقابت دونفره'), auth.uid())
  returning id into target;

  insert into public.rival_room_members(room_id, user_id)
  values (target, auth.uid());

  select jsonb_build_object(
    'id', r.id,
    'invite_code', r.invite_code,
    'title', r.title
  )
  into result
  from public.rival_rooms r
  where r.id = target;

  return result;
end;
$$;

revoke all on function public.create_rival_room(text) from public;
grant execute on function public.create_rival_room(text) to authenticated;
