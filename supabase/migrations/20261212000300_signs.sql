-- Lingua v2: "Japan in the Wild" sign photos.

create table public.sign_categories (
  id          text primary key,            -- 'grocery', 'trains', ...
  title       text not null,
  sort_order  int  not null,
  unlock_hint text                          -- shown on locked cards: 'Katakana + early N5'
);

create table public.signs (
  id            uuid primary key default gen_random_uuid(),
  storage_path  text not null unique,       -- object name in the 'signs' bucket
  image_url     text,                       -- optional CDN/public URL; apps should prefer signed URLs
  width         int  not null check (width > 0),   -- original pixels; bboxes use this space
  height        int  not null check (height > 0),
  category      text not null references public.sign_categories (id),
  location      text,                       -- 'Shinjuku Station, Tokyo'
  taken_at      date,
  license       text not null,              -- 'own', 'CC-BY-4.0', 'CC-BY-SA-4.0' ...
  license_url   text,
  author        text not null,              -- shown on tap
  source_url    text,                       -- Wikimedia Commons file page, when not own
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  ai_suggestion jsonb,                      -- raw Claude vision output before review
  uploaded_by   uuid references auth.users (id) on delete set null,
  reviewed_by   uuid references auth.users (id) on delete set null,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index signs_status_idx on public.signs (status, category);

create trigger signs_touch before update on public.signs
for each row execute function public.touch_updated_at();

-- One highlighted word on a sign, with its box and question.
create table public.sign_items (
  id            uuid primary key default gen_random_uuid(),
  sign_id       uuid not null references public.signs (id) on delete cascade,
  word_id       bigint not null references public.words (id) on delete restrict,
  bbox_x        int not null check (bbox_x >= 0),
  bbox_y        int not null check (bbox_y >= 0),
  bbox_w        int not null check (bbox_w > 0),
  bbox_h        int not null check (bbox_h > 0),
  question_type text not null check (question_type in ('meaning', 'reading', 'find', 'write')),
  prompt        text,                       -- 'What does this mean?'
  choices       text[] not null default '{}',
  answer        text not null,
  created_at    timestamptz not null default now()
);
create index sign_items_sign_idx on public.sign_items (sign_id);
create index sign_items_word_idx on public.sign_items (word_id);

-- Spec shape: bbox as one value. Leaves out answer, which learners cannot read
-- (see the column grants in the RLS migration); check answers server-side.
create view public.sign_items_with_bbox
with (security_invoker = true) as
select si.id, si.sign_id, si.word_id, si.bbox_x, si.bbox_y, si.bbox_w, si.bbox_h,
       si.question_type, si.prompt, si.choices, si.created_at,
       jsonb_build_object('x', bbox_x, 'y', bbox_y, 'w', bbox_w, 'h', bbox_h) as bbox
from public.sign_items si;

-- The sign feed: approved sign items whose highlighted word is written only
-- with characters this learner has learned. p_user must be the caller
-- (RLS on reviews hides everyone else's cards, so another id returns nothing).
-- The answer is not returned; the server checks it with the service role.
create or replace function public.get_sign_feed(
  p_user uuid default auth.uid(),
  p_limit int default 20,
  p_category text default null
)
returns table (
  item_id uuid, sign_id uuid, storage_path text, image_url text,
  width int, height int, category text, location text,
  license text, license_url text, author text, source_url text,
  word_id bigint, word_text text, word_reading text, word_meaning text,
  bbox_x int, bbox_y int, bbox_w int, bbox_h int,
  question_type text, prompt text, choices text[]
)
language sql
stable
security invoker
set search_path = public
as $$
  select si.id, s.id, s.storage_path, s.image_url,
         s.width, s.height, s.category, s.location,
         s.license, s.license_url, s.author, s.source_url,
         w.id, w.text, w.reading, w.meaning,
         si.bbox_x, si.bbox_y, si.bbox_w, si.bbox_h,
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
