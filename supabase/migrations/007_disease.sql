-- 007: disease catalogue (reference data) and per-farm disease reports
create table if not exists public.disease_catalog (
  id uuid primary key default gen_random_uuid(),
  crop_type text not null,                       -- plantation crops only
  disease_name text not null,
  class_key text not null unique,                -- exactly the model's class name: '<crop>__<disease>'
  symptoms text,
  treatment text,
  prevention text,
  is_healthy boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists disease_catalog_crop_idx on public.disease_catalog (crop_type);

create table if not exists public.disease_reports (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  disease_id uuid references public.disease_catalog(id) on delete set null,
  predicted_class text not null,
  confidence numeric(5,2) not null check (confidence between 0 and 100),     -- percent
  status text not null check (status in ('diagnosed', 'referred', 'reviewed')),
  top_predictions jsonb not null default '[]',
  image_path text,                               -- path inside the private bucket 'leaf-images'
  officer_id uuid references public.profiles(id) on delete set null,
  officer_disease_id uuid references public.disease_catalog(id) on delete set null,
  officer_notes text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists disease_reports_farm_created_idx on public.disease_reports (farm_id, created_at desc);
create index if not exists disease_reports_status_idx on public.disease_reports (status, created_at);
create index if not exists disease_reports_user_idx on public.disease_reports (user_id);
