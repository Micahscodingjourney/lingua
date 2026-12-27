-- Phrase cards: what each learner holds, the phrases they saved themselves,
-- and a log of answers. The decks live in git (lib/phrases) because every
-- phrase ships with recordings made from exactly that text.

-- One FSRS card per learner x phrase x skill, worked out by the server.
create table public.phrase_cards (
  user_id        uuid not null references auth.users (id) on delete cascade,
  -- A deck phrase ('sumimasen') or one the learner saved ('mine:木漏れ日').
  phrase_id      text not null check (char_length(phrase_id) between 1 and 140),
  skill          text not null check (skill in ('hear', 'say')),
  due            timestamptz not null,
  stability      float8 not null,
  difficulty     float8 not null,
  scheduled_days int not null default 0,
  learning_steps int not null default 0,
  reps           int not null default 0,
  lapses         int not null default 0,
  state          smallint not null check (state between 0 and 3), -- as in reviews
  last_review    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (user_id, phrase_id, skill)
);
create index phrase_cards_due_idx on public.phrase_cards (user_id, due);

create trigger phrase_cards_touch before update on public.phrase_cards
for each row execute function public.touch_updated_at();

-- Phrases a learner kept for themselves, mostly from videos.
create table public.saved_phrases (
  user_id         uuid not null references auth.users (id) on delete cascade,
  text            text not null check (char_length(text) between 1 and 120),
  reading         text not null check (char_length(reading) between 1 and 240),
  meaning         text not null check (char_length(meaning) between 1 and 300),
  example         text check (char_length(example) <= 300),
  example_meaning text check (char_length(example_meaning) <= 400),
  -- Where it was met: {"kind":"video","videoId","startMs","endMs","title"}.
  source          jsonb check (jsonb_typeof(source) = 'object' and pg_column_size(source) <= 2000),
  created_at      timestamptz not null default now(),
  primary key (user_id, text)
);

-- Every answer, so one sent twice counts once and XP can be traced. Holds
-- no audio and nothing about what the microphone heard.
create table public.phrase_answers (
  user_id     uuid not null references auth.users (id) on delete cascade,
  id          uuid not null,                     -- made on the learner's device
  phrase_id   text not null check (char_length(phrase_id) between 1 and 140),
  skill       text not null check (skill in ('hear', 'say')),
  rating      smallint not null check (rating between 1 and 4),
  xp_awarded  int not null default 0 check (xp_awarded >= 0),
  answered_at timestamptz not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- Letting go of a saved phrase lets go of its cards.
create or replace function public.forget_saved_phrase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.phrase_cards where user_id = old.user_id and phrase_id = 'mine:' || old.text;
  return old;
end;
$$;
create trigger saved_phrases_forget after delete on public.saved_phrases
for each row execute function public.forget_saved_phrase();

-- Save a batch of answers and the cards they lead to, or neither. An answer
-- that is already there raises unique_violation, and the device tries again.
-- p_answers: [{id, phrase_id, skill, rating, xp_awarded, answered_at}]
-- p_cards:   [{phrase_id, skill, due, stability, difficulty, scheduled_days,
--              learning_steps, reps, lapses, state, last_review}]
create or replace function public.record_phrase_answers(p_user uuid, p_answers jsonb, p_cards jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.phrase_answers (user_id, id, phrase_id, skill, rating, xp_awarded, answered_at)
  select p_user, a.id, a.phrase_id, a.skill, a.rating, a.xp_awarded, a.answered_at
  from jsonb_to_recordset(p_answers)
    as a(id uuid, phrase_id text, skill text, rating smallint, xp_awarded int, answered_at timestamptz);

  insert into public.phrase_cards (user_id, phrase_id, skill, due, stability, difficulty,
                                   scheduled_days, learning_steps, reps, lapses, state, last_review)
  select p_user, c.phrase_id, c.skill, c.due, c.stability, c.difficulty,
         c.scheduled_days, c.learning_steps, c.reps, c.lapses, c.state, c.last_review
  from jsonb_to_recordset(p_cards)
    as c(phrase_id text, skill text, due timestamptz, stability float8, difficulty float8,
         scheduled_days int, learning_steps int, reps int, lapses int, state smallint, last_review timestamptz)
  on conflict (user_id, phrase_id, skill) do update
    set due = excluded.due, stability = excluded.stability, difficulty = excluded.difficulty,
        scheduled_days = excluded.scheduled_days, learning_steps = excluded.learning_steps,
        reps = excluded.reps, lapses = excluded.lapses, state = excluded.state,
        last_review = excluded.last_review;
end;
$$;

-- Learners read their own rows. Cards and answers are written by the server only.
alter table public.phrase_cards enable row level security;
alter table public.phrase_answers enable row level security;
alter table public.saved_phrases enable row level security;

create policy phrase_cards_select_own on public.phrase_cards
  for select to authenticated using (user_id = auth.uid());
create policy phrase_answers_select_own on public.phrase_answers
  for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.phrase_cards, public.phrase_answers from anon, authenticated;

create policy saved_phrases_select_own on public.saved_phrases
  for select to authenticated using (user_id = auth.uid());
create policy saved_phrases_insert_own on public.saved_phrases
  for insert to authenticated with check (user_id = auth.uid());
create policy saved_phrases_delete_own on public.saved_phrases
  for delete to authenticated using (user_id = auth.uid());
revoke update on public.saved_phrases from anon, authenticated;

revoke execute on function public.record_phrase_answers(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.record_phrase_answers(uuid, jsonb, jsonb) to service_role;
revoke execute on function public.forget_saved_phrase() from public, anon, authenticated;
