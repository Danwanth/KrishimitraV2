-- 005: advisories produced by the rule engine, kept as per-farm history
create table if not exists public.advisories (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  type text not null check (type in ('crop_care', 'weather', 'disease')),
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  message text not null,
  rule_id text,
  dedupe_key text not null unique,               -- '<farm_id>:<rule_id>:<YYYY-MM-DD>'
  created_at timestamptz not null default now()
);
create index if not exists advisories_farm_created_idx on public.advisories (farm_id, created_at desc);
