-- Lingua v2: row level security.
-- Content: everyone reads, admins write. Learner state: owner only.
-- XP, streaks and is_admin are not writable by learners; the server updates
-- them with the service role key (or a security definer RPC).

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.is_admin from public.profiles p where p.user_id = auth.uid()), false);
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- Content tables -----------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['data_sources', 'modules', 'characters', 'words',
                           'word_characters', 'kanji_examples', 'sign_categories']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)',
                   t || '_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
                   t || '_admin_write', t);
  end loop;
end $$;

-- Profiles -----------------------------------------------------------------
alter table public.profiles enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Learners may only change their own preferences, not xp/streak/is_admin.
revoke update on public.profiles from anon, authenticated;
grant update (display_name, timezone, show_romaji) on public.profiles to authenticated;
revoke insert, delete on public.profiles from anon, authenticated;

-- Reviews ------------------------------------------------------------------
alter table public.reviews enable row level security;

create policy reviews_select_own on public.reviews
  for select to authenticated using (user_id = auth.uid());
create policy reviews_insert_own on public.reviews
  for insert to authenticated with check (user_id = auth.uid());
create policy reviews_update_own on public.reviews
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy reviews_delete_own on public.reviews
  for delete to authenticated using (user_id = auth.uid());

-- Attempts (append-only log) -----------------------------------------------
alter table public.attempts enable row level security;

create policy attempts_select_own on public.attempts
  for select to authenticated using (user_id = auth.uid());
create policy attempts_insert_own on public.attempts
  for insert to authenticated with check (user_id = auth.uid() and xp_awarded = 0);
-- xp_awarded > 0 is written by the server with the service role.

-- Signs --------------------------------------------------------------------
alter table public.signs enable row level security;
alter table public.sign_items enable row level security;

create policy signs_read_approved on public.signs
  for select to authenticated
  using (status = 'approved' or uploaded_by = auth.uid() or public.is_admin());
-- Learner uploads (later): only as pending, only as themselves, own folder.
create policy signs_insert_upload on public.signs
  for insert to authenticated
  with check (uploaded_by = auth.uid() and status = 'pending'
              and reviewed_by is null
              and storage_path like 'uploads/' || auth.uid()::text || '/%');
create policy signs_admin_all on public.signs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy sign_items_read_approved on public.sign_items
  for select to authenticated
  using (exists (select 1 from public.signs s
                 where s.id = sign_id and (s.status = 'approved' or public.is_admin())));
create policy sign_items_admin_all on public.sign_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Learners must not read answers through PostgREST: every column but answer.
-- Admin tooling and answer checks read answer with the service role.
revoke select on public.sign_items from anon, authenticated;
grant select (id, sign_id, word_id, bbox_x, bbox_y, bbox_w, bbox_h,
              question_type, prompt, choices, created_at)
  on public.sign_items to authenticated;

-- Functions ----------------------------------------------------------------
revoke execute on function public.get_sign_feed(uuid, int, text) from public, anon;
grant execute on function public.get_sign_feed(uuid, int, text) to authenticated;
grant execute on function public.module_progress() to authenticated;
grant execute on function public.split_glyphs(text) to anon, authenticated;
