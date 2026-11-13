-- 006: weather cache and weather alerts
create table if not exists public.weather_cache (
  cache_key text primary key,                    -- '<lat rounded to 2 dp>,<lon rounded to 2 dp>'
  provider text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

create table if not exists public.weather_alerts (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  risk_level text not null check (risk_level in ('low', 'moderate', 'high', 'severe')),
  alert_type text not null check (alert_type in ('heavy_rain', 'flood', 'heat', 'wind', 'dry_spell')),
  message text not null,
  valid_for date not null,
  dedupe_key text not null unique,               -- '<farm_id>:<alert_type>:<valid_for>'
  issued_at timestamptz not null default now()
);
create index if not exists weather_alerts_farm_issued_idx on public.weather_alerts (farm_id, issued_at desc);
