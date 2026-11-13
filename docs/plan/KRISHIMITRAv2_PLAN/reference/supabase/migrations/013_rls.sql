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
