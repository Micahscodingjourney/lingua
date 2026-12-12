-- Lingua v2: per-learner difficulty levels for real-world photo items.
--   1 focus:   zoomed in on the word, rest dimmed
--   2 context: wider view, neighbouring text visible
--   3 find it: whole photo, tap the word
-- Derived from sign_answers, so there is no extra state to keep in sync:
-- two correct answers in a row move up a level, a wrong answer moves down one.
-- Mirrored by levelFromHistory in lib/server/signs.ts.

create or replace function public.sign_item_level(p_user uuid, p_item uuid)
returns int
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  lvl    int := 1;
  streak int := 0;
  ok     boolean;
begin
  for ok in
    select a.correct from public.sign_answers a
    where a.user_id = p_user and a.sign_item_id = p_item
    order by a.created_at, a.id
  loop
    if ok then
      streak := streak + 1;
      if streak >= 2 and lvl < 3 then
        lvl := lvl + 1;
        streak := 0;
      end if;
    else
      lvl := greatest(1, lvl - 1);
      streak := 0;
    end if;
  end loop;
  return lvl;
end;
$$;
revoke execute on function public.sign_item_level(uuid, uuid) from public, anon;
grant execute on function public.sign_item_level(uuid, uuid) to authenticated, service_role;

-- The feed returns each item's level for the caller.
drop function public.get_sign_feed(uuid, int, text);
create function public.get_sign_feed(
  p_user uuid default auth.uid(),
  p_limit int default 20,
  p_category text default null
)
returns table (
  item_id uuid, sign_id uuid, storage_path text, image_url text,
  width int, height int, category text, kind text, location text,
  title text, license text, license_url text, author text, source_url text,
  word_id bigint, word_text text, word_reading text, word_meaning text,
  bbox_x int, bbox_y int, bbox_w int, bbox_h int, quad jsonb, char_boxes jsonb,
  question_type text, prompt text, choices text[], level int
)
language sql
stable
security invoker
set search_path = public
as $$
  select si.id, s.id, s.storage_path, s.image_url,
         s.width, s.height, s.category, s.kind, s.location,
         s.title, s.license, s.license_url, s.author, s.source_url,
         w.id, w.text, w.reading, w.meaning,
         si.bbox_x, si.bbox_y, si.bbox_w, si.bbox_h, si.quad, si.char_boxes,
         si.question_type, si.prompt, si.choices,
         public.sign_item_level(p_user, si.id)
  from public.sign_items si
  join public.signs s on s.id = si.sign_id
  join public.words w on w.id = si.word_id
  where s.status = 'approved'
    and (p_category is null or s.category = p_category)
    and not w.has_unknown_glyphs
    and exists (select 1 from public.word_characters wc where wc.word_id = w.id)
    and not exists (
      select 1
      from public.word_characters wc
      where wc.word_id = w.id
        and not exists (
          select 1 from public.learned_characters l
          where l.user_id = p_user and l.character_id = wc.character_id
        )
    )
  order by random()
  limit greatest(1, least(p_limit, 100));
$$;
revoke execute on function public.get_sign_feed(uuid, int, text) from public, anon;
grant execute on function public.get_sign_feed(uuid, int, text) to authenticated;
