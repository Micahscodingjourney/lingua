-- Assertions run by scripts/db/test-local.sh after migrations + seed.
\set ON_ERROR_STOP 1

-- 1. Seed shape ------------------------------------------------------------
do $$
declare n int;
begin
  select count(*) into n from modules where tier = 'hiragana'; assert n = 11, 'hiragana modules ' || n;
  select count(*) into n from modules where tier = 'katakana'; assert n = 11, 'katakana modules ' || n;
  select count(*) into n from characters where script = 'hiragana' and kind = 'base'; assert n = 46, 'hiragana base ' || n;
  select count(*) into n from characters where script = 'katakana' and kind = 'base'; assert n = 46, 'katakana base ' || n;
  select count(*) into n from characters where jlpt_level = 5; assert n between 79 and 103, 'N5 ' || n;
  select count(*) into n from characters where script = 'kanji'; assert n > 2000, 'kanji ' || n;
  select count(*) into n from characters where script = 'kanji' and (meaning is null or readings_on = '{}' and readings_kun = '{}');
  assert n = 0, 'kanji without meaning/readings ' || n;
  select count(*) into n from data_sources; assert n >= 6, 'data sources ' || n;
  -- example words only use characters taught no later than the kanji
  select count(*) into n
  from kanji_examples ke
  join characters k on k.id = ke.character_id
  join modules km on km.id = k.module_id
  join word_characters wc on wc.word_id = ke.word_id
  join characters c on c.id = wc.character_id
  join modules cm on cm.id = c.module_id
  where c.script = 'kanji' and (cm.sort_order, c.sort_order) > (km.sort_order, k.sort_order);
  assert n = 0, 'examples using later kanji ' || n;
  select count(*) into n from words where has_unknown_glyphs; assert n = 0, 'seeded words with unknown glyphs ' || n;
end $$;

-- 2. Glyph splitting -------------------------------------------------------
do $$
declare ids text[];
begin
  select array_agg(character_id order by pos) into ids from split_glyphs('ラーメン');
  assert ids = array['kata-30e9','kata-30fc','kata-30e1','kata-30f3'], 'ラーメン ' || ids::text;
  select array_agg(glyph order by pos) into ids from split_glyphs('きょうしつ');
  assert ids = array['きょ','う','し','つ'], 'きょうしつ ' || ids::text;
  select array_agg(glyph order by pos) into ids from split_glyphs('ファミマ');
  assert ids = array['ファ','ミ','マ'], 'ファミマ ' || ids::text;
end $$;

-- 2b. Upsert ... RETURNING sees the unknown-glyph flag (sign approve relies on it)
do $$
declare flag boolean; n int;
begin
  insert into words (text, reading, meaning, source) values ('鬱金', 'うこん', 'turmeric', 'sign')
    returning has_unknown_glyphs into flag;
  assert flag, 'RETURNING missed has_unknown_glyphs on insert';
  insert into words (text, reading, meaning, source) values ('鬱金', 'うこん', 'turmeric', 'sign')
    on conflict (text, reading) do update set text = excluded.text
    returning has_unknown_glyphs into flag;
  assert flag, 'RETURNING missed has_unknown_glyphs on upsert';
  select count(*) into n from word_characters wc join words w on w.id = wc.word_id where w.text = '鬱金';
  assert n = 1, '鬱金 should link only 金, got ' || n;
  delete from words where text = '鬱金';
end $$;

-- 3. RLS and the sign feed -------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@test');
update profiles set is_admin = true where user_id = '00000000-0000-0000-0000-0000000000ad';

-- admin tags a sign: 出口 at a station
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', false);
insert into words (text, reading, meaning, source) values ('出口', 'でぐち', 'exit', 'sign')
  on conflict (text, reading) do nothing;
insert into words (text, reading, meaning, source) values ('乗換', 'のりかえ', 'transfer', 'sign')
  on conflict (text, reading) do nothing;
insert into signs (id, storage_path, width, height, category, license, author, status)
  values ('11111111-1111-1111-1111-111111111111', 'curated/trains/exit.jpg', 1200, 800, 'trains', 'own', 'NI', 'approved'),
         ('22222222-2222-2222-2222-222222222222', 'curated/trains/pending.jpg', 1200, 800, 'trains', 'own', 'NI', 'pending');
insert into sign_items (sign_id, word_id, bbox_x, bbox_y, bbox_w, bbox_h, question_type, choices, answer)
  select '11111111-1111-1111-1111-111111111111', id, 10, 20, 300, 120, 'reading', array['でぐち','いりぐち'], 'でぐち'
  from words where text = '出口';
insert into sign_items (sign_id, word_id, bbox_x, bbox_y, bbox_w, bbox_h, question_type, answer)
  select '22222222-2222-2222-2222-222222222222', id, 1, 1, 10, 10, 'meaning', 'exit'
  from words where text = '出口';
insert into storage.objects (bucket_id, name) values ('signs', 'curated/trains/exit.jpg');

-- learner A has learned 出 and 口 (both skills, interval >= 7 days)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into reviews (user_id, character_id, skill, state, scheduled_days)
select auth.uid(), c.id, s.skill, 2, 10
from characters c cross join (values ('write'), ('read')) s(skill)
where c.glyph in ('出', '口') and c.script = 'kanji';

do $$
declare n int; ok boolean;
begin
  select count(*) into n from get_sign_feed(auth.uid());
  assert n = 1, 'feed for A should be 1 (approved only), got ' || n;
  select count(*) into n from learned_characters; assert n = 2, 'A learned ' || n;
  select count(*) into n from signs; assert n = 1, 'A sees approved signs only, got ' || n;
  select count(*) into n from storage.objects where bucket_id = 'signs'; assert n = 1, 'A sees approved photo';
  -- feed with someone else's id returns nothing (their reviews are hidden)
  select count(*) into n from get_sign_feed('00000000-0000-0000-0000-00000000000b'); assert n = 0, 'feed for B via A';
  select count(*) into n from module_progress(); assert n > 300, 'module_progress rows ' || n;
  -- answers are not readable by learners; the rest of the item is
  select count(*) into n from sign_items_with_bbox; assert n = 1, 'A reads approved items via view';
  select count(*) into n from get_sign_feed(auth.uid()) where kind = 'sign' and quad is null; assert n = 1, 'feed has kind/quad';
  select count(*) into n from get_sign_feed(auth.uid()) where level = 1; assert n = 1, 'feed has level';
  perform quad, char_boxes from sign_items limit 1; -- learners can read the new shape columns
  begin
    perform answer from sign_items limit 1;
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner read sign_items.answer';
  -- cannot give yourself xp or admin
  begin
    update profiles set xp = 9999 where user_id = auth.uid();
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner updated xp';
  begin
    update profiles set is_admin = true where user_id = auth.uid();
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner set is_admin';
  update profiles set timezone = 'Asia/Tokyo' where user_id = auth.uid();
  begin
    update profiles set timezone = 'Mars/Olympus' where user_id = auth.uid();
    ok := false;
  exception when invalid_parameter_value then ok := true; end;
  assert ok, 'bad timezone accepted';
  -- cannot write content
  begin
    insert into words (text, reading, meaning) values ('猫', 'ねこ', 'cat');
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner wrote words';
  -- cannot award xp through attempts
  begin
    insert into attempts (user_id, character_id, skill, score, xp_awarded)
      values (auth.uid(), 'hira-3042', 'trace', 100, 50);
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner awarded xp';
  insert into attempts (user_id, character_id, skill, score, mistakes_per_stroke)
    values (auth.uid(), 'hira-3042', 'trace', 100, array[0,0,0]);
  -- uploads go through the upload route (service role): no direct inserts
  begin
    insert into signs (storage_path, width, height, category, license, author, uploaded_by)
      values ('uploads/' || auth.uid() || '/a.jpg', 100, 100, 'grocery', 'own', 'A', auth.uid());
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner inserted a signs row directly';
  begin
    insert into signs (storage_path, width, height, category, license, author, uploaded_by, status)
      values ('uploads/' || auth.uid() || '/b.jpg', 100, 100, 'grocery', 'own', 'A', auth.uid(), 'approved');
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner self-approved upload';
  begin
    insert into storage.objects (bucket_id, name) values ('signs', 'uploads/00000000-0000-0000-0000-00000000000b/x.jpg');
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner uploaded into another folder';
  begin
    insert into storage.objects (bucket_id, name) values ('signs', 'uploads/' || auth.uid() || '/a.jpg');
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner uploaded directly to storage';
end $$;

-- learner B sees no reviews of A and an empty feed
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$
declare n int;
begin
  select count(*) into n from reviews; assert n = 0, 'B sees A reviews';
  select count(*) into n from get_sign_feed(auth.uid()); assert n = 0, 'B feed';
  select count(*) into n from attempts; assert n = 0, 'B sees A attempts';
  select count(*) into n from profiles; assert n = 1, 'B sees other profiles';
end $$;

-- anon can read content but not the feed
reset role;
set role anon;
do $$
declare n int; ok boolean;
begin
  select count(*) into n from characters; assert n > 2000, 'anon reads characters';
  begin
    perform get_sign_feed(null);
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'anon ran feed';
end $$;
reset role;

-- 4. Server RPCs (service role only) ---------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$
declare ok boolean;
begin
  begin
    perform award_xp(auth.uid(), 1000, current_date);
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner called award_xp';
  begin
    perform approve_sign('22222222-2222-2222-2222-222222222222', '{}'::jsonb);
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner called approve_sign';
  begin
    insert into sign_answers (user_id, sign_item_id, correct)
      select auth.uid(), id, true from sign_items limit 1;
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner wrote sign_answers';
end $$;
reset role;

set role service_role;
do $$
declare r record; xp0 int; ok boolean; n int; m text;
  u uuid := '00000000-0000-0000-0000-00000000000b';
begin
  select xp into xp0 from profiles where user_id = u;
  -- day 1: first activity, streak 1, bonus 2
  select * into r from award_xp(u, 10, date '2026-12-10');
  assert r.new_day and r.streak = 1 and r.bonus = 2 and r.xp = xp0 + 12, 'day1 ' || row_to_json(r)::text;
  -- same day: no bonus
  select * into r from award_xp(u, 5, date '2026-12-10');
  assert not r.new_day and r.streak = 1 and r.bonus = 0 and r.xp = xp0 + 17, 'same day ' || row_to_json(r)::text;
  -- next day: streak 2, bonus 4
  select * into r from award_xp(u, 0, date '2026-12-11');
  assert r.new_day and r.streak = 2 and r.bonus = 4 and r.longest_streak = 2, 'day2 ' || row_to_json(r)::text;
  -- gap: back to 1, longest stays 2
  select * into r from award_xp(u, 0, date '2026-12-14');
  assert r.streak = 1 and r.longest_streak = 2 and r.bonus = 2, 'gap ' || row_to_json(r)::text;
  -- earlier date (timezone moved back) counts as same day
  select * into r from award_xp(u, 0, date '2026-12-13');
  assert not r.new_day and r.streak = 1, 'earlier ' || row_to_json(r)::text;
  select last_active_date::text into m from profiles where user_id = u;
  assert m = '2026-12-14', 'last_active_date ' || m;

  -- approve_sign: unknown glyph rolls everything back
  begin
    perform approve_sign('22222222-2222-2222-2222-222222222222', jsonb_build_object(
      'author', 'NI', 'license', 'own',
      'items', jsonb_build_array(jsonb_build_object('text', '鬱金', 'reading', 'うこん', 'meaning', 'turmeric',
        'bbox_x', 0, 'bbox_y', 0, 'bbox_w', 10, 'bbox_h', 10, 'question_type', 'meaning', 'answer', 'turmeric'))));
    ok := false;
  exception when raise_exception then
    get stacked diagnostics m = pg_exception_detail;
    ok := m = '["鬱金"]';
  end;
  assert ok, 'unknown_characters not raised, detail ' || coalesce(m, '');
  select count(*) into n from words where text = '鬱金'; assert n = 0, 'rollback left word';
  select count(*) into n from sign_items where sign_id = '22222222-2222-2222-2222-222222222222';
  assert n = 1, 'rollback lost old items ' || n;

  -- out of bounds bbox
  begin
    perform approve_sign('22222222-2222-2222-2222-222222222222', jsonb_build_object('items', jsonb_build_array(
      jsonb_build_object('text', '出口', 'reading', 'でぐち', 'meaning', 'x',
        'bbox_x', 1100, 'bbox_y', 0, 'bbox_w', 200, 'bbox_h', 10, 'question_type', 'find', 'answer', '出口'))));
    ok := false;
  exception when invalid_parameter_value then ok := true; end;
  assert ok, 'bbox out of bounds accepted';

  -- happy path: existing word keeps its meaning/source, new word is added
  select count(*) into n from approve_sign('22222222-2222-2222-2222-222222222222', jsonb_build_object(
    'category', 'trains', 'author', 'NI', 'license', 'own',
    'reviewed_by', '00000000-0000-0000-0000-0000000000ad',
    'items', jsonb_build_array(
      jsonb_build_object('text', '出口', 'reading', 'でぐち', 'meaning', 'way out (overwrite attempt)',
        'bbox_x', 1, 'bbox_y', 2, 'bbox_w', 3, 'bbox_h', 4, 'question_type', 'meaning',
        'choices', jsonb_build_array('exit', 'entrance'), 'answer', 'exit'),
      jsonb_build_object('text', '北口', 'reading', 'きたぐち', 'meaning', 'north exit',
        'bbox_x', 5, 'bbox_y', 6, 'bbox_w', 7, 'bbox_h', 8, 'question_type', 'reading', 'answer', 'きたぐち'))))
  where not has_unknown_glyphs;
  assert n = 2, 'approve_sign rows ' || n;
  select meaning into m from words where text = '出口' and reading = 'でぐち';
  assert m not like '%overwrite attempt%', 'existing meaning overwritten: ' || m;
  select status into m from signs where id = '22222222-2222-2222-2222-222222222222';
  assert m = 'approved', 'status ' || m;
  select count(*) into n from sign_items where sign_id = '22222222-2222-2222-2222-222222222222';
  assert n = 2, 'items replaced ' || n;
  select count(*) into n from word_characters wc join words w on w.id = wc.word_id where w.text = '北口';
  assert n = 2, '北口 linked ' || n;

  insert into sign_answers (user_id, sign_item_id, correct, xp_awarded)
    select u, id, true, 5 from sign_items limit 1;
end $$;
reset role;

-- 6. Real-world media: kind, title, quads and per-character boxes ----------
do $$
declare n int; m text; ok boolean; q jsonb := '[[10,20],[60,20],[60,40],[10,40]]';
begin
  perform approve_sign('22222222-2222-2222-2222-222222222222', jsonb_build_object(
    'category', 'restaurants', 'kind', 'menu', 'title', 'Ramen shop menu', 'author', 'NI', 'license', 'own',
    'items', jsonb_build_array(jsonb_build_object('text', '出口', 'reading', 'でぐち', 'meaning', 'exit',
      'bbox_x', 10, 'bbox_y', 20, 'bbox_w', 50, 'bbox_h', 20, 'quad', q,
      'char_boxes', jsonb_build_array(
        jsonb_build_object('ch', '出', 'quad', '[[10,20],[35,20],[35,40],[10,40]]'::jsonb),
        jsonb_build_object('ch', '口', 'quad', '[[35,20],[60,20],[60,40],[35,40]]'::jsonb)),
      'question_type', 'find', 'answer', '出口'))));
  select kind || '|' || title into m from signs where id = '22222222-2222-2222-2222-222222222222';
  assert m = 'menu|Ramen shop menu', 'kind/title ' || coalesce(m, 'null');
  select count(*) into n from sign_items
   where sign_id = '22222222-2222-2222-2222-222222222222' and quad = q and jsonb_array_length(char_boxes) = 2;
  assert n = 1, 'quad/char_boxes saved ' || n;

  -- old payloads without quad still work, and leave quad null
  perform approve_sign('22222222-2222-2222-2222-222222222222', jsonb_build_object('items', jsonb_build_array(
    jsonb_build_object('text', '出口', 'reading', 'でぐち', 'meaning', 'exit',
      'bbox_x', 1, 'bbox_y', 2, 'bbox_w', 3, 'bbox_h', 4, 'question_type', 'find', 'answer', '出口'))));
  select count(*) into n from sign_items where sign_id = '22222222-2222-2222-2222-222222222222' and quad is null;
  assert n = 1, 'quad null for old payload ' || n;
  select kind into m from signs where id = '22222222-2222-2222-2222-222222222222';
  assert m = 'menu', 'kind kept when omitted ' || m;

  -- malformed shapes are rejected
  begin
    perform approve_sign('22222222-2222-2222-2222-222222222222', jsonb_build_object('items', jsonb_build_array(
      jsonb_build_object('text', '出口', 'reading', 'でぐち', 'meaning', 'exit',
        'bbox_x', 1, 'bbox_y', 2, 'bbox_w', 3, 'bbox_h', 4, 'quad', '[[1,2],[3,4]]'::jsonb,
        'question_type', 'find', 'answer', '出口'))));
    ok := false;
  exception when check_violation then ok := true; end;
  assert ok, 'three-point quad accepted';
  begin
    update signs set kind = 'billboard' where id = '22222222-2222-2222-2222-222222222222';
    ok := false;
  exception when check_violation then ok := true; end;
  assert ok, 'unknown kind accepted';
  assert public.is_char_boxes('[]'::jsonb), 'empty char_boxes valid';
  assert not public.is_quad('[[1,2],[3,4],[5,6],[-1,0]]'::jsonb), 'negative point valid';
end $$;

-- 7. Item levels from answer history ---------------------------------------
do $$
declare u uuid := '00000000-0000-0000-0000-00000000000a'; it uuid; n int;
begin
  select id into it from sign_items limit 1;
  delete from sign_answers where user_id = u and sign_item_id = it;
  assert sign_item_level(u, it) = 1, 'new item level 1';
  insert into sign_answers (user_id, sign_item_id, correct, created_at) values
    (u, it, true, now() - interval '6 min'), (u, it, true, now() - interval '5 min');
  assert sign_item_level(u, it) = 2, 'two right -> 2';
  insert into sign_answers (user_id, sign_item_id, correct, created_at) values
    (u, it, true, now() - interval '4 min'), (u, it, true, now() - interval '3 min'), (u, it, true, now() - interval '2 min');
  assert sign_item_level(u, it) = 3, 'capped at 3';
  insert into sign_answers (user_id, sign_item_id, correct, created_at) values (u, it, false, now() - interval '1 min');
  n := sign_item_level(u, it);
  assert n = 2, 'wrong drops one level, got ' || n;
end $$;

-- 8. Articles and the reading feed -----------------------------------------
insert into articles (id, slug, topic, status, sources, fact_sheet) values
  ('33333333-3333-3333-3333-333333333333', 'exit-signs', 'society', 'approved',
   '[{"outlet":"Example","title":"Exit signs","url":"https://example.com/a"}]', '{"facts":["x"]}'),
  ('44444444-4444-4444-4444-444444444444', 'draft', 'society', 'pending',
   '[{"outlet":"Example","title":"Draft","url":"https://example.com/b"}]', null);
insert into article_versions (article_id, tier, title, tokens) values
  ('33333333-3333-3333-3333-333333333333', 'beginner', '出口', '[{"text":"です"}]'),
  ('33333333-3333-3333-3333-333333333333', 'intermediate', '出口', '[{"text":"口","reading":"くち"}]'),
  ('44444444-4444-4444-4444-444444444444', 'beginner', '出口', '[{"text":"口"}]');
do $$
declare n int;
begin
  select (char_counts ->> 'kanji-51fa')::int into n from article_versions where tier = 'intermediate';
  assert n = 1, 'char_counts 出 ' || n;
  select (char_counts ->> 'kanji-53e3')::int into n from article_versions where tier = 'intermediate';
  assert n = 2, 'char_counts 口 ' || n;
  update article_versions set title = '鬱出口' where tier = 'intermediate';
  select unknown_glyphs into n from article_versions where tier = 'intermediate';
  assert n = 1, 'unknown glyph counted ' || n;
  update article_versions set title = '出口。' where tier = 'intermediate';
  select unknown_glyphs into n from article_versions where tier = 'intermediate';
  assert n = 0, 'punctuation not unknown ' || n;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$
declare r record; n int; ok boolean;
begin
  -- A has learned 出 and 口 only: intermediate (all 出口口) is readable, beginner (です) is not
  select count(*) into n from get_reading_feed(auth.uid());
  assert n = 1, 'feed shows approved articles only, got ' || n;
  select * into r from get_reading_feed(auth.uid());
  assert r.tier = 'intermediate' and not r.assisted and r.coverage = 1, 'picked ' || row_to_json(r)::text;
  -- nothing readable at 100%+: fall back to the easiest version, assisted
  select * into r from get_reading_feed(auth.uid(), 20, 1.01);
  assert r.tier = 'beginner' and r.assisted and r.coverage = 0.5, 'fallback ' || row_to_json(r)::text;
  -- learners see versions of approved articles, never the fact sheet
  select count(*) into n from article_versions; assert n = 2, 'versions visible ' || n;
  begin
    perform fact_sheet from articles limit 1;
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner read fact_sheet';
  begin
    insert into articles (slug, topic, sources) values ('x', 'life', '[{"url":"u"}]');
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner created article';
end $$;
reset role;

-- 9. Phrase cards ------------------------------------------------------------
set role service_role;
do $$
declare
  a   uuid := '00000000-0000-0000-0000-00000000000a';
  ans jsonb := '[{"id":"55555555-5555-5555-5555-555555555555","phrase_id":"sumimasen","skill":"hear","rating":3,"xp_awarded":3,"answered_at":"2026-12-27T00:00:00Z"}]';
  crd jsonb := '[{"phrase_id":"sumimasen","skill":"hear","due":"2026-12-27T00:10:00Z","stability":2.3,"difficulty":2.1,"scheduled_days":0,"learning_steps":1,"reps":1,"lapses":0,"state":1,"last_review":"2026-12-27T00:00:00Z"}]';
  n   int; ok boolean;
begin
  perform record_phrase_answers(a, ans, crd);
  -- the same answer again is refused, and takes its cards down with it
  begin
    perform record_phrase_answers(a, ans, jsonb_set(crd, '{0,reps}', '9'));
    ok := false;
  exception when unique_violation then ok := true; end;
  assert ok, 'answer recorded twice';
  select reps into n from phrase_cards where user_id = a and phrase_id = 'sumimasen' and skill = 'hear';
  assert n = 1, 'card changed by a refused answer, reps ' || n;
  -- a new answer updates the card in place
  perform record_phrase_answers(a, jsonb_set(ans, '{0,id}', '"66666666-6666-6666-6666-666666666666"'), jsonb_set(crd, '{0,reps}', '2'));
  select reps into n from phrase_cards where user_id = a and phrase_id = 'sumimasen' and skill = 'hear';
  assert n = 2, 'card not updated, reps ' || n;
  perform record_phrase_answers(a, jsonb_set(jsonb_set(ans, '{0,id}', '"77777777-7777-7777-7777-777777777777"'), '{0,phrase_id}', '"mine:木漏れ日"'),
                                jsonb_set(crd, '{0,phrase_id}', '"mine:木漏れ日"'));
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$
declare n int; ok boolean;
begin
  insert into saved_phrases (user_id, text, reading, meaning, source)
    values (auth.uid(), '木漏れ日', 'こもれび', 'sunlight through leaves', '{"kind":"video","videoId":"x"}');
  select count(*) into n from phrase_cards; assert n = 2, 'own cards ' || n;
  begin
    insert into phrase_cards (user_id, phrase_id, skill, due, stability, difficulty, state) values (auth.uid(), 'x', 'say', now(), 1, 1, 2);
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner wrote a card directly';
  begin
    perform record_phrase_answers(auth.uid(), '[]', '[]');
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner called record_phrase_answers';
  begin
    insert into saved_phrases (user_id, text, reading, meaning) values ('00000000-0000-0000-0000-00000000000b', '猫', 'ねこ', 'cat');
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'learner saved a phrase for someone else';
  -- letting a phrase go removes its cards and nothing else
  delete from saved_phrases where text = '木漏れ日';
  select count(*) into n from phrase_cards; assert n = 1, 'cards after letting go ' || n;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$
declare n int;
begin
  select count(*) into n from phrase_cards; assert n = 0, 'B sees cards of A ' || n;
  select count(*) into n from phrase_answers; assert n = 0, 'B sees answers of A ' || n;
end $$;
reset role;

-- 10. Watch: videos, words, and what only the server may touch ---------------
set role service_role;
insert into watch_cache (key, lines) values ('heard:1:abc', '[]');
insert into video_words (user_id, base, reading, meaning, rung, best) values
  ('00000000-0000-0000-0000-00000000000a', '公園', 'こうえん', 'park', 2, 2),
  ('00000000-0000-0000-0000-00000000000b', '犬', 'いぬ', 'dog', 1, 1);
-- "I know this word" moves it to the top without the XP that saying it earns.
update video_words set rung = 4 where base = '犬';
do $$
declare
  a uuid := '00000000-0000-0000-0000-00000000000a';
  b uuid := '00000000-0000-0000-0000-00000000000b';
  d date := '2026-12-27';
begin
  assert use_watch_stretch(a, d, 'heard', 2), 'first stretch';
  assert use_watch_stretch(a, d, 'heard', 2), 'second stretch';
  assert not use_watch_stretch(a, d, 'heard', 2), 'third stretch is over the limit';
  assert (select stretches from watch_usage where day = d) = 2, 'a refused stretch is not counted';
  assert use_watch_stretch(a, d, 'explained', 2), 'meanings are counted apart from subtitles';
  assert use_watch_stretch(b, d, 'heard', 2), 'limits are per learner';
  assert use_watch_stretch(a, d + 1, 'heard', 2), 'and per day';
  assert not use_watch_stretch(a, d + 2, 'heard', 0), 'a limit of zero allows nothing';

  perform return_watch_stretch(a, d, 'heard');
  assert use_watch_stretch(a, d, 'heard', 2), 'a stretch given back can be used again';
  assert not use_watch_stretch(a, d, 'heard', 2), 'but only once';
  perform return_watch_stretch(b, d, 'heard');
  perform return_watch_stretch(b, d, 'heard');
  assert (select stretches from watch_usage where user_id = b and day = d) = 0, 'giving back stops at zero';
end $$;

-- A sitting is saved all at once: place, words and XP.
do $$
declare
  a     uuid := '00000000-0000-0000-0000-00000000000a';
  film  text := 'dQw4w9WgXcQ';
  one   uuid := '11111111-1111-4111-8111-111111111111';
  day   date := '2027-01-05';
  said  jsonb := '[{"base":"公園","reading":"こうえん","meaning":"park","rung":3,"best":3,"seen":1,"said":1,"missed":0,"at_ms":900,"was":0},
                   {"base":"駅","reading":"えき","meaning":"station","rung":1,"best":0,"seen":1,"said":0,"missed":0,"at_ms":null,"was":null}]';
  v     watched_videos%rowtype;
  xp0   int;
  xp1   int;
  n     int;
  ok    boolean;
begin
  perform award_xp(a, 0, day);
  select xp into xp0 from profiles where user_id = a;

  n := save_watching(a, film, '{"title":"A walk","position_ms":1500,"script":[{"start":0,"end":2000,"text":"公園です"}]}', array[one], said, 3, null, day);
  assert n = 3, 'a first save gives the XP for its words, got ' || coalesce(n::text, 'null');
  select * into v from watched_videos where user_id = a;
  assert v.title = 'A walk' and v.position_ms = 1500 and jsonb_array_length(v.script) = 1 and v.finished_at is null, 'the place is saved';
  assert (select rung from video_words where user_id = a and base = '公園') = 3, 'a word moved up';
  assert (select count(*) from video_words where user_id = a) = 2, 'a new word was added';

  -- The same batch again, or words that moved in the meantime: nothing happens.
  assert save_watching(a, film, '{"position_ms":1}', array[one], '[]', 3, null, day) is null, 'a batch counts once';
  assert save_watching(a, film, '{"position_ms":1}', array[gen_random_uuid()], said, 3, null, day) is null, 'another device was faster';
  assert (select position_ms from watched_videos where user_id = a) = 1500, 'and then nothing is saved';

  -- What isn't mentioned stays, and null empties.
  assert save_watching(a, film, '{"channel":"Hana","script":null,"fixes":[{"start":0,"text":"公園だよ"},{"start":2000,"text":""}]}', '{}', '[]', 0, null, day) = 0, 'a save without words';
  select * into v from watched_videos where user_id = a;
  assert v.title = 'A walk' and v.channel = 'Hana' and v.script is null and jsonb_array_length(v.fixes) = 2, 'only what was sent changed';

  -- The end of a scene pays once.
  assert save_watching(a, 'park', '{"position_ms":0}', '{}', '[]', 0, 10, day) = 10, 'the end of a scene';
  assert save_watching(a, 'park', '{}', '{}', '[]', 0, 10, day) = 0, 'reached again';
  select xp into xp1 from profiles where user_id = a;
  assert xp1 = xp0 + 13, 'XP in the profile, got ' || xp1 - xp0;

  for n in 1..60 loop perform save_watching(a, film, '{}', array[gen_random_uuid()], '[]', 0, null, day); end loop;
  assert (select cardinality(saves) from watched_videos where user_id = a and video_id = film) = 50, 'only the newest ids are kept';

  begin
    perform save_watching(a, film, '{"fixes":{"start":0}}', '{}', '[]', 0, null, day);
    ok := false;
  exception when check_violation then ok := true; end;
  assert ok, 'took corrections that are not a list';
  begin
    perform save_watching(a, 'not a video id', '{}', '{}', '[]', 0, null, day);
    ok := false;
  exception when check_violation then ok := true; end;
  assert ok, 'took a bad video id';
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$
declare n int; ok boolean;
begin
  select count(*) into n from watched_videos; assert n = 2, 'sees own films, got ' || n;
  begin
    insert into watched_videos (user_id, video_id, finished_at) values (auth.uid(), 'konbini', now());
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'finished a scene without the server';
  begin
    delete from watched_videos;
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'forgot a finished scene, to be paid again';

  select count(*) into n from video_words; assert n = 2, 'sees own words only, got ' || n;
  begin
    update video_words set rung = 4, best = 4;
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'moved own word up without saying it';
  begin
    delete from video_words;
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'forgot a word, to be paid again';
  begin
    perform save_watching(auth.uid(), 'park', '{}', '{}', '[]', 500, null, '2027-01-05');
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'called the saving function';
  begin
    perform 1 from watch_cache;
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'read the subtitle cache';
  begin
    perform use_watch_stretch(auth.uid(), '2026-12-27', 'heard', 100);
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'called a server function';
  begin
    perform return_watch_stretch(auth.uid(), '2026-12-27', 'heard');
    ok := false;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'gave themselves a stretch back';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$
declare n int;
begin
  select count(*) into n from watched_videos; assert n = 0, 'another learner''s shelf is private';
end $$;
reset role;

select tier, count(*) as modules, sum(n) as characters
from (select m.tier, m.sort_order, count(c.id) n from modules m join characters c on c.module_id = m.id group by m.id) t
group by tier order by min(sort_order);
\echo 'all checks passed'
