-- Hot Dog Punishment (AUS-1934): dog_log insert hardening, Meal Window
-- trigger, open-Sentence uniqueness and the hot-dogs storage insert policy.
-- Run with `supabase test db` against a local stack.
BEGIN;
SELECT plan(24);

-- Fixtures (as postgres) ------------------------------------------------------
INSERT INTO auth.users (id, aud, role, email)
VALUES
  ('00000000-0000-4000-8000-00000000d091', 'authenticated', 'authenticated', 'gobbler@example.test'),
  ('00000000-0000-4000-8000-00000000d092', 'authenticated', 'authenticated', 'member@example.test');
INSERT INTO public.leagues (slug, name) VALUES ('hot-dog-test', 'Hot Dog Test');
INSERT INTO public.manager (id, name) VALUES (90901, 'Gobbler'), (90902, 'Member');
INSERT INTO public.league_memberships (league_id, user_id, manager_id)
SELECT l.id, u.user_id, u.manager_id
FROM public.leagues l,
     (VALUES ('00000000-0000-4000-8000-00000000d091'::uuid, 90901),
             ('00000000-0000-4000-8000-00000000d092'::uuid, 90902)) AS u(user_id, manager_id)
WHERE l.slug = 'hot-dog-test';
INSERT INTO public.season (year, divisions, playoff_team_count, regular_season_weeks, teams)
VALUES (2098, 1, 4, 14, '{}'), (2099, 1, 4, 14, '{}');
INSERT INTO public.hot_dog_sentence (id, season, manager_id, chestnut_number)
VALUES (9090, 2099, 90901, 66);

-- One open Sentence ------------------------------------------------------------
SELECT throws_ok(
  $$INSERT INTO public.hot_dog_sentence (season, manager_id, chestnut_number) VALUES (2098, 90902, 66)$$,
  '23505', NULL, 'a second open Sentence is rejected'
);

-- Window edges via a direct connection (empty claims, backfilled times) --------
SET LOCAL request.jwt.claims = '';
INSERT INTO public.dog_log (sentence_id, dog_count, submitted_at)
VALUES
  (9090, 1, '2026-12-08 04:59:59 America/New_York'),
  (9090, 1, '2026-12-08 05:00:00 America/New_York'),
  (9090, 1, '2026-12-08 10:59:59 America/New_York'),
  (9090, 1, '2026-12-08 11:00:00 America/New_York'),
  (9090, 1, '2026-12-08 15:59:59 America/New_York'),
  (9090, 1, '2026-12-08 16:00:00 America/New_York'),
  (9090, 1, '2026-12-08 22:59:59 America/New_York'),
  (9090, 1, '2026-12-08 23:00:00 America/New_York');

SELECT results_eq(
  $$SELECT coalesce(meal, '-') FROM public.dog_log WHERE sentence_id = 9090 ORDER BY submitted_at$$,
  $$VALUES ('-'), ('breakfast'), ('breakfast'), ('lunch'), ('lunch'), ('dinner'), ('dinner'), ('-')$$,
  'Meal Window edges: 05/11/16 open, 11/16/23 close'
);
SELECT is(
  (SELECT count(*)::int FROM public.dog_log WHERE sentence_id = 9090 AND meal_date = '2026-12-08'),
  8, 'meal_date is the Eastern date'
);
SELECT is(
  (SELECT started_at FROM public.hot_dog_sentence WHERE id = 9090),
  '2026-12-08 04:59:59 America/New_York'::timestamptz,
  'started_at is the earliest Dog Log'
);
INSERT INTO public.dog_log (sentence_id, dog_count, submitted_at)
VALUES (9090, 1, '2026-12-07 12:00:00 America/New_York');
SELECT is(
  (SELECT started_at FROM public.hot_dog_sentence WHERE id = 9090),
  '2026-12-07 12:00:00 America/New_York'::timestamptz,
  'an earlier backfilled Dog Log moves started_at back'
);
RESET request.jwt.claims;

-- Raw uploads present in storage (as postgres).
INSERT INTO storage.objects (bucket_id, name)
VALUES
  ('hot-dogs', '9090/3f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov'),
  ('hot-dogs', '9090/4f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/video.mp4');

-- As the Glizzy Gobbler ----------------------------------------------------------
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000d091","role":"authenticated"}';

SELECT throws_ok(
  $$INSERT INTO public.dog_log (sentence_id, dog_count, original_path)
    VALUES (9090, 2, '9090/5f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov')$$,
  '42501', NULL, 'Dog Log without its storage object is rejected'
);
SELECT throws_ok(
  $$INSERT INTO public.dog_log (sentence_id, dog_count)
    VALUES (9090, 2)$$,
  '42501', NULL, 'Dog Log without original_path is rejected'
);
SELECT throws_ok(
  $$INSERT INTO public.dog_log (sentence_id, dog_count, original_path)
    VALUES (9090, 2, '9090/4f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/video.mp4')$$,
  '42501', NULL, 'Dog Log pointing at a non-original object is rejected'
);
SELECT throws_ok(
  $$INSERT INTO public.dog_log (sentence_id, dog_count, original_path, status)
    VALUES (9090, 2, '9090/3f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov', 'ready')$$,
  '42501', NULL, 'setting status is permission denied'
);
SELECT throws_ok(
  $$INSERT INTO public.dog_log (sentence_id, dog_count, original_path, meal, meal_date)
    VALUES (9090, 2, '9090/3f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov', 'lunch', '2026-12-08')$$,
  '42501', NULL, 'setting meal columns is permission denied'
);
SELECT throws_ok(
  $$INSERT INTO public.dog_log (sentence_id, dog_count, original_path, submitted_at)
    VALUES (9090, 2, '9090/3f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov', '2026-12-08 12:00 America/New_York')$$,
  '42501', NULL, 'setting submitted_at is permission denied'
);
SELECT lives_ok(
  $$INSERT INTO public.dog_log (sentence_id, dog_count, original_path)
    VALUES (9090, 2, '9090/3f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov')$$,
  'Dog Log with its storage object is accepted'
);
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name, metadata)
    VALUES ('hot-dogs', '9090/6f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/video.mp4', '{"mimetype":"video/mp4"}')$$,
  '42501', NULL, 'Gobbler cannot pre-create video.mp4'
);
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name)
    VALUES ('hot-dogs', '9090/6f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/poster.jpg')$$,
  '42501', NULL, 'Gobbler cannot pre-create poster.jpg'
);
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name, metadata)
    VALUES ('hot-dogs', '9090/x/6f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov', '{"mimetype":"video/quicktime"}')$$,
  '42501', NULL, 'Gobbler cannot upload at an extra folder level'
);
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name, metadata)
    VALUES ('hot-dogs', '9091/6f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov', '{"mimetype":"video/quicktime"}')$$,
  '42501', NULL, 'Gobbler cannot upload under another Sentence'
);
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name, metadata)
    VALUES ('hot-dogs', '9090/6f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.jpg', '{"mimetype":"image/jpeg"}')$$,
  '42501', NULL, 'Gobbler cannot upload a non-video original'
);
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name)
    VALUES ('hot-dogs', '9090/6f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mp4')$$,
  '42501', NULL, 'Gobbler cannot upload without a declared mimetype'
);
SELECT lives_ok(
  $$INSERT INTO storage.objects (bucket_id, name, metadata)
    VALUES ('hot-dogs', '9090/6f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mp4', '{"mimetype":"video/mp4"}')$$,
  'Gobbler can upload original.{ext} in the open Sentence'
);
RESET role;

-- The Gobbler's own insert gets the arrival time, not a backfill.
SELECT ok(
  (SELECT submitted_at = now() FROM public.dog_log
   WHERE original_path = '9090/3f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov'),
  'a signed-in insert is stamped with now()'
);

-- As another league member ------------------------------------------------------
INSERT INTO storage.objects (bucket_id, name)
VALUES ('hot-dogs', '9090/7f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov');
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000d092","role":"authenticated"}';
SELECT throws_ok(
  $$INSERT INTO public.dog_log (sentence_id, dog_count, original_path)
    VALUES (9090, 2, '9090/7f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov')$$,
  '42501', NULL, 'a member who is not the Gobbler cannot log a dog'
);
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name, metadata)
    VALUES ('hot-dogs', '9090/8f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b/original.mov', '{"mimetype":"video/quicktime"}')$$,
  '42501', NULL, 'a member who is not the Gobbler cannot upload'
);
SELECT is(
  (SELECT count(*)::int FROM public.dog_log WHERE sentence_id = 9090),
  10, 'members read every Dog Log'
);
RESET role;

-- Bucket MIME types allow the bot's poster.
SELECT is(
  (SELECT allowed_mime_types FROM storage.buckets WHERE id = 'hot-dogs'),
  ARRAY['video/*', 'image/jpeg'], 'bucket allows video/* and image/jpeg'
);

SELECT * FROM finish();
ROLLBACK;
