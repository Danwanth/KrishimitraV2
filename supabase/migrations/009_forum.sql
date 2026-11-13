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
