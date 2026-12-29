-- Day 11: every user gets a profile row.
-- Run this in Supabase SQL Editor once.
--
-- Until now a profiles row was only created when a user saved Profile
-- Settings (or by the one-time Day 4 backfill), so most newer accounts had
-- no row: no saved username, and per-user columns like comments_seen_at
-- could not be written. This adds:
--   1. A trigger that creates a PRIVATE profile for every new signup.
--   2. A backfill that creates a PRIVATE profile for existing users without one.
-- Nobody's visibility changes: every row created here has is_public = false.
-- Users can rename themselves in Profile Settings as before (the upsert there
-- conflicts on user_id, so it updates the row this creates).

-- Picks a free username from the email prefix, the same normalization the
-- dashboard uses for its suggested username. Falls back to user_<id> when the
-- prefix is too short, and appends 2, 3, ... when the name is taken.
create or replace function public.generate_profile_username(p_email text, p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base text;
  v_candidate text;
  v_n int := 1;
begin
  v_base := regexp_replace(lower(split_part(coalesce(p_email, ''), '@', 1)), '[^a-z0-9_]', '', 'g');
  if length(v_base) < 3 then
    v_base := 'user_' || substr(replace(p_user_id::text, '-', ''), 1, 8);
  end if;
  v_base := left(v_base, 30);
  v_candidate := v_base;

  while exists (select 1 from public.profiles where lower(username) = v_candidate) loop
    v_n := v_n + 1;
    v_candidate := left(v_base, 30 - length(v_n::text)) || v_n::text;
  end loop;

  return v_candidate;
end;
$$;

revoke all on function public.generate_profile_username(text, uuid) from public;
revoke all on function public.generate_profile_username(text, uuid) from anon;
revoke all on function public.generate_profile_username(text, uuid) from authenticated;

-- Runs after a row is added to auth.users. It must never block a signup, so
-- a username race falls back to user_<id>, and any other error only warns.
create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    insert into public.profiles (user_id, username, is_public)
    values (new.id, public.generate_profile_username(new.email, new.id), false)
    on conflict (user_id) do nothing;
  exception
    when unique_violation then
      insert into public.profiles (user_id, username, is_public)
      values (new.id, 'user_' || substr(replace(new.id::text, '-', ''), 1, 12), false)
      on conflict (user_id) do nothing;
  end;
  return new;
exception
  when others then
    raise warning 'create_profile_for_new_user failed for %: %', new.id, sqlerrm;
    return new;
end;
$$;

revoke all on function public.create_profile_for_new_user() from public;
revoke all on function public.create_profile_for_new_user() from anon;
revoke all on function public.create_profile_for_new_user() from authenticated;

drop trigger if exists create_profile_on_signup on auth.users;
create trigger create_profile_on_signup
after insert on auth.users
for each row
execute function public.create_profile_for_new_user();

-- Backfill: one row at a time, oldest signup first, so earlier users get the
-- plain email-prefix name when two prefixes collide.
do $$
declare
  u record;
begin
  for u in
    select au.id, au.email
    from auth.users au
    left join public.profiles p on p.user_id = au.id
    where p.user_id is null
    order by au.created_at
  loop
    insert into public.profiles (user_id, username, is_public)
    values (u.id, public.generate_profile_username(u.email, u.id), false)
    on conflict (user_id) do nothing;
  end loop;
end;
$$;

-- Check: should return 0.
select count(*) as users_without_profile
from auth.users au
left join public.profiles p on p.user_id = au.id
where p.user_id is null;
