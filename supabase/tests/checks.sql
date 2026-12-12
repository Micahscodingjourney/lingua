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
  -- uploads only into own folder, only pending
  insert into signs (storage_path, width, height, category, license, author, uploaded_by)
    values ('uploads/' || auth.uid() || '/a.jpg', 100, 100, 'grocery', 'own', 'A', auth.uid());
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
  insert into storage.objects (bucket_id, name) values ('signs', 'uploads/' || auth.uid() || '/a.jpg');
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

select tier, count(*) as modules, sum(n) as characters
from (select m.tier, m.sort_order, count(c.id) n from modules m join characters c on c.module_id = m.id group by m.id) t
group by tier order by min(sort_order);
\echo 'all checks passed'
