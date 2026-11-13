-- 002: profiles (the deck's "users" table). One row per auth.users row.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade
);

alter table public.profiles
  add column if not exists name text,
  add column if not exists region text,                         -- free-text place chosen at sign-up
  add column if not exists district text,                       -- one of the 14 Kerala districts
  add column if not exists phone text,
  add column if not exists role text not null default 'farmer',
  add column if not exists farmer_category text,                -- marginal | small | other
  add column if not exists expertise text,                      -- officers / cooperatives: what they can help with
  add column if not exists expertise_embedding double precision[],
  add column if not exists ntfy_topic text,
  add column if not exists expo_push_token text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_role_check') then
    alter table public.profiles add constraint profiles_role_check
      check (role in ('farmer', 'officer', 'cooperative', 'admin'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_farmer_category_check') then
    alter table public.profiles add constraint profiles_farmer_category_check
      check (farmer_category is null or farmer_category in ('marginal', 'small', 'other'));
  end if;
end $$;

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_district_idx on public.profiles (district);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Role helpers used by RLS policies. SECURITY DEFINER so that they can read profiles
-- without causing a recursive policy check.
create or replace function public.user_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('officer', 'admin') from public.profiles where id = auth.uid()), false)
$$;

-- Create the profile row when a user signs up. name and region come from the sign-up form
-- (frontend/src/pages/LandingPage.jsx sends them as auth metadata). Role is ALWAYS 'farmer' here.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_region text := new.raw_user_meta_data ->> 'region';
begin
  insert into public.profiles (id, name, region, district, role)
  values (
    new.id,
    new.raw_user_meta_data ->> 'name',
    v_region,
    case when v_region in ('Thiruvananthapuram','Kollam','Pathanamthitta','Alappuzha','Kottayam','Idukki','Ernakulam',
                           'Thrissur','Palakkad','Malappuram','Kozhikode','Wayanad','Kannur','Kasaragod')
         then v_region end,
    'farmer'
  )
  on conflict (id) do update
    set name = coalesce(public.profiles.name, excluded.name),
        region = coalesce(public.profiles.region, excluded.region),
        district = coalesce(public.profiles.district, excluded.district);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill users that signed up before this migration.
insert into public.profiles (id, name, region)
select u.id, u.raw_user_meta_data ->> 'name', u.raw_user_meta_data ->> 'region'
from auth.users u
on conflict (id) do nothing;
