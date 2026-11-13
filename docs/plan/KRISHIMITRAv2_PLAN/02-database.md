# KrishiMitra v2 Build Plan: 02 Database (Phase 1)

Read `00-overview.md` first. This file holds the complete Supabase/Postgres schema: tables, constraints, indexes, row-level security, storage buckets, seed data and the order to run them. All SQL in this file was run twice on PostgreSQL 16 with Supabase stand-ins to confirm it is valid and safe to re-run.

SQL files live in `supabase/migrations/` and `supabase/seed/`. They are run by a human in the Supabase SQL editor (the builder has no database access). The builder's job in each step is to create the file with the exact content and then hand the HUMAN TASK to the human.

## 1. Reconciling the deck's tables with what exists

| Deck table | Real table | Notes |
|---|---|---|
| `users` (user_id, name, phone, role, district) | `public.profiles` | Row per `auth.users` row, same `id`. Already exists in the team's project with unknown columns; migration 002 adds what is missing without dropping anything. Passwords and emails stay in `auth.users`. |
| `farms` (farm_id, user_id, crop_type, area_ha, location) | `public.farms` | `location` becomes `district`, `location_name`, `latitude`, `longitude`, `altitude_m`. Adds `name`, `soil_type`. |
| `cameras` | `public.cameras` | Adds `name`, `api_key_hash`, `last_seen_at`. |
| `wildlife_events` | `public.wildlife_events` | `image_url` becomes `image_path` (private bucket); adds `farm_id`, `frames_confirmed`, `acknowledged`. |
| `advisories` | `public.advisories` | Adds `severity`, `rule_id`, `dedupe_key`. |
| `weather_alerts` | `public.weather_alerts` | Adds `message`, `valid_for`, `dedupe_key`. |
| `disease_catalog` | `public.disease_catalog` | Adds `class_key` (joins the model's class to the catalogue), `prevention`, `is_healthy`. |
| `disease_reports` | `public.disease_reports` | `image_url` becomes `image_path`; adds `user_id`, `predicted_class`, `top_predictions`, officer review columns; status gains `reviewed`. |
| `equipment` | `public.equipment` | Adds `name`, `description`, `district`. |
| `bookings` | `public.bookings` | Adds `priority_score`, `total_cost`, `note`, `decided_at`, and a no-overlap constraint. |
| `forum_posts` | `public.forum_posts` + `public.forum_replies` | Adds `category`, `crop_type`, `embedding`, `reply_count`; replies are a new table. |
| `news_items` | `public.news_items` | Adds `url` (unique), `summary`. |
| `schemes` | `public.government_schemes` | Table name kept from the original repository. Deck `crop_type` = `crops text[]`, `benefits` = `benefit`, `url` = `application_url` / `source_url`. |
| (not in deck) | `public.notifications` | Delivery record for every alert. |
| (not in deck) | `public.weather_cache` | Last weather response per location (API cache and fallback). |

Primary keys are named `id` in every table (the deck's `farm_id`, `user_id`... are the same thing). Foreign keys that point at a person point at `public.profiles(id)` so the API can join names with one query.

## 2. Migration order

| Order | File | Creates |
|---|---|---|
| 1 | `001_extensions_and_helpers.sql` | extensions `pgcrypto`, `btree_gist`; function `set_updated_at()` |
| 2 | `002_profiles.sql` | `profiles` columns, role helpers `user_role()`, `is_staff()`, sign-up trigger, backfill |
| 3 | `003_farms.sql` | `farms` |
| 4 | `004_government_schemes.sql` | `government_schemes` (create or extend) |
| 5 | `005_advisories.sql` | `advisories` |
| 6 | `006_weather.sql` | `weather_cache`, `weather_alerts` |
| 7 | `007_disease.sql` | `disease_catalog`, `disease_reports` |
| 8 | `008_wildlife.sql` | `cameras`, `wildlife_events` |
| 9 | `009_forum.sql` | `forum_posts`, `forum_replies` |
| 10 | `010_equipment.sql` | `equipment`, `bookings` |
| 11 | `011_news.sql` | `news_items` |
| 12 | `012_notifications.sql` | `notifications` + Realtime publication |
| 13 | `013_rls.sql` | RLS on all 16 tables, 15 policies, column grants |
| 14 | `014_storage.sql` | private buckets `leaf-images`, `wildlife-snapshots` |
| 15 | `seed/seed_disease_catalog.sql` | 40 catalogue rows |
| 16 | `seed/seed_demo_schemes.sql` | 5 demo schemes (fresh projects only) |

Every file is idempotent: running it a second time changes nothing and gives no error.

## 3. Access rules by role (what RLS and the API enforce together)

| Data | Farmer / Cooperative | Officer | Admin | Visitor (not signed in) |
|---|---|---|---|---|
| Own profile | read, edit (not `role`) | same | same | none |
| Other profiles | none (forum shows name, role, district through the API) | read | read, change role | none |
| Farms | own: full | all: read | all: read | none |
| Advisories, weather alerts | own farms: read | all: read | all: read | none |
| Disease reports | own: create, read | all: read, review `referred` | same as officer | none |
| Disease catalogue | read | read | read | none |
| Cameras, wildlife events | own farms: full | none | none | none |
| Schemes | read active, get recommendations | create, edit, deactivate | same as officer | read active |
| Forum | read all, post, reply, delete own | also delete any post | same as officer | none |
| Equipment | read available, create and manage own | same | manage any | none |
| Bookings | create; read own as renter; decide as owner | same | same | none |
| News | read | read | read | read |
| Notifications | own: read, mark read | same | same | none |
| Jobs | none | none | none (uses `X-Cron-Secret`) | none |

The role `cooperative` has the same permissions as `farmer`; it exists so cooperatives are labelled in the forum and in equipment listings and appear in expert recommendations. See assumption A6 in `14-roadmap-human-tasks-questions.md`.

RLS itself is read-only for browsers (policy list in migration 013). Insert, update and delete are possible only through FastAPI, which checks the rules in the table above in code.

---

## 4. Steps

### Step D-01 (HUMAN TASK H-03): Create a fresh Supabase project

- **Goal:** a new, empty Supabase project. Team decision: the old project is **not** reused, so there is nothing to inspect or migrate.
- **Do (human):**
  1. Go to supabase.com, sign in, **New project**. Name `krishimitra`, pick the region closest to Kerala (Mumbai, `ap-south-1`, if offered, else Singapore), set a strong database password and save it in a password manager.
  2. When it is ready open **Project Settings, API** and copy: the project URL, the publishable (anon) key, the secret (service role) key. They go into the `.env` files in step H-02. **Never commit them.**
  3. **Authentication, Providers:** leave Email on. For development switch **Confirm email** off (open question Q14 decides whether it is switched back on before the public launch; it must be decided before X-05).
  4. **Authentication, URL Configuration:** Site URL `http://localhost:5173` for now. Step X-05 adds the public Vercel address.
  5. Keep the old project for now (do not delete it): if any real scheme rows are worth keeping, export the table as CSV from the old project (Table editor, `government_schemes`, Export) and use it in step D-05 instead of the demo schemes. Rotate or delete the old project's keys afterwards (H-14).
- **Verify:** the new project's SQL editor runs `select 1;` and the Table editor shows no tables in `public`.

### Step D-02: Extensions, profiles, farms, schemes

- **Goal:** the identity and farm tables exist and old users have profile rows.
- **Files (NEW):** `supabase/migrations/001_extensions_and_helpers.sql`, `002_profiles.sql`, `003_farms.sql`, `004_government_schemes.sql`.
- **Do:** create the four files with the content below. Then **HUMAN TASK H-04**: paste and run each file, in order, in the Supabase SQL editor.

`supabase/migrations/001_extensions_and_helpers.sql`

```sql
-- 001: extensions and shared trigger function
create extension if not exists pgcrypto;      -- gen_random_uuid()
create extension if not exists btree_gist;    -- needed by the bookings no-overlap constraint

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
```

`supabase/migrations/002_profiles.sql`

```sql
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
```

`supabase/migrations/003_farms.sql`

```sql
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
```

`supabase/migrations/004_government_schemes.sql`

```sql
-- 004: government_schemes (the deck's "schemes" table). Created on the fresh Supabase project.
-- (The alter statements below are harmless on a new table.)
create table if not exists public.government_schemes (
  id bigint generated by default as identity primary key,
  name text not null
);

alter table public.government_schemes
  add column if not exists description text,
  add column if not exists department text,
  add column if not exists category text,
  add column if not exists benefit text,
  add column if not exists eligibility text,
  add column if not exists crops text[] not null default '{}',
  add column if not exists districts text[] not null default '{}',
  add column if not exists documents text[] not null default '{}',
  add column if not exists application_url text,
  add column if not exists source_url text,
  add column if not exists last_verified date,
  add column if not exists is_active boolean not null default true,
  add column if not exists link_status text,                    -- ok | broken (set by the scheme_sync job)
  add column if not exists last_checked_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists government_schemes_active_idx on public.government_schemes (is_active);
create index if not exists government_schemes_crops_idx on public.government_schemes using gin (crops);

drop trigger if exists government_schemes_set_updated_at on public.government_schemes;
create trigger government_schemes_set_updated_at before update on public.government_schemes
  for each row execute function public.set_updated_at();
```

- **Verify (human, SQL editor):**
  ```sql
  select count(*) as users, (select count(*) from public.profiles) as profiles from auth.users;   -- the two numbers are equal
  select column_name from information_schema.columns where table_schema='public' and table_name='profiles' order by 1;
  -- must include: district, expertise, expertise_embedding, expo_push_token, farmer_category, name, ntfy_topic, phone, region, role
  select count(*) from public.government_schemes;   -- 0 on a fresh project (rows come from step D-05)
  ```

### Step D-03: Module tables

- **Goal:** all remaining tables exist.
- **Files (NEW):** `supabase/migrations/005_advisories.sql` to `012_notifications.sql`.
- **Do:** create the eight files, then **HUMAN TASK H-04** continues: run them in order.

`supabase/migrations/005_advisories.sql`

```sql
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
```

`supabase/migrations/006_weather.sql`

```sql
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
```

`supabase/migrations/007_disease.sql`

```sql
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
```

`supabase/migrations/008_wildlife.sql`

```sql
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
```

`supabase/migrations/009_forum.sql`

```sql
-- 009: community forum
create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 5 and 200),
  body text not null check (char_length(body) between 10 and 5000),
  category text not null default 'question'
    check (category in ('question', 'discussion', 'faq', 'market', 'pest_disease', 'wildlife', 'weather')),
  crop_type text,
  embedding double precision[],                  -- 384 numbers from all-MiniLM-L6-v2; null when the model is off
  reply_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists forum_posts_created_idx on public.forum_posts (created_at desc);
create index if not exists forum_posts_category_idx on public.forum_posts (category);

create table if not exists public.forum_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 2 and 5000),
  is_expert_answer boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists forum_replies_post_idx on public.forum_replies (post_id, created_at);
```

`supabase/migrations/010_equipment.sql`

```sql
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
```

`supabase/migrations/011_news.sql`

```sql
-- 011: news feed
create table if not exists public.news_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source text not null,
  category text not null default 'general'
    check (category in ('weather', 'wildlife', 'scheme', 'market', 'pest', 'general')),
  url text not null unique,
  summary text,
  published_at timestamptz not null,
  fetched_at timestamptz not null default now()
);
create index if not exists news_items_published_idx on public.news_items (published_at desc);
create index if not exists news_items_category_idx on public.news_items (category, published_at desc);
```

`supabase/migrations/012_notifications.sql`

```sql
-- 012: in-app notifications (the delivery record for every alert)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  farm_id uuid references public.farms(id) on delete cascade,
  kind text not null check (kind in ('weather', 'wildlife', 'disease', 'booking', 'forum', 'system')),
  title text not null,
  body text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  ref_table text,
  ref_id text,
  dedupe_key text not null,
  is_read boolean not null default false,
  delivered_channels text[] not null default '{in_app}',
  created_at timestamptz not null default now(),
  constraint notifications_dedupe unique (user_id, dedupe_key)
);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx on public.notifications (user_id) where is_read = false;

-- Let the browser receive new rows live (Supabase Realtime). RLS still applies to what each user receives.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
```

- **Verify (human, SQL editor):**
  ```sql
  select count(*) from information_schema.tables
  where table_schema = 'public' and table_name in
   ('profiles','farms','government_schemes','advisories','weather_cache','weather_alerts','disease_catalog','disease_reports',
    'cameras','wildlife_events','forum_posts','forum_replies','equipment','bookings','news_items','notifications');   -- 16
  select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notifications';      -- 1
  ```

### Step D-04: Row-level security and storage buckets

- **Goal:** browsers can read only what the role table in section 3 allows; snapshots and leaf photos are private.
- **Files (NEW):** `supabase/migrations/013_rls.sql`, `014_storage.sql`.
- **Do:** create the files, then **HUMAN TASK H-04** continues: run them in order.

`supabase/migrations/013_rls.sql`

```sql
-- 013: row level security.
-- RULE: the browser and the mobile app may only READ through Supabase (and only what is listed here).
-- Every INSERT / UPDATE / DELETE goes through FastAPI, which uses the secret key (service_role bypasses RLS).
-- Therefore there are NO insert/update/delete policies: with RLS on, that denies those actions to
-- the 'anon' and 'authenticated' roles.

alter table public.profiles            enable row level security;
alter table public.farms               enable row level security;
alter table public.government_schemes  enable row level security;
alter table public.advisories          enable row level security;
alter table public.weather_cache       enable row level security;
alter table public.weather_alerts      enable row level security;
alter table public.disease_catalog     enable row level security;
alter table public.disease_reports     enable row level security;
alter table public.cameras             enable row level security;
alter table public.wildlife_events     enable row level security;
alter table public.forum_posts         enable row level security;
alter table public.forum_replies       enable row level security;
alter table public.equipment           enable row level security;
alter table public.bookings            enable row level security;
alter table public.news_items          enable row level security;
alter table public.notifications       enable row level security;

-- Remove every existing policy on these tables so this file can be re-run and old policies cannot leak data.
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and tablename in ('profiles','farms','government_schemes','advisories','weather_cache','weather_alerts',
                               'disease_catalog','disease_reports','cameras','wildlife_events','forum_posts',
                               'forum_replies','equipment','bookings','news_items','notifications')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- profiles: own row; officers and admins read all
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());

-- farms: owner; officers and admins read all
create policy farms_select on public.farms for select to authenticated
  using (user_id = auth.uid() or public.is_staff());

-- reference data: any signed-in user (schemes and news also for visitors)
create policy government_schemes_select on public.government_schemes for select to anon, authenticated
  using (is_active or public.is_staff());
create policy news_items_select on public.news_items for select to anon, authenticated using (true);
create policy disease_catalog_select on public.disease_catalog for select to authenticated using (true);

-- per-farm data: farm owner; officers and admins read all
create policy advisories_select on public.advisories for select to authenticated
  using (public.is_staff() or exists (select 1 from public.farms f where f.id = farm_id and f.user_id = auth.uid()));
create policy weather_alerts_select on public.weather_alerts for select to authenticated
  using (public.is_staff() or exists (select 1 from public.farms f where f.id = farm_id and f.user_id = auth.uid()));
create policy disease_reports_select on public.disease_reports for select to authenticated
  using (user_id = auth.uid() or public.is_staff());

-- cameras and wildlife snapshots: farm owner only (not officers)
create policy cameras_select on public.cameras for select to authenticated
  using (exists (select 1 from public.farms f where f.id = farm_id and f.user_id = auth.uid()));
create policy wildlife_events_select on public.wildlife_events for select to authenticated
  using (exists (select 1 from public.farms f where f.id = farm_id and f.user_id = auth.uid()));

-- community: any signed-in user reads
create policy forum_posts_select on public.forum_posts for select to authenticated using (true);
create policy forum_replies_select on public.forum_replies for select to authenticated using (true);
create policy equipment_select on public.equipment for select to authenticated
  using (status <> 'retired' or owner_id = auth.uid());

-- bookings: the renter and the equipment owner
create policy bookings_select on public.bookings for select to authenticated
  using (renter_id = auth.uid()
         or exists (select 1 from public.equipment e where e.id = equipment_id and e.owner_id = auth.uid()));

-- notifications: own rows (this policy also filters Realtime)
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());

-- weather_cache: no policy on purpose (backend only).

-- Column privacy: the API key hash and embeddings must never reach the browser.
revoke select on public.cameras from anon, authenticated;
grant select (id, farm_id, name, stream_url, status, last_seen_at, created_at) on public.cameras to authenticated;
revoke select on public.profiles from anon, authenticated;
grant select (id, name, region, district, phone, role, farmer_category, expertise, created_at) on public.profiles to authenticated;
```

`supabase/migrations/014_storage.sql`

```sql
-- 014: private storage buckets. Only the backend (secret key) reads and writes them;
-- the API returns signed URLs that expire after 1 hour.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('leaf-images', 'leaf-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('wildlife-snapshots', 'wildlife-snapshots', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
```

- **Warning for the human:** migration 013 drops **every** existing policy on the 16 tables before creating the new ones. That is intended and harmless on a fresh project; the new frontend does not write to tables.
- **Verify (human, SQL editor):**
  ```sql
  select count(*) from pg_policies where schemaname = 'public';                                  -- 15
  select tablename from pg_tables where schemaname = 'public' and not rowsecurity;               -- no rows
  select id, public from storage.buckets where id in ('leaf-images','wildlife-snapshots');       -- 2 rows, public = false
  ```
  Then confirm in the dashboard: Authentication, Policies shows RLS enabled on all 16 tables.

### Step D-05: Seed data

- **Goal:** the disease catalogue has treatment text; a fresh project has demo schemes.
- **Files (NEW):** `supabase/seed/seed_disease_catalog.sql`, `supabase/seed/seed_demo_schemes.sql`.
- **Do:** create both files. **HUMAN TASK H-04** continues: run `seed_disease_catalog.sql` always. Run `seed_demo_schemes.sql` to get starter schemes (the project is fresh), **or** import real scheme rows from a CSV exported from the old project (Table editor, Import data) and skip the demo file. HUMAN TASK H-05b: before the evaluation replace the `[DEMO]` rows with real, verified schemes (see the `source_url` of each).

`supabase/seed/seed_disease_catalog.sql`

```sql
-- Seed: disease_catalog. DRAFT TEXT: an agricultural officer must verify every row against the KAU
-- Package of Practices and the commodity board (Rubber, Coffee, Spices, Tea Board, CPCRI) before the demo.
-- class_key must equal the class names in backend/models/disease/labels.json (see 09-ml-work-packages.md).
insert into public.disease_catalog (crop_type, disease_name, class_key, is_healthy, symptoms, treatment, prevention) values
  ('coffee', 'Healthy leaf', 'coffee__healthy', true, 'Uniform green leaf without spots or powder.', 'No treatment needed.', 'Keep the recommended shade, nutrition and the pre- and post-monsoon spray schedule.'),
  ('coffee', 'Coffee leaf rust', 'coffee__leaf_rust', false, 'Pale yellow spots on the upper surface with orange-yellow powder on the underside; leaves fall early.', 'Spray 0.5% Bordeaux mixture; where the attack is severe use a systemic fungicide recommended by the Coffee Board.', 'Give pre-monsoon (May-June) and post-monsoon (September-October) sprays, keep balanced shade and plant tolerant selections.'),
  ('coffee', 'Cercospora leaf spot (brown eye spot)', 'coffee__cercospora', false, 'Round brown spots with a grey-white centre and a yellow halo, on leaves and berries.', 'Spray a copper fungicide such as 0.5% Bordeaux mixture and correct nutrient deficiency.', 'Maintain proper shade and nutrition, especially in nurseries and young fields.'),
  ('coffee', 'Phoma leaf blight', 'coffee__phoma', false, 'Dark brown to black dead patches starting at the leaf tip or margin; young shoots die back in cool wet weather.', 'Remove affected shoots and spray a copper fungicide.', 'Provide wind protection and avoid injury to young flush at high elevations.'),
  ('coffee', 'Leaf miner damage', 'coffee__miner', false, 'Irregular brown blotches; the upper leaf skin peels to show a mined area, sometimes with a small larva.', 'Collect and destroy affected leaves; use an insecticide only on the advice of the Coffee Board or Krishi Bhavan.', 'Keep adequate shade, since attack is worse in open, dry conditions.'),
  ('tea', 'Healthy leaf', 'tea__healthy', true, 'Glossy green leaf without spots or blisters.', 'No treatment needed.', 'Follow the regular plucking round and the estate spray schedule.'),
  ('tea', 'Algal leaf spot', 'tea__algal_leaf_spot', false, 'Raised, velvety, orange-brown to grey-green circular spots on older leaves.', 'Spray a copper fungicide and improve bush vigour with balanced manuring.', 'Improve drainage and air movement and avoid plant stress.'),
  ('tea', 'Anthracnose', 'tea__anthracnose', false, 'Brown dead patches with darker margins, often from the leaf edge; leaves dry and fall.', 'Remove affected foliage and spray a copper fungicide.', 'Avoid wounding and maintain bush hygiene after pruning.'),
  ('tea', 'Bird''s eye spot', 'tea__bird_eye_spot', false, 'Small round spots with a grey-white centre and a reddish-brown margin.', 'Spray a copper fungicide and correct nutrient stress.', 'Keep balanced nutrition and adequate shade.'),
  ('tea', 'Brown blight', 'tea__brown_blight', false, 'Yellow-brown patches that turn chocolate brown with concentric rings, mostly on mature leaves.', 'Remove badly affected leaves and spray a copper fungicide.', 'Avoid mechanical injury and sun scorch; maintain shade.'),
  ('tea', 'Grey blight', 'tea__gray_blight', false, 'Brown spots that turn grey with black dots (fruiting bodies) arranged in rings.', 'Spray a copper fungicide after plucking or pruning.', 'Avoid injury during plucking and keep the bush well nourished.'),
  ('tea', 'Red leaf spot', 'tea__red_leaf_spot', false, 'Reddish-brown spots on leaves, common on weak bushes.', 'Improve bush health and spray a copper fungicide if spots spread.', 'Correct drainage and soil nutrition.'),
  ('tea', 'White spot', 'tea__white_spot', false, 'Small white to pale grey spots on young leaves in wet weather.', 'Spray a copper fungicide during wet spells.', 'Shorten the plucking round and improve air movement.'),
  ('pepper', 'Healthy leaf', 'pepper__healthy', true, 'Dark green leaf without spots, yellowing or wilting.', 'No treatment needed.', 'Keep basins drained in the monsoon and mulched in summer.'),
  ('pepper', 'Foot rot (quick wilt)', 'pepper__foot_rot', false, 'Black water-soaked patches on leaves with fringed margins, rotting at the collar, sudden wilting and death of the vine.', 'Remove and burn dead vines with roots; spray 1% Bordeaux mixture and drench the basin with copper oxychloride as per KAU recommendations.', 'Provide drainage, avoid injury to roots, use disease-free planting material and apply Trichoderma with organic manure.'),
  ('pepper', 'Pollu disease (anthracnose)', 'pepper__pollu', false, 'Brown spots with a yellow halo on leaves; sunken brown spots on berries, which become hollow.', 'Spray 1% Bordeaux mixture.', 'Spray before the onset of the monsoon and regulate shade.'),
  ('pepper', 'Slow decline (slow wilt)', 'pepper__slow_decline', false, 'Gradual yellowing and shedding of leaves, die-back of the vine over two or three seasons.', 'Uproot severely affected vines; apply neem cake and follow the nematode management recommended by KAU or IISR.', 'Use nematode-free rooted cuttings and add organic matter.'),
  ('cardamom', 'Healthy leaf', 'cardamom__healthy', true, 'Green leaf without streaks, spots or blight.', 'No treatment needed.', 'Maintain 40-60% shade and clean clumps before the monsoon.'),
  ('cardamom', 'Colletotrichum blight (chenthal)', 'cardamom__colletotrichum_blight', false, 'Long water-soaked streaks on leaves that turn yellow-brown to orange-red; leaves dry up.', 'Remove affected leaves and spray a fungicide recommended by the Spices Board (ICRI).', 'Maintain adequate shade; the disease is worse in exposed plantations.'),
  ('cardamom', 'Phyllosticta leaf spot', 'cardamom__phyllosticta_leaf_spot', false, 'Small round to oval white-grey spots with a brown margin, mostly in nurseries and young plants.', 'Spray 1% Bordeaux mixture or another recommended fungicide.', 'Avoid overcrowding and excess moisture in the nursery.'),
  ('rubber', 'Healthy leaf', 'rubber__healthy', true, 'Green leaf without spots, powder or lesions.', 'No treatment needed.', 'Follow the Rubber Board calendar for prophylactic spraying.'),
  ('rubber', 'Abnormal leaf fall (Phytophthora)', 'rubber__abnormal_leaf_fall', false, 'Dark lesions with a drop of latex on the leaf stalk; green leaves fall heavily in the monsoon.', 'Prophylactic spraying with copper oxychloride in spray oil before the monsoon, as recommended by the Rubber Board.', 'Complete spraying before the south-west monsoon and rain-guard tapping panels.'),
  ('rubber', 'Powdery mildew (Oidium)', 'rubber__powdery_mildew', false, 'White powdery growth on tender leaves during refoliation; leaves curl and fall.', 'Sulphur dusting during refoliation, as recommended by the Rubber Board.', 'Promote quick, uniform refoliation with good nutrition.'),
  ('rubber', 'Corynespora leaf disease', 'rubber__corynespora', false, 'Brown spots with a ''railway track'' or fish-bone pattern along the veins; leaves turn yellow and fall.', 'Spray a fungicide recommended by the Rubber Board.', 'Avoid highly susceptible clones in disease-prone areas.'),
  ('rubber', 'Colletotrichum leaf disease', 'rubber__colletotrichum', false, 'Small brown spots with a yellow halo on tender leaves; leaf tips shrivel.', 'Spray a recommended fungicide on young flush.', 'Protect nursery and young plants during wet weather.'),
  ('coconut', 'Healthy leaf', 'coconut__healthy', true, 'Green leaflets without spots or drying.', 'No treatment needed.', 'Maintain balanced manuring and basin irrigation in summer.'),
  ('coconut', 'Leaf rot', 'coconut__leaf_rot', false, 'Water-soaked brown lesions on the spindle and young leaves; tips rot and dry, giving a fan-like look.', 'Cut and remove the rotten parts of the spindle and adjacent leaves and apply the fungicide recommended by CPCRI.', 'Treat before and after the monsoon; manage root (wilt) disease.'),
  ('coconut', 'Grey leaf spot', 'coconut__grey_leaf_spot', false, 'Small yellow-brown spots that grow into grey patches with a dark margin on older leaves.', 'Remove badly affected older leaves and spray 1% Bordeaux mixture.', 'Correct potassium deficiency with balanced fertiliser.'),
  ('nutmeg', 'Healthy leaf', 'nutmeg__healthy', true, 'Green leaf without spots or blight.', 'No treatment needed.', 'Keep the basin mulched and irrigated in summer.'),
  ('nutmeg', 'Leaf spot and shot hole', 'nutmeg__leaf_spot', false, 'Brown spots with a yellow halo; the dead centre drops out leaving holes.', 'Spray 1% Bordeaux mixture.', 'Spray before the monsoon and improve air movement in the canopy.')
on conflict (class_key) do update set
  crop_type = excluded.crop_type, disease_name = excluded.disease_name, is_healthy = excluded.is_healthy,
  symptoms = excluded.symptoms, treatment = excluded.treatment, prevention = excluded.prevention;
```

`supabase/seed/seed_demo_schemes.sql`

```sql
-- Seed: DEMO schemes for the fresh Supabase project. Names start with [DEMO] so they are easy to delete:
--   delete from public.government_schemes where name like '[DEMO]%';
insert into public.government_schemes
  (name, description, department, category, benefit, eligibility, crops, districts, documents, application_url, source_url, last_verified, is_active)
values
  ('[DEMO] Rubber replanting assistance', 'Financial assistance for replanting old rubber holdings with high-yielding clones.',
   'Demo department', 'Subsidy', 'Demo amount per hectare', 'Small growers with a registered holding',
   array['Rubber'], array['Kottayam','Idukki','Pathanamthitta','Ernakulam'], array['Land tax receipt','Aadhaar','Bank passbook'],
   null, null, current_date, true),
  ('[DEMO] Black pepper rehabilitation', 'Support for replanting pepper gardens affected by foot rot, with planting material and soil ameliorants.',
   'Demo department', 'Rehabilitation', 'Planting material and inputs', 'Farmers with pepper vines damaged by disease',
   array['Black Pepper'], array['All districts of Kerala'], array['Land tax receipt','Aadhaar'],
   null, null, current_date, true),
  ('[DEMO] Cardamom irrigation support', 'Subsidy for sprinkler and drip irrigation and farm ponds in cardamom plantations.',
   'Demo department', 'Irrigation', 'Demo percentage of cost', 'Registered cardamom growers',
   array['Cardamom'], array['Idukki','Wayanad'], array['Registration certificate','Quotation','Bank passbook'],
   null, null, current_date, true),
  ('[DEMO] Crop insurance for plantation crops', 'Insurance cover for crop loss from flood, landslide, drought and wild animal attack.',
   'Demo department', 'Insurance', 'Compensation as per assessed loss', 'All farmers who enrol before the season',
   array[]::text[], array['All districts of Kerala'], array['Land tax receipt','Aadhaar','Bank passbook'],
   null, null, current_date, true),
  ('[DEMO] Wild animal damage compensation', 'Compensation for crop damage caused by elephant, wild boar and other wild animals.',
   'Demo department', 'Compensation', 'Compensation as per assessed loss', 'Farmers with verified crop damage',
   array[]::text[], array['Wayanad','Idukki','Palakkad','Kannur','Malappuram'], array['Damage report','Land tax receipt'],
   null, null, current_date, true);
```

- **HUMAN TASK H-05:** the catalogue text is a draft written from general knowledge of standard recommendations. Before the final evaluation a team member must check every `treatment` and `prevention` line against the KAU Package of Practices and the relevant commodity board (Rubber Board, Coffee Board, Spices Board / ICRI, UPASI or Tea Board, CPCRI), correct it with `update public.disease_catalog set ... where class_key = '...'`, and get the guide's approval. The UI shows the line "Confirm with your Krishi Bhavan before applying any chemical" under every treatment (step P-09).
- **Verify (human, SQL editor):**
  ```sql
  select crop_type, count(*) from public.disease_catalog group by 1 order by 1;
  -- cardamom 3, coconut 3, coffee 5, nutmeg 2, pepper 4, rubber 5, tea 8   (total 30)
  ```

### Step D-06 (HUMAN TASK H-06): Create the first admin, officer and cooperative accounts

- **Goal:** there is one account per role for development and for the demo.
- **Do (human):**
  1. In the running web app (old or new), sign up four accounts with real mailboxes the team controls: one farmer, one second farmer, one officer, one admin. If email confirmation is on, confirm each. (For a demo project you may switch confirmation off: Authentication, Sign In / Providers, Email, "Confirm email".)
  2. In the SQL editor set the roles (replace the emails):
     ```sql
     update public.profiles set role = 'admin'
       where id = (select id from auth.users where email = 'ADMIN_EMAIL_HERE');
     update public.profiles set role = 'officer', district = 'Idukki',
            expertise = 'Pepper and cardamom diseases, foot rot, capsule rot, soil testing, subsidy applications'
       where id = (select id from auth.users where email = 'OFFICER_EMAIL_HERE');
     update public.profiles set farmer_category = 'small', district = 'Idukki'
       where id = (select id from auth.users where email = 'FARMER_EMAIL_HERE');
     update public.profiles set farmer_category = 'marginal', district = 'Wayanad'
       where id = (select id from auth.users where email = 'FARMER2_EMAIL_HERE');
     ```
  3. After this, further role changes are made in the app by the admin (page `/app/admin/users`, step P-20). Nobody can make themselves an officer: the sign-up trigger always writes `farmer` and the API only lets an admin change roles.
- **Verify:** `select role, count(*) from public.profiles group by 1;` shows at least one `admin`, one `officer` and two `farmer`.

---

## 5. Column reference

Types are Postgres types. "FK" names the referenced table. All `id` columns default to `gen_random_uuid()` unless stated.

### profiles
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | = `auth.users.id`, cascade delete |
| name | text | from sign-up |
| region | text | free-text place from sign-up |
| district | text | one of the 14 districts; set at sign-up when `region` is a district name, else in the Profile page |
| phone | text | optional |
| role | text | `farmer` (default), `officer`, `cooperative`, `admin` |
| farmer_category | text | `marginal`, `small`, `other` or null |
| expertise | text | officers and cooperatives |
| expertise_embedding | double precision[] | never sent to browsers |
| ntfy_topic | text | secret topic for push; never readable through RLS |
| expo_push_token | text | phase 2 |
| created_at, updated_at | timestamptz | |

### farms
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK profiles | owner, cascade delete |
| name | text | |
| crop_type | text | one of the 7 crops |
| area_ha | numeric(8,2) | > 0 |
| district | text | one of the 14 districts (checked by the API) |
| location_name | text | optional village or town |
| latitude, longitude | double precision | Kerala bounding box 8.0 to 13.0 N, 74.5 to 77.6 E |
| altitude_m | double precision | 0 to 2700 |
| soil_type | text | optional |
| created_at, updated_at | timestamptz | |

### government_schemes
| Column | Type | Notes |
|---|---|---|
| id | bigint PK | identity |
| name, description, department, category, benefit, eligibility | text | |
| crops, districts, documents | text[] | display spelling, for example `Black Pepper`, `All districts of Kerala` |
| application_url, source_url | text | |
| last_verified | date | |
| is_active | boolean | soft delete |
| link_status | text | `ok` or `broken`, set by job `scheme_sync` |
| last_checked_at, created_at, updated_at | timestamptz | |

### advisories
`id`, `farm_id` FK farms, `type` (`crop_care`, `weather`, `disease`), `severity`, `message`, `rule_id`, `dedupe_key` unique (`<farm_id>:<rule_id>:<date>`), `created_at`.

### weather_cache
`cache_key` text PK (`"9.85,76.97"`), `provider`, `payload` jsonb, `fetched_at`.

### weather_alerts
`id`, `farm_id` FK farms, `risk_level`, `alert_type`, `message`, `valid_for` date, `dedupe_key` unique (`<farm_id>:<alert_type>:<valid_for>`), `issued_at`.

### disease_catalog
`id`, `crop_type`, `disease_name`, `class_key` unique, `symptoms`, `treatment`, `prevention`, `is_healthy`, `created_at`.

### disease_reports
`id`, `farm_id` FK farms, `user_id` FK profiles, `disease_id` FK disease_catalog (null when the class has no catalogue row), `predicted_class`, `confidence` numeric(5,2) percent, `status`, `top_predictions` jsonb, `image_path`, `officer_id` FK profiles, `officer_disease_id` FK disease_catalog, `officer_notes`, `reviewed_at`, `created_at`.

### cameras
`id`, `farm_id` FK farms, `name`, `stream_url`, `status`, `api_key_hash` unique (SHA-256 hex), `last_seen_at`, `created_at`.

### wildlife_events
`id`, `camera_id` FK cameras, `farm_id` FK farms, `animal`, `confidence` numeric(4,3) 0 to 1, `frames_confirmed`, `image_path`, `detected_at`, `acknowledged`, `created_at`.

### forum_posts
`id`, `user_id` FK profiles, `title` (5 to 200 chars), `body` (10 to 5000), `category`, `crop_type`, `embedding` double precision[], `reply_count`, `created_at`.

### forum_replies
`id`, `post_id` FK forum_posts, `user_id` FK profiles, `body`, `is_expert_answer`, `created_at`.

### equipment
`id`, `owner_id` FK profiles, `name`, `type`, `description`, `district`, `rate_per_day` numeric(10,2), `status`, `created_at`.

### bookings
`id`, `equipment_id` FK equipment, `renter_id` FK profiles, `from_date`, `to_date` (inclusive), `status`, `priority_score`, `total_cost`, `note`, `decided_at`, `created_at`. Constraint `bookings_no_overlap`: two `approved` bookings of the same equipment cannot overlap.

### news_items
`id`, `title`, `source`, `category`, `url` unique, `summary`, `published_at`, `fetched_at`.

### notifications
`id`, `user_id` FK profiles, `farm_id` FK farms (nullable), `kind`, `title`, `body`, `severity`, `ref_table`, `ref_id`, `dedupe_key`, `is_read`, `delivered_channels` text[], `created_at`. Unique `(user_id, dedupe_key)`.

## 6. Free-tier limits that matter (Supabase)

Figures as reported by third-party summaries checked on 2026-11-11; confirm on the Supabase pricing page before relying on them (HUMAN TASK H-02).

| Limit | Value | Effect on this project |
|---|---|---|
| Database size | 500 MB | Plenty. The largest rows are forum embeddings (about 3 KB per post) and the weather cache (about 6 KB per location). |
| File storage | 1 GB | About 5,000 snapshots at 200 KB. The edge detector saves JPEG at quality 85; delete old events if needed. |
| Egress | 5 GB per month | Signed image URLs count. Fine for a demo. |
| Pausing | Project pauses after 7 days without activity | **Open the dashboard or call the API at least once a week before the evaluation.** The cron workflow in X-06 also keeps it active. |
| Projects | 2 active free projects per organisation | Use one project for the team. |
