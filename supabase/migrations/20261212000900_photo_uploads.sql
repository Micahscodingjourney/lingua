-- Lingua v2: community photo uploads go through POST /api/signs/upload only.
-- The route strips EXIF (GPS, camera serials), checks size, records which
-- upload terms the learner accepted, and writes with the service role. So
-- learners lose direct insert on signs rows and on Storage objects, which
-- would skip that cleaning.

alter table public.signs
  add column terms_version text;            -- upload terms accepted by the uploader (null for curated photos)

comment on column public.signs.terms_version is
  'Version of the photo upload terms the uploader accepted (lib/server/uploads.ts). Null for admin or Commons photos.';

drop policy if exists signs_insert_upload on public.signs;

drop policy if exists signs_objects_insert on storage.objects;
create policy signs_objects_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'signs' and public.is_admin());
