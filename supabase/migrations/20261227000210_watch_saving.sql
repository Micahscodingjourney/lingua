-- Watch: save a sitting all at once.
--
-- The place in a film, what happened to its words and the XP for them are now
-- written together or not at all. A batch of moments that arrives twice counts
-- once, and two devices that save at the same moment add up.

-- Batches already counted for this film, by the ids the player gave them. Newest last, at most 50.
alter table public.watched_videos add column saves uuid[] not null default '{}';

-- Finishing a scene earns XP, and forgetting a word would let it earn its XP again,
-- so only the server writes here. Learners read their own rows.
drop policy watched_videos_own on public.watched_videos;
create policy watched_videos_select_own on public.watched_videos
  for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.watched_videos from anon, authenticated;
drop policy video_words_delete_own on public.video_words;
revoke delete on public.video_words from anon, authenticated;

-- Returns the XP given. Null when something changed after the server had read
-- it (another device was faster): nothing is saved then, so read and try again.
create or replace function public.save_watching(
  p_user   uuid,
  p_video  text,
  p_patch  jsonb,   -- new values for columns of watched_videos
  p_saves  uuid[],  -- the batches of moments that p_words comes from
  p_words  jsonb,   -- [{base, reading, meaning, rung, best, seen, said, missed, at_ms, was}]. was: seen, as it was read. Null for a new word.
  p_xp     int,     -- earned by p_words
  p_end_xp int,     -- earned by the end of the film, the first time. Null when it wasn't reached.
  p_today  date     -- in the learner's time zone, for the streak
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v      public.watched_videos%rowtype;
  earned int := p_xp;
begin
  -- One learner's saves take turns, so nothing read below changes before it is written.
  perform pg_advisory_xact_lock(hashtextextended('watch:' || p_user::text, 0));

  select * into v from public.watched_videos where user_id = p_user and video_id = p_video;
  if v.saves && p_saves or exists (
    select 1
    from jsonb_to_recordset(p_words) as w(base text, was int)
    left join public.video_words k on k.user_id = p_user and k.base = w.base
    where k.seen is distinct from w.was
  ) then
    return null;
  end if;

  if v.user_id is null then
    insert into public.watched_videos (user_id, video_id) values (p_user, p_video) returning * into v;
  end if;
  if p_end_xp is not null and v.finished_at is null then
    v.finished_at := now();
    earned := earned + p_end_xp;
  end if;
  v := jsonb_populate_record(v, p_patch);
  v.saves := v.saves || p_saves;
  update public.watched_videos
     set title = v.title, channel = v.channel, position_ms = v.position_ms, duration_ms = v.duration_ms, nudge_ms = v.nudge_ms,
         script = v.script, fixes = v.fixes, finished_at = v.finished_at,
         saves = v.saves[greatest(1, cardinality(v.saves) - 49):],
         updated_at = now()
   where user_id = p_user and video_id = p_video;

  insert into public.video_words as k (user_id, base, reading, meaning, rung, best, seen, said, missed, video_id, at_ms)
  select p_user, w.base, w.reading, w.meaning, w.rung, w.best, w.seen, w.said, w.missed, p_video, w.at_ms
  from jsonb_to_recordset(p_words)
    as w(base text, reading text, meaning text, rung smallint, best smallint, seen int, said int, missed int, at_ms int)
  on conflict (user_id, base) do update
    set reading = excluded.reading, meaning = excluded.meaning, rung = excluded.rung, best = excluded.best,
        seen = excluded.seen, said = excluded.said, missed = excluded.missed,
        video_id = excluded.video_id, at_ms = excluded.at_ms, updated_at = now();

  if earned > 0 then
    begin
      perform public.award_xp(p_user, earned, p_today);
    exception when no_data_found then
      -- No profile to add it to. The progress is worth keeping all the same.
      earned := 0;
    end;
  end if;
  return earned;
end;
$$;
revoke execute on function public.save_watching(uuid, text, jsonb, uuid[], jsonb, int, int, date) from public, anon, authenticated;
grant execute on function public.save_watching(uuid, text, jsonb, uuid[], jsonb, int, int, date) to service_role;
