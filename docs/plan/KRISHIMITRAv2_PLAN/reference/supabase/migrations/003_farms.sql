-- 003: farms. Every module works on one selected farm.
create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  crop_type text not null check (crop_type in ('rubber','pepper','cardamom','coffee','tea','nutmeg','coconut')),
  area_ha numeric(8,2) not null check (area_ha > 0),
  district text not null,
  location_name text,
  latitude double precision check (latitude between 8.0 and 13.0),
  longitude double precision check (longitude between 74.5 and 77.6),
  altitude_m double precision check (altitude_m between 0 and 2700),
  soil_type text check (soil_type in ('laterite','loamy','clay','sandy')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists farms_user_id_idx on public.farms (user_id);
create index if not exists farms_district_idx on public.farms (district);

drop trigger if exists farms_set_updated_at on public.farms;
create trigger farms_set_updated_at before update on public.farms
  for each row execute function public.set_updated_at();
