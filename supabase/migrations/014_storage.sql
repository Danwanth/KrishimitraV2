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
