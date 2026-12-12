-- Lingua v2: real-world reading. Menus, packaging and public notices join
-- signs in the same "Japan in the Wild" feed, with tighter word shapes for
-- zoom-to-word and per-character highlights. Tables keep their sign_* names
-- so existing routes and policies carry over unchanged.

-- A quadrilateral in source pixels: [[x,y],[x,y],[x,y],[x,y]], clockwise from
-- the top-left corner of the text as read. Follows tilted or vertical text,
-- which an axis-aligned bbox cannot.
create or replace function public.is_quad(q jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(q) = 'array'
     and jsonb_array_length(q) = 4
     and not exists (
       select 1 from jsonb_array_elements(q) p
       where jsonb_typeof(p) <> 'array'
          or jsonb_array_length(p) <> 2
          or jsonb_typeof(p -> 0) <> 'number'
          or jsonb_typeof(p -> 1) <> 'number'
          or (p ->> 0)::numeric < 0
          or (p ->> 1)::numeric < 0
     );
$$;

-- Per-character boxes: [{"ch": "出", "quad": [...]}, ...] in reading order.
create or replace function public.is_char_boxes(c jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(c) = 'array'
     and not exists (
       select 1 from jsonb_array_elements(c) e
       where jsonb_typeof(e) <> 'object'
          or jsonb_typeof(e -> 'ch') <> 'string'
          or not public.is_quad(e -> 'quad')
     );
$$;

alter table public.signs
  add column kind text not null default 'sign'
    check (kind in ('sign', 'menu', 'packaging', 'notice', 'board')),
  add column title text;                    -- source title, for title/author/source/licence credits

comment on column public.signs.kind is
  'What the photo shows: sign, menu, packaging, notice (posters, flyers, public info) or board (station and departure boards).';

alter table public.sign_items
  add column quad       jsonb check (quad is null or public.is_quad(quad)),
  add column char_boxes jsonb check (char_boxes is null or public.is_char_boxes(char_boxes));

comment on column public.sign_items.quad is
  'Optional word outline in source pixels; bbox stays the axis-aligned bound used for crops and taps.';
comment on column public.sign_items.char_boxes is
  'Optional per-character outlines, so a partly learned word can highlight only the learned kanji.';

-- New columns are readable by learners like the rest (answer stays hidden).
grant select (quad, char_boxes) on public.sign_items to authenticated;

create or replace view public.sign_items_with_bbox
with (security_invoker = true) as
select si.id, si.sign_id, si.word_id, si.bbox_x, si.bbox_y, si.bbox_w, si.bbox_h,
       si.question_type, si.prompt, si.choices, si.created_at,
       jsonb_build_object('x', bbox_x, 'y', bbox_y, 'w', bbox_w, 'h', bbox_h) as bbox,
       si.quad, si.char_boxes
from public.sign_items si;

-- The feed gains kind, title, quad and char_boxes. The return type changes,
-- so drop and recreate (grants are restored below).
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
  question_type text, prompt text, choices text[]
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
         si.question_type, si.prompt, si.choices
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

-- approve_sign also stores kind, title and each item's quad/char_boxes.
-- Payload adds: kind, title, items[].quad, items[].char_boxes (all optional).
create or replace function public.approve_sign(p_sign uuid, p_payload jsonb)
returns table (item_id uuid, word_id bigint, text text, reading text, has_unknown_glyphs boolean)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  sg      public.signs%rowtype;
  it      jsonb;
  w       public.words%rowtype;
  unknown text[] := '{}';
  forced  boolean := coalesce((p_payload ->> 'force')::boolean, false);
  new_item uuid;
begin
  select * into sg from public.signs where id = p_sign for update;
  if not found then
    raise exception 'sign_not_found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_payload -> 'items') is distinct from 'array'
     or jsonb_array_length(p_payload -> 'items') = 0 then
    raise exception 'items_required' using errcode = '22023';
  end if;

  delete from public.sign_items where sign_id = p_sign;

  for it in select * from jsonb_array_elements(p_payload -> 'items') loop
    if (it ->> 'bbox_x')::int + (it ->> 'bbox_w')::int > sg.width
       or (it ->> 'bbox_y')::int + (it ->> 'bbox_h')::int > sg.height then
      raise exception 'bbox_out_of_bounds' using errcode = '22023', detail = it ->> 'text';
    end if;

    insert into public.words (text, reading, meaning, source)
    values (it ->> 'text', it ->> 'reading', it ->> 'meaning', 'sign')
    on conflict (text, reading) do nothing;
    select * into w from public.words
     where words.text = it ->> 'text' and words.reading = it ->> 'reading';
    if w.has_unknown_glyphs then
      unknown := unknown || w.text;
    end if;

    insert into public.sign_items (sign_id, word_id, bbox_x, bbox_y, bbox_w, bbox_h,
                                   quad, char_boxes,
                                   question_type, prompt, choices, answer)
    values (p_sign, w.id,
            (it ->> 'bbox_x')::int, (it ->> 'bbox_y')::int,
            (it ->> 'bbox_w')::int, (it ->> 'bbox_h')::int,
            nullif(it -> 'quad', 'null'::jsonb), nullif(it -> 'char_boxes', 'null'::jsonb),
            it ->> 'question_type', it ->> 'prompt',
            coalesce(array(select jsonb_array_elements_text(it -> 'choices')), '{}'),
            it ->> 'answer')
    returning id into new_item;

    item_id := new_item; word_id := w.id; text := w.text; reading := w.reading;
    has_unknown_glyphs := w.has_unknown_glyphs;
    return next;
  end loop;

  if array_length(unknown, 1) > 0 and not forced then
    raise exception 'unknown_characters'
      using errcode = 'P0001', detail = to_jsonb(unknown)::text;
  end if;

  update public.signs
     set status      = 'approved',
         category    = coalesce(p_payload ->> 'category', category),
         kind        = coalesce(p_payload ->> 'kind', kind),
         title       = coalesce(p_payload ->> 'title', title),
         location    = p_payload ->> 'location',
         license     = coalesce(p_payload ->> 'license', license),
         license_url = p_payload ->> 'license_url',
         source_url  = p_payload ->> 'source_url',
         author      = coalesce(p_payload ->> 'author', author),
         reviewed_by = (p_payload ->> 'reviewed_by')::uuid,
         reviewed_at = now()
   where id = p_sign;

  return;
end;
$$;
revoke execute on function public.approve_sign(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.approve_sign(uuid, jsonb) to service_role;
