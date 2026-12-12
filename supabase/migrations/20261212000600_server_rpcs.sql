-- Lingua v2: server-only helpers. Execute is granted to service_role only,
-- so these run from route handlers with the service role key, never from a
-- learner's client.

-- Atomic XP + streak update. p_today is the learner's local date (the server
-- computes it from profiles.timezone). The first activity of a new day moves
-- the streak (+1 after yesterday, back to 1 after a gap) and adds a bonus of
-- least(streak, 10) * 2. Same-day calls only add p_amount.
create or replace function public.award_xp(p_user uuid, p_amount int, p_today date)
returns table (xp int, streak int, longest_streak int, bonus int, new_day boolean)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  p  public.profiles%rowtype;
  s  int;
  b  int := 0;
  nd boolean := false;
begin
  if p_amount is null or p_amount < 0 then
    raise exception 'p_amount must be >= 0' using errcode = '22023';
  end if;
  select * into p from public.profiles where user_id = p_user for update;
  if not found then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;

  if p.last_active_date is null or p.last_active_date < p_today then
    nd := true;
    s := case when p.last_active_date = p_today - 1 then p.streak + 1 else 1 end;
    b := least(s, 10) * 2;
  else
    -- same day, or a date earlier than the last one (timezone moved back)
    s := p.streak;
  end if;

  update public.profiles
     set xp = p.xp + p_amount + b,
         streak = s,
         longest_streak = greatest(p.longest_streak, s),
         last_active_date = greatest(coalesce(p.last_active_date, p_today), p_today)
   where user_id = p_user;

  return query select p.xp + p_amount + b, s, greatest(p.longest_streak, s), b, nd;
end;
$$;

-- Log of sign quiz answers, for "XP only on the first correct answer per item
-- per local day". Written by the server; learners can read their own.
create table public.sign_answers (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  sign_item_id uuid not null references public.sign_items (id) on delete cascade,
  correct      boolean not null,
  xp_awarded   int not null default 0 check (xp_awarded >= 0),
  created_at   timestamptz not null default now()
);
create index sign_answers_user_item_idx on public.sign_answers (user_id, sign_item_id, created_at);

alter table public.sign_answers enable row level security;
create policy sign_answers_select_own on public.sign_answers
  for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.sign_answers from anon, authenticated;

-- Approve a tagged sign in one transaction: insert missing words (never
-- overwriting seeded meaning or source), replace the sign's items, and mark
-- the sign approved. Raises P0001 'unknown_characters' (detail: JSON array of
-- word texts) when a word has glyphs Lingua does not teach, unless
-- payload.force is true; forced words still never reach the feed.
-- Payload: {category, location, license, license_url, source_url, author,
--   reviewed_by, force, items: [{text, reading, meaning, bbox_x, bbox_y,
--   bbox_w, bbox_h, question_type, prompt, choices, answer}]}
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
                                   question_type, prompt, choices, answer)
    values (p_sign, w.id,
            (it ->> 'bbox_x')::int, (it ->> 'bbox_y')::int,
            (it ->> 'bbox_w')::int, (it ->> 'bbox_h')::int,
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

revoke execute on function public.award_xp(uuid, int, date) from public, anon, authenticated;
revoke execute on function public.approve_sign(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.award_xp(uuid, int, date) to service_role;
grant execute on function public.approve_sign(uuid, jsonb) to service_role;
