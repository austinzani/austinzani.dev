-- The words of a name can come in any order, and names where they start a word
-- come first, so "A.J." finds A.J. Brown before Najee Harris. Case and
-- punctuation still don't matter.
CREATE OR REPLACE FUNCTION public.player_search(
  name_query text DEFAULT NULL, position_filter text DEFAULT NULL,
  page_size integer DEFAULT 24, page_offset integer DEFAULT 0
)
RETURNS TABLE (
  player_id bigint, player_name text, "position" text, headshot_path text, nfl_team text,
  start_points numeric, starts bigint, managers bigint, best_finish bigint, best_finish_year bigint,
  total_count bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH query_word AS (
    SELECT word, ' ' || regexp_replace(word, '(.)(?=.)', '\1 ?', 'g') AS at_word_start
    FROM (
      SELECT regexp_replace(part, '[^a-z0-9]', '', 'g') AS word
      FROM regexp_split_to_table(lower(coalesce(name_query, '')), '\s+') AS part
    ) w
    WHERE word <> ''
  ), whole AS (
    -- Letters may run over a space, so "dj" and "d j" both find "D.J." and "dst" finds "D/ST".
    SELECT ' ' || regexp_replace(regexp_replace(lower(coalesce(name_query, '')), '[^a-z0-9]', '', 'g'), '(.)(?=.)', '\1 ?', 'g') AS at_word_start
  ), found AS (
    SELECT p.id, p.name, p.position, p.headshot_path, s.points, s.starts, s.managers, count(*) OVER () AS total,
      n.words ~ whole.at_word_start
        OR NOT EXISTS (SELECT 1 FROM query_word q WHERE n.words !~ q.at_word_start) AS starts_word
    FROM (
      SELECT l.player_id, sum(l.points) AS points, count(*) AS starts, count(DISTINCT t.manager) AS managers
      FROM lineup_entry l JOIN team t ON t.id = l.team_id
      WHERE l.is_starter AND l.player_id IS NOT NULL GROUP BY l.player_id
    ) s
    JOIN player p ON p.id = s.player_id
    CROSS JOIN LATERAL (
      SELECT ' ' || regexp_replace(regexp_replace(lower(p.name), '[''.]', '', 'g'), '[^a-z0-9]+', ' ', 'g') AS words
    ) n
    CROSS JOIN whole
    WHERE (position_filter IS NULL OR p.position = position_filter)
      AND NOT EXISTS (SELECT 1 FROM query_word q WHERE strpos(replace(n.words, ' ', ''), q.word) = 0)
    ORDER BY starts_word DESC, s.points DESC, p.id
    LIMIT least(greatest(page_size, 0), 100) OFFSET greatest(page_offset, 0)
  ), best AS (
    SELECT DISTINCT ON (f.player_id) f.player_id, f.finish, f.year
    FROM player_season_finish f
    WHERE position_filter IS NULL OR f.position = position_filter
    ORDER BY f.player_id, f.finish, f.year DESC
  )
  SELECT f.id, f.name, f.position, f.headshot_path, player_nfl_team(f.id),
    f.points, f.starts, f.managers, b.finish, b.year, f.total
  FROM found f LEFT JOIN best b ON b.player_id = f.id
  ORDER BY f.starts_word DESC, f.points DESC, f.id
$$;
