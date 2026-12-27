-- Watch: fairer daily limits.
--
-- Listening to a stretch of video and explaining its words are counted apart,
-- so better meanings never use up somebody's subtitles. A stretch that was
-- turned away before it cost anything is given back.

alter table public.watch_usage
  add column kind text not null default 'heard' check (kind in ('heard', 'explained')),
  drop constraint watch_usage_pkey,
  add primary key (user_id, day, kind);

-- Count one paid stretch against today's limit. False when the limit is reached.
drop function public.use_watch_stretch(uuid, date, int);
create function public.use_watch_stretch(p_user uuid, p_day date, p_kind text, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  ok boolean;
begin
  insert into public.watch_usage as u (user_id, day, kind, stretches)
  select p_user, p_day, p_kind, 1 where p_limit > 0
  on conflict (user_id, day, kind) do update set stretches = u.stretches + 1 where u.stretches < p_limit
  returning true into ok;
  return coalesce(ok, false);
end;
$$;

-- Give one back.
create function public.return_watch_stretch(p_user uuid, p_day date, p_kind text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.watch_usage set stretches = stretches - 1
  where user_id = p_user and day = p_day and kind = p_kind and stretches > 0;
$$;

revoke execute on function public.use_watch_stretch(uuid, date, text, int), public.return_watch_stretch(uuid, date, text) from public, anon, authenticated;
grant execute on function public.use_watch_stretch(uuid, date, text, int), public.return_watch_stretch(uuid, date, text) to service_role;
