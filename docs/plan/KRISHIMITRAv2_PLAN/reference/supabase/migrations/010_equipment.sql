-- 010: equipment rental
create table if not exists public.equipment (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  type text not null check (type in ('sprayer','brush_cutter','tiller','tractor','pump','dryer','ladder','chainsaw','transport','other')),
  description text,
  district text not null,
  rate_per_day numeric(10,2) not null check (rate_per_day >= 0),
  status text not null default 'available' check (status in ('available', 'maintenance', 'retired')),
  created_at timestamptz not null default now()
);
create index if not exists equipment_owner_idx on public.equipment (owner_id);
create index if not exists equipment_browse_idx on public.equipment (status, district, type);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  renter_id uuid not null references public.profiles(id) on delete cascade,
  from_date date not null,
  to_date date not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled', 'completed')),
  priority_score integer not null default 10,
  total_cost numeric(12,2) not null default 0,
  note text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint bookings_dates_check check (to_date >= from_date),
  -- database-level guarantee: two APPROVED bookings of one equipment can never overlap
  constraint bookings_no_overlap exclude using gist (
    equipment_id with =,
    daterange(from_date, to_date, '[]') with &&
  ) where (status = 'approved')
);
create index if not exists bookings_equipment_status_idx on public.bookings (equipment_id, status);
create index if not exists bookings_renter_idx on public.bookings (renter_id, created_at desc);
