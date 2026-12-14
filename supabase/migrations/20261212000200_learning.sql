-- Lingua v2: learner state (profiles, FSRS review cards, attempts).

create table public.profiles (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  display_name     text,
  xp               int  not null default 0 check (xp >= 0),
  streak           int  not null default 0 check (streak >= 0),
  longest_streak   int  not null default 0 check (longest_streak >= 0),
  last_active_date date,                       -- in the learner's own timezone
  timezone         text not null default 'UTC',
  current_tier     text not null default 'hiragana'
                   check (current_tier in ('hiragana', 'katakana', 'N5', 'N4', 'N3', 'N2', 'N1')),
  show_romaji      boolean not null default true,
  is_admin         boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

-- One FSRS card per user x character x skill. Columns mirror ts-fsrs v6 Card.
create table public.reviews (
  user_id        uuid not null references auth.users (id) on delete cascade,
  character_id   text not null references public.characters (id) on delete cascade,
  skill          text not null check (skill in ('write', 'read')),
  due            timestamptz not null default now(),
  stability      float8 not null default 0,
  difficulty     float8 not null default 0,
  elapsed_days   int not null default 0,
  scheduled_days int not null default 0,
  learning_steps int not null default 0,
  reps           int not null default 0,
  lapses         int not null default 0,
  state          smallint not null default 0 check (state between 0 and 3), -- 0 New, 1 Learning, 2 Review, 3 Relearning
  last_review    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (user_id, character_id, skill)
);
create index reviews_due_idx on public.reviews (user_id, due);

create trigger reviews_touch before update on public.reviews
for each row execute function public.touch_updated_at();

-- Every trace, blind write or reading answer.
create table public.attempts (
  id                  bigint generated always as identity primary key,
  user_id             uuid not null references auth.users (id) on delete cascade,
  character_id        text not null references public.characters (id) on delete cascade,
  skill               text not null check (skill in ('trace', 'blind', 'read')),
  score               int  not null check (score between 0 and 100),
  mistakes_per_stroke int[] not null default '{}',
  xp_awarded          int  not null default 0 check (xp_awarded >= 0),
  created_at          timestamptz not null default now()
);
create index attempts_user_idx on public.attempts (user_id, created_at desc);

-- "Learned": both the write and the read card are in Review with an interval
-- of at least 7 days. Mirrored in TS as isLearned().
create view public.learned_characters
with (security_invoker = true) as
select r.user_id, r.character_id
from public.reviews r
where r.state = 2 and r.scheduled_days >= 7
group by r.user_id, r.character_id
having count(distinct r.skill) = 2;

-- Per-module progress for the signed-in learner, a convenience for dashboards.
-- "unlocked" is only the module-to-module rule (previous module >= 80%).
-- The authoritative gate (kanji after both kana scripts, each tier after 80%
-- of the previous tier, placement via current_tier) is computeProgress() in
-- lib/server/progress.ts.
create or replace function public.module_progress()
returns table (
  module_id text, script text, tier text, sort_order int, title text,
  total int, learned int, pct numeric, unlocked boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  with counts as (
    select m.id, m.script, m.tier, m.sort_order, m.title,
           count(c.id)::int as total,
           count(l.character_id)::int as learned
    from public.modules m
    join public.characters c on c.module_id = m.id
    left join public.learned_characters l
           on l.character_id = c.id and l.user_id = auth.uid()
    group by m.id
  )
  select id, script, tier, sort_order, title, total, learned,
         round(learned::numeric / nullif(total, 0), 3) as pct,
         coalesce(lag(learned::numeric / nullif(total, 0)) over (order by sort_order) >= 0.8, true) as unlocked
  from counts
  order by sort_order;
$$;

-- Keep profiles.timezone a real IANA zone (a CHECK cannot look it up).
create or replace function public.profiles_check_timezone()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'unknown timezone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_check_timezone
before insert or update of timezone on public.profiles
for each row execute function public.profiles_check_timezone();

comment on column public.reviews.elapsed_days is
  'Deprecated in ts-fsrs v6 (derived from last_review); kept for Card compatibility, stays 0.';
