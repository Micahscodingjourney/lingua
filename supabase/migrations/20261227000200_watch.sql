-- Watch: learning from videos.
--
-- watched_videos and video_words belong to one learner. watch_cache and
-- watch_usage are for the server only: prepared subtitles, so a stretch of
-- video is only paid for once, and a daily limit on new ones.

-- The learner's shelf --------------------------------------------------------
create table public.watched_videos (
  user_id      uuid not null references auth.users (id) on delete cascade,
  video_id     text not null check (video_id ~ '^[A-Za-z0-9_-]{1,64}$'),  -- YouTube id, or the name of a Lingua episode
  title        text not null default '' check (char_length(title) <= 300),
  channel      text not null default '' check (char_length(channel) <= 200),
  position_ms  int  not null default 0 check (position_ms >= 0),
  duration_ms  int  check (duration_ms > 0),
  -- The transcript the learner pasted: [{"start":0,"end":2000,"text":"..."}]. Private to them.
  -- Null when Lingua listens to the video instead.
  script       jsonb check (script is null or (jsonb_typeof(script) = 'array' and octet_length(script::text) <= 1000000)),
  -- Lines Lingua heard wrong, corrected by the learner: [{"start":0,"text":"..."}]. No text: nobody says it.
  fixes        jsonb not null default '[]' check (jsonb_typeof(fixes) = 'array' and octet_length(fixes::text) <= 200000),
  nudge_ms     int  not null default 0 check (nudge_ms between -60000 and 60000),
  finished_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (user_id, video_id)
);
create index watched_videos_recent_idx on public.watched_videos (user_id, updated_at desc);

alter table public.watched_videos enable row level security;
create policy watched_videos_own on public.watched_videos
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.watched_videos from anon;

-- Words met while watching ---------------------------------------------------
-- rung: 0 new, 1 met in English, 2 heard in Japanese, 3 said, 4 yours.
create table public.video_words (
  user_id    uuid not null references auth.users (id) on delete cascade,
  base       text not null check (char_length(base) between 1 and 60),  -- dictionary form
  reading    text not null default '' check (char_length(reading) <= 120),
  meaning    text not null default '' check (char_length(meaning) <= 120),
  rung       smallint not null default 0 check (rung between 0 and 4),
  -- Highest rung reached by learning it here, so XP is given once. Below rung when the learner told us they knew the word.
  best       smallint not null default 0 check (best between 0 and 4),
  seen       int not null default 0,
  said       int not null default 0,
  missed     int not null default 0,
  video_id   text,                                                      -- where it was last met
  at_ms      int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, base)
);
create index video_words_recent_idx on public.video_words (user_id, updated_at desc);

alter table public.video_words enable row level security;
create policy video_words_select_own on public.video_words
  for select to authenticated using (user_id = auth.uid());
create policy video_words_delete_own on public.video_words
  for delete to authenticated using (user_id = auth.uid());
-- Moving up a rung earns XP, so only the server writes.
revoke insert, update on public.video_words from anon, authenticated;
revoke all on public.video_words from anon;

-- Server only ----------------------------------------------------------------
create table public.watch_cache (
  key        text primary key check (char_length(key) <= 200),
  lines      jsonb not null,
  created_at timestamptz not null default now()
);
create table public.watch_usage (
  user_id   uuid not null references auth.users (id) on delete cascade,
  day       date not null,
  stretches int  not null default 0,
  primary key (user_id, day)
);
alter table public.watch_cache enable row level security;
alter table public.watch_usage enable row level security;
revoke all on public.watch_cache, public.watch_usage from anon, authenticated;

-- Count one paid stretch against today's limit. False when the limit is reached.
create or replace function public.use_watch_stretch(p_user uuid, p_day date, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  ok boolean;
begin
  insert into public.watch_usage as u (user_id, day, stretches)
  select p_user, p_day, 1 where p_limit > 0
  on conflict (user_id, day) do update set stretches = u.stretches + 1 where u.stretches < p_limit
  returning true into ok;
  return coalesce(ok, false);
end;
$$;
revoke execute on function public.use_watch_stretch(uuid, date, int) from public, anon, authenticated;
grant execute on function public.use_watch_stretch(uuid, date, int) to service_role;
