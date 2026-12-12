-- Lingua v2: easy-Japanese news articles written by Lingua from public facts.
-- Each article has up to three versions (tiers). A learner sees a version
-- once they know at least 95% of its characters (by occurrence); unknown
-- kanji get furigana in the reader. Articles are written fresh from a fact
-- sheet, never copied, and list every source they drew on.

create table public.articles (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  topic        text not null,                     -- 'society', 'weather', 'science', 'sports', 'culture', 'life'
  published_on date not null default current_date,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  -- [{ "outlet": "Kyodo", "title": "...", "url": "https://..." }]; at least one, shown as 参考
  sources      jsonb not null check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) > 0),
  fact_sheet   jsonb,                             -- facts the article was written from (admin view)
  correction   text,                              -- shown above the article when we fix a mistake
  created_by   uuid references auth.users (id) on delete set null,
  reviewed_by  uuid references auth.users (id) on delete set null,
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index articles_status_idx on public.articles (status, published_on desc);
create trigger articles_touch before update on public.articles
for each row execute function public.touch_updated_at();

create table public.article_versions (
  id          uuid primary key default gen_random_uuid(),
  article_id  uuid not null references public.articles (id) on delete cascade,
  tier        text not null check (tier in ('beginner', 'intermediate', 'advanced')),  -- ~N5-N4, N3, N2-N1
  title       text not null,
  -- [{ "text": "公園", "reading": "こうえん", "meaning": "park" }, { "text": "を" }, ...]
  tokens      jsonb not null check (jsonb_typeof(tokens) = 'array' and jsonb_array_length(tokens) > 0),
  -- Filled by trigger: { character_id: occurrences } for every Lingua character in title + body.
  char_counts jsonb not null default '{}',
  -- Glyphs that are not Lingua characters (rare kanji), counted as unknown.
  unknown_glyphs int not null default 0,
  created_at  timestamptz not null default now(),
  unique (article_id, tier)
);

-- Plain text of a version (title + body), for counting characters.
create or replace function public.article_text(p_title text, p_tokens jsonb)
returns text
language sql
immutable
as $$
  select p_title || coalesce(string_agg(t ->> 'text', '' order by ord), '')
  from jsonb_array_elements(p_tokens) with ordinality as x(t, ord);
$$;

create or replace function public.article_versions_count_chars()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  select coalesce(jsonb_object_agg(character_id, n), '{}'::jsonb)
    into new.char_counts
    from (select s.character_id, count(*) as n
            from public.split_glyphs(public.article_text(new.title, new.tokens)) s
           where s.character_id is not null
           group by s.character_id) c;
  select count(*) into new.unknown_glyphs
    from public.split_glyphs(public.article_text(new.title, new.tokens)) s
   where s.character_id is null
     and s.glyph !~ '^[[:space:][:punct:][:digit:]A-Za-z・。、「」『』（）！？〜～ー％]$';
  return new;
end;
$$;
create trigger article_versions_count
before insert or update of title, tokens on public.article_versions
for each row execute function public.article_versions_count_chars();

-- Share of a version's characters (by occurrence) this learner has learned.
create or replace function public.article_coverage(p_user uuid, p_counts jsonb, p_unknown int)
returns numeric
language sql
stable
security invoker
set search_path = public
as $$
  select case when tot = 0 then 1 else round(known::numeric / tot, 4) end
  from (
    select coalesce(sum(c.value::int), 0) + p_unknown as tot,
           coalesce(sum(c.value::int) filter (where exists (
             select 1 from public.learned_characters l
             where l.user_id = p_user and l.character_id = c.key)), 0) as known
    from jsonb_each_text(p_counts) c
  ) x;
$$;

-- The reading feed: for each approved article, the hardest version the
-- learner can read at >= p_min coverage, or else the easiest version
-- flagged as furigana-assisted. Newest first.
create or replace function public.get_reading_feed(
  p_user uuid default auth.uid(),
  p_limit int default 20,
  p_min numeric default 0.95
)
returns table (
  article_id uuid, version_id uuid, slug text, topic text, published_on date,
  tier text, title text, coverage numeric, assisted boolean, sources jsonb, correction text
)
language sql
stable
security invoker
set search_path = public
as $$
  with v as (
    select a.id as article_id, v.id as version_id, a.slug, a.topic, a.published_on, v.tier, v.title,
           public.article_coverage(p_user, v.char_counts, v.unknown_glyphs) as coverage,
           a.sources, a.correction,
           case v.tier when 'beginner' then 1 when 'intermediate' then 2 else 3 end as rank
    from public.articles a
    join public.article_versions v on v.article_id = a.id
    where a.status = 'approved'
  ), pick as (
    select distinct on (article_id) *,
           coverage < p_min as assisted
    from v
    -- readable versions first (hardest first), then the easiest assisted one
    order by article_id, (coverage >= p_min) desc,
             case when coverage >= p_min then -rank else rank end
  )
  select article_id, version_id, slug, topic, published_on, tier, title, coverage, assisted, sources, correction
  from pick
  order by published_on desc, article_id
  limit greatest(1, least(p_limit, 100));
$$;

alter table public.articles enable row level security;
alter table public.article_versions enable row level security;
create policy articles_read_approved on public.articles
  for select to authenticated using (status = 'approved' or public.is_admin());
create policy articles_admin_all on public.articles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy article_versions_read_approved on public.article_versions
  for select to authenticated
  using (exists (select 1 from public.articles a
                 where a.id = article_id and (a.status = 'approved' or public.is_admin())));
create policy article_versions_admin_all on public.article_versions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Learners never see the fact sheet; admins and the service role do.
revoke select on public.articles from anon, authenticated;
grant select (id, slug, topic, published_on, status, sources, correction, created_at, updated_at)
  on public.articles to authenticated;

revoke execute on function public.get_reading_feed(uuid, int, numeric) from public, anon;
grant execute on function public.get_reading_feed(uuid, int, numeric) to authenticated;
revoke execute on function public.article_coverage(uuid, jsonb, int) from public, anon;
grant execute on function public.article_coverage(uuid, jsonb, int) to authenticated;
