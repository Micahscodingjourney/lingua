-- Lingua v2: private Storage bucket for sign photos.
-- Paths:  curated/<category>/<file>   photos added by admins
--         uploads/<user id>/<file>     learner uploads (pending review)
-- Apps read photos with signed URLs (createSignedUrl), which respect these policies.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signs', 'signs', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Read: approved photos, your own uploads, or anything if admin.
create policy signs_objects_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'signs' and (
      public.is_admin()
      or (storage.foldername(name))[1] = 'uploads' and (storage.foldername(name))[2] = auth.uid()::text
      or exists (select 1 from public.signs s
                 where s.storage_path = storage.objects.name and s.status = 'approved')
    )
  );

-- Upload: admins anywhere in the bucket, learners only into their own folder.
create policy signs_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'signs' and (
      public.is_admin()
      or ((storage.foldername(name))[1] = 'uploads' and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );

create policy signs_objects_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'signs' and public.is_admin())
  with check (bucket_id = 'signs' and public.is_admin());

create policy signs_objects_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'signs' and public.is_admin());
