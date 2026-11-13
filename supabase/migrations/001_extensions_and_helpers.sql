-- 001: extensions and shared trigger function
create extension if not exists pgcrypto;      -- gen_random_uuid()
create extension if not exists btree_gist;    -- needed by the bookings no-overlap constraint

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
