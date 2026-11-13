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
