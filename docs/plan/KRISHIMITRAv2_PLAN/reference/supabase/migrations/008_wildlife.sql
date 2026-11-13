-- 008: cameras and wildlife events
create table if not exists public.cameras (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  stream_url text,                               -- RTSP/HTTP address used by the edge detector; may be null
  status text not null default 'active' check (status in ('active', 'inactive', 'offline')),
  api_key_hash text not null unique,             -- SHA-256 hex of the camera key; the key itself is never stored
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists cameras_farm_idx on public.cameras (farm_id);

create table if not exists public.wildlife_events (
  id uuid primary key default gen_random_uuid(),
  camera_id uuid not null references public.cameras(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete cascade,
  animal text not null check (animal in ('elephant', 'wild_boar', 'monkey', 'deer')),
  confidence numeric(4,3) not null check (confidence between 0 and 1),
  frames_confirmed integer not null default 1,
  image_path text,                               -- path inside the private bucket 'wildlife-snapshots'
  detected_at timestamptz not null default now(),
  acknowledged boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists wildlife_events_farm_detected_idx on public.wildlife_events (farm_id, detected_at desc);
create index if not exists wildlife_events_dedupe_idx on public.wildlife_events (camera_id, animal, detected_at desc);
