-- 015: farmer-facing scheme details for the scheme cards and vague search.
--   level         Central | Kerala | Commodity Board
--   purpose       why the scheme exists / what it is used for (card "Why use it")
--   how_to_apply  ordered steps shown on the expanded card
--   keywords      plain and Malayalam (transliterated) words farmers may type, e.g. "vaypa", "aana"
alter table public.government_schemes
  add column if not exists level text,
  add column if not exists purpose text,
  add column if not exists how_to_apply text[] not null default '{}',
  add column if not exists keywords text[] not null default '{}';
