-- Lingua v2: learning content (scripts, modules, characters, words, sources).
-- Content is read-only for learners and written by seeds or admins.

create extension if not exists pgcrypto;

-- Where each piece of data came from, for the in-app credits screen.
create table public.data_sources (
  id           text primary key,              -- 'kanjidic2', 'jmdict', ...
  name         text not null,
  covers       text not null,                 -- what Lingua uses it for
  license      text not null,                 -- SPDX-ish, e.g. 'CC-BY-SA-4.0'
  license_url  text not null,
  attribution  text not null,                 -- text shown on the credits screen
  homepage_url text,
  version      text,                          -- dataset date or release tag
  created_at   timestamptz not null default now()
);

-- Modules: 5-10 characters taught together. Kana modules follow gojuon rows,
-- kanji modules are grouped by theme (N5) or radical (N4-N1) within a tier.
create table public.modules (
  id          text primary key,               -- 'hiragana-01', 'kanji-n5-03'
  script      text not null check (script in ('hiragana', 'katakana', 'kanji')),
  tier        text not null check (tier in ('hiragana', 'katakana', 'N5', 'N4', 'N3', 'N2', 'N1')),
  sort_order  int  not null,                  -- global order across the whole path
  title       text not null,                  -- 'あ row', 'Numbers'
  description text,
  is_checkpoint boolean not null default false, -- every third module ends with a mixed test
  created_at  timestamptz not null default now(),
  unique (sort_order)
);
create index modules_tier_idx on public.modules (tier, sort_order);

-- Characters: every learnable unit. Kana combos (きゃ, ファ) and ー are rows
-- too, because they are taught and reviewed like characters.
create table public.characters (
  id            text primary key,             -- 'hira-3042', 'kata-30d5-30a1', 'kanji-65e5'
  glyph         text not null,
  script        text not null check (script in ('hiragana', 'katakana', 'kanji')),
  kind          text not null default 'base'
                check (kind in ('base', 'dakuten', 'handakuten', 'combo', 'small', 'long_vowel', 'kanji')),
  romaji        text,                         -- kana only
  jlpt_level    smallint check (jlpt_level between 1 and 5),  -- 5 = N5; kanji only
  readings_on   text[] not null default '{}', -- 1-2 most common on'yomi, katakana
  readings_kun  text[] not null default '{}', -- 1-2 most common kun'yomi, hiragana with '.' okurigana marker
  all_readings  jsonb,                        -- full KANJIDIC2 on/kun lists, for reference
  meaning       text,                         -- short English meaning (kanji) or mnemonic (kana)
  meanings      text[] not null default '{}', -- KANJIDIC2 English meanings
  mnemonic      text,
  stroke_count  smallint not null check (stroke_count > 0),
  radical       smallint,                     -- KANJIDIC2 classical radical number
  frequency     int,                          -- KANJIDIC2 newspaper frequency rank
  grade         smallint,                     -- Japanese school grade
  module_id     text not null references public.modules (id) on update cascade,
  sort_order    int  not null,                -- order inside its module
  created_at    timestamptz not null default now(),
  unique (script, glyph),
  unique (module_id, sort_order)
);
create index characters_module_idx on public.characters (module_id, sort_order);
create index characters_glyph_idx on public.characters (glyph);

-- Words: example words for kanji, plus every word tagged on a sign photo.
create table public.words (
  id          bigint generated always as identity primary key,
  text        text not null,                  -- as written: 出口, ラーメン
  reading     text not null,                  -- hiragana/katakana: でぐち
  meaning     text not null,
  source      text not null default 'jmdict' check (source in ('jmdict', 'sign', 'manual')),
  jmdict_id   text,
  -- true when some glyph in text is not a Lingua character (rare kanji, symbols):
  -- such words are never shown in the sign feed.
  has_unknown_glyphs boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (text, reading)
);

-- Which characters a word is written with. Filled by a trigger, so the
-- tagging pipeline only has to insert the word text.
create table public.word_characters (
  word_id      bigint not null references public.words (id) on delete cascade,
  position     smallint not null,
  character_id text not null references public.characters (id) on delete cascade,
  primary key (word_id, position)
);
create index word_characters_character_idx on public.word_characters (character_id);

-- 2-4 example words per kanji, written only with characters taught earlier.
create table public.kanji_examples (
  character_id text not null references public.characters (id) on delete cascade,
  word_id      bigint not null references public.words (id) on delete cascade,
  rank         smallint not null,
  primary key (character_id, word_id)
);

-- Spec shape: words.character_ids[]. Exposed as a view so it never drifts.
create view public.words_with_characters
with (security_invoker = true) as
select w.*,
       coalesce(array_agg(wc.character_id order by wc.position)
                filter (where wc.character_id is not null), '{}') as character_ids
from public.words w
left join public.word_characters wc on wc.word_id = w.id
group by w.id;

-- Split a word into Lingua characters: longest match first, so きゃ and ファ
-- map to their combo rows, then single glyphs. Unknown glyphs return null ids.
create or replace function public.split_glyphs(p_text text)
returns table (pos smallint, glyph text, character_id text)
language plpgsql stable
set search_path = public
as $$
declare
  i   int := 1;
  n   int := char_length(p_text);
  k   smallint := 0;
  two text;
  one text;
  hit text;
begin
  while i <= n loop
    hit := null;
    if i < n then
      two := substr(p_text, i, 2);
      select c.id into hit from public.characters c where c.glyph = two limit 1;
    end if;
    if hit is not null then
      pos := k; glyph := two; character_id := hit;
      return next;
      i := i + 2;
    else
      one := substr(p_text, i, 1);
      select c.id into hit from public.characters c where c.glyph = one limit 1;
      pos := k; glyph := one; character_id := hit;
      return next;
      i := i + 1;
    end if;
    k := k + 1;
  end loop;
end;
$$;

-- BEFORE trigger: flag unknown glyphs on the row itself, so INSERT/UPSERT
-- ... RETURNING has_unknown_glyphs sees the right value.
create or replace function public.words_flag_unknown_glyphs()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.has_unknown_glyphs := exists (
    select 1 from public.split_glyphs(new.text) s
    where s.character_id is null
      -- punctuation and spaces do not block a word
      and s.glyph !~ '^[[:space:][:punct:]・。、「」（）！？〜～]$');
  return new;
end;
$$;

create trigger words_flag_unknown_glyphs
before insert or update of text on public.words
for each row execute function public.words_flag_unknown_glyphs();

-- AFTER trigger: link the word to its characters.
create or replace function public.words_link_characters()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.word_characters where word_id = new.id;
  insert into public.word_characters (word_id, position, character_id)
  select new.id, s.pos, s.character_id
  from public.split_glyphs(new.text) s
  where s.character_id is not null;
  return null;
end;
$$;

create trigger words_link_characters
after insert or update of text on public.words
for each row execute function public.words_link_characters();

-- Re-link every word, e.g. after new characters are seeded.
create or replace function public.relink_all_words()
returns void
language sql
security definer
set search_path = public
as $$
  update public.words set text = text;
$$;
revoke execute on function public.relink_all_words() from public, anon, authenticated;
