-- Read queries for the fantasy history pages.
-- "Season points" and "finish" always cover the league's own season: NFL weeks
-- after it ended never count. A manager's points are only from their starts.
-- MATERIALIZED below stops the planner ranking every player again for each row.
-- Where the season is optional, filtering that step by it picks a far slower plan.

-- One row per player per NFL week, with the official score where the league has
-- one and our calculation everywhere else.
CREATE VIEW public.player_week_points WITH (security_invoker = true) AS
SELECT w.year::bigint AS year, w.week, w.player_id, w.nfl_team,
  coalesce(l.points, w.calculated_points) AS points
FROM public.player_week w
JOIN public.season s ON s.year = w.year AND w.week <= least(s.current_week, s.total_weeks)
LEFT JOIN (
  SELECT t.year, e.week, e.player_id, e.points
  FROM public.lineup_entry e JOIN public.team t ON t.id = e.team_id
) l ON l.year = w.year AND l.week = w.week AND l.player_id = w.player_id;
COMMENT ON VIEW public.player_week_points IS 'Stops at the league''s last week, or the current week of a season in progress.';

-- finish 4 for a WR is WR4: the rank among every NFL player at the position.
CREATE VIEW public.player_season_finish WITH (security_invoker = true) AS
SELECT w.year, w.player_id, p.position, count(*) AS games, sum(w.points) AS points,
  rank() OVER (PARTITION BY w.year, p.position ORDER BY sum(w.points) DESC) AS finish
FROM public.player_week_points w
JOIN public.player p ON p.id = w.player_id
GROUP BY w.year, w.player_id, p.position;

-- One row per team: how its season ended and how it scored against the league.
CREATE VIEW public.team_season WITH (security_invoker = true) AS
WITH average AS (
  SELECT year, avg(points_for) AS points FROM public.manager_game WHERE is_regular_season GROUP BY year
), scoring AS (
  SELECT year, manager_id, avg(points_for) AS points FROM public.manager_game WHERE is_regular_season GROUP BY year, manager_id
), knocked_out AS (
  SELECT g.year, g.manager_id, max(g.week) AS week
  FROM public.manager_game g WHERE g.is_playoff_game AND g.opponent_id IS NOT NULL AND NOT g.won GROUP BY g.year, g.manager_id
), place_game AS (
  -- Teams knocked out in the same round play each other for the places below.
  SELECT DISTINCT ON (g.year, g.manager_id) g.year, g.manager_id, g.week, g.won, a.week AS round
  FROM public.manager_game g
  JOIN public.game raw ON raw.year = g.year AND raw.week = g.week AND raw.home_team IN (g.manager_id, g.opponent_id)
  JOIN knocked_out a ON a.year = g.year AND a.manager_id = g.manager_id
  JOIN knocked_out b ON b.year = g.year AND b.manager_id = g.opponent_id AND b.week = a.week
  WHERE raw.is_playoffs AND NOT raw.is_winners_bracket AND NOT g.is_toilet_bowl
  ORDER BY g.year, g.manager_id, g.week DESC
), place AS (
  -- Three teams can lose in the first round. Whoever lost their last game first is lowest.
  SELECT year, manager_id, row_number() OVER (PARTITION BY year, round ORDER BY won DESC, week DESC) AS in_round
  FROM place_game
)
SELECT t.id AS team_id, t.year, t.manager AS manager_id, t.team_name, t.logo_path, t.playoff_seed,
  t.made_playoffs, t.transactions, t.trades,
  scoring.points AS points_per_game, average.points AS league_points_per_game,
  CASE
    WHEN s.status IN ('upcoming', 'regular_season') THEN NULL
    WHEN NOT t.made_playoffs THEN 'missed_playoffs'
    WHEN s.status = 'complete' AND s.champ = t.manager THEN 'champion'
    WHEN k.week IS NULL THEN 'still_playing'
    WHEN k.week = s.total_weeks THEN 'lost_final'
    WHEN k.week = s.total_weeks - 1 THEN 'lost_semifinal'
    ELSE 'lost_first_round'
  END AS playoff_result,
  CASE
    WHEN s.status <> 'complete' THEN NULL
    WHEN s.champ = t.manager THEN 1
    WHEN k.week = s.total_weeks THEN 2
    WHEN k.week = s.total_weeks - 1 THEN 2 + place.in_round
    WHEN k.week < s.total_weeks - 1 THEN 4 + place.in_round
  END AS place,
  coalesce(s.status = 'complete' AND s.toilet_bowl_loser = t.manager, false) AS is_toilet_bowl_loser
FROM public.team t
JOIN public.season s ON s.year = t.year
LEFT JOIN average ON average.year = t.year
LEFT JOIN scoring ON scoring.year = t.year AND scoring.manager_id = t.manager
LEFT JOIN knocked_out k ON k.year = t.year AND k.manager_id = t.manager
LEFT JOIN place ON place.year = t.year AND place.manager_id = t.manager;

-- Moves and trades by year. The moves themselves were only saved from 2018 on.
-- Before that, ESPN counted a trade once for each of its two teams.
CREATE VIEW public.season_moves WITH (security_invoker = true) AS
SELECT t.year,
  CASE WHEN t.year >= 2018 THEN (
    SELECT count(*) FROM public.transaction x WHERE x.year = t.year AND x.type = 'trade' AND x.status = 'complete'
  ) ELSE sum(t.trades) / 2 END AS trades,
  sum(t.transactions) AS moves, t.year >= 2018 AS moves_known
FROM public.team t GROUP BY t.year;
COMMENT ON VIEW public.season_moves IS 'For 2011-18, moves counts pickups only. From 2019 on it also counts drops with no pickup.';

REVOKE ALL ON public.player_week_points, public.player_season_finish, public.team_season, public.season_moves FROM anon, authenticated;
GRANT SELECT ON public.player_week_points, public.player_season_finish, public.team_season, public.season_moves TO anon, authenticated, service_role;

-- Level games were settled by ESPN, so the scores alone don't say who won.
CREATE OR REPLACE VIEW public.game_detail WITH (security_invoker = true) AS
SELECT g.week, g.year, g.home_score, g.away_score,
  hm.name AS home_manager_name, ht.team_name AS home_team, ht.logo AS home_logo, g.home_seed,
  am.name AS away_manager_name, at.team_name AS away_team, at.logo AS away_logo, g.away_seed,
  g.is_playoffs, g.is_winners_bracket, g.is_toilet_bowl, g.is_bye_week,
  CASE h.high_point_manager WHEN g.away_team THEN am.name WHEN g.home_team THEN hm.name END AS high_point,
  CASE h.low_point_manager WHEN g.away_team THEN am.name WHEN g.home_team THEN hm.name END AS low_point,
  g.home_team AS home_manager_id, g.away_team AS away_manager_id,
  ht.id AS home_team_id, at.id AS away_team_id,
  ht.logo_path AS home_logo_path, at.logo_path AS away_logo_path,
  g.winning_team AS winning_manager_id
FROM public.game g
JOIN public.manager hm ON hm.id = g.home_team
LEFT JOIN public.manager am ON am.id = g.away_team
LEFT JOIN public.team ht ON ht.manager = g.home_team AND ht.year = g.year
LEFT JOIN public.team at ON at.manager = g.away_team AND at.year = g.year
LEFT JOIN public.high_point h ON h.year = g.year AND h.week = g.week;

-- ---------------------------------------------------------------------------
-- League home
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.league_standings()
RETURNS TABLE (
  id bigint, name text, is_active boolean,
  total_games bigint, total_wins bigint, total_ties bigint, win_pct numeric,
  playoff_games bigint, playoff_wins bigint, playoff_trips bigint, total_seasons bigint,
  points_vs_average numeric, high_point_weeks bigint, low_point_weeks bigint,
  transactions bigint, moves_per_season numeric, trades bigint,
  title_years bigint[], toilet_bowl_years bigint[]
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH average AS (
    SELECT year, avg(points_for) AS points FROM manager_game WHERE is_regular_season GROUP BY year
  ), scoring AS (
    SELECT g.manager_id, avg(g.points_for - a.points) AS above
    FROM manager_game g JOIN average a ON a.year = g.year
    WHERE g.is_regular_season GROUP BY g.manager_id
  )
  SELECT a.id, a.name, a.is_active, a.total_games, a.total_wins, a.total_ties,
    round((a.total_wins + a.total_ties / 2.0) / nullif(a.total_games, 0), 4),
    a.playoff_games, a.playoff_wins, a.playoff_births, a.total_seasons,
    round(s.above::numeric, 2), a.high_point_weeks, a.low_point_weeks,
    a.transactions, round(a.transactions::numeric / nullif(a.total_seasons, 0), 1), a.trades,
    ARRAY(SELECT year FROM season WHERE champ = a.id AND status = 'complete' ORDER BY year),
    ARRAY(SELECT year FROM season WHERE toilet_bowl_loser = a.id AND status = 'complete' ORDER BY year)
  FROM all_time() a
  LEFT JOIN scoring s ON s.manager_id = a.id
  ORDER BY 7 DESC NULLS LAST, a.name
$$;

-- Top five for each record. Game records cover everyone who ever played,
-- manager records only current managers.
CREATE FUNCTION public.league_records()
RETURNS TABLE (
  record text, place bigint, manager_id bigint, manager_name text, value numeric,
  year bigint, week bigint, points numeric, opponent_id bigint, opponent_name text, opponent_points numeric,
  title_years bigint[], trades bigint, total_seasons bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH played AS (
    SELECT g.*, m.name, o.name AS opponent
    FROM manager_game g JOIN manager m ON m.id = g.manager_id JOIN manager o ON o.id = g.opponent_id
    WHERE NOT g.is_bye_week AND g.points_for > 0
  ), game_records AS (
    SELECT r.record, p.*, r.value,
      row_number() OVER (PARTITION BY r.record ORDER BY r.sort DESC, p.year, p.week, p.manager_id) AS place
    FROM played p CROSS JOIN LATERAL (VALUES
      ('highest_score', true, p.points_for, p.points_for),
      ('lowest_score', true, p.points_for, -p.points_for),
      ('biggest_win', p.won, p.points_for - p.points_against, p.points_for - p.points_against),
      ('best_score_in_loss', NOT p.won AND NOT p.tied, p.points_for, p.points_for)
    ) AS r(record, counts, value, sort)
    WHERE r.counts
  ), manager_records AS (
    SELECT r.record, s.*, r.value,
      row_number() OVER (PARTITION BY r.record ORDER BY r.sort DESC, s.win_pct DESC, s.name) AS place
    FROM league_standings() s CROSS JOIN LATERAL (VALUES
      ('most_titles', cardinality(s.title_years), cardinality(s.title_years)),
      ('most_playoff_trips', s.playoff_trips, s.playoff_trips),
      ('most_high_weeks', s.high_point_weeks, s.high_point_weeks),
      ('most_low_weeks', s.low_point_weeks, s.low_point_weeks),
      ('most_moves', s.moves_per_season, s.moves_per_season),
      ('fewest_moves', s.moves_per_season, -s.moves_per_season)
    ) AS r(record, value, sort)
    WHERE s.is_active
  )
  SELECT g.record, g.place, g.manager_id, g.name, round(g.value::numeric, 2), g.year, g.week,
    round(g.points_for::numeric, 2), g.opponent_id, g.opponent, round(g.points_against::numeric, 2),
    NULL::bigint[], NULL::bigint, NULL::bigint
  FROM game_records g WHERE g.place <= 5
  UNION ALL
  SELECT m.record, m.place, m.id, m.name, m.value, NULL, NULL, NULL, NULL, NULL, NULL,
    m.title_years, m.trades, m.total_seasons
  FROM manager_records m WHERE m.place <= 5
  ORDER BY 1, 2
$$;

-- ---------------------------------------------------------------------------
-- Season and manager pages
-- ---------------------------------------------------------------------------

-- The NFL team a player finished that season on, or their latest one.
CREATE FUNCTION public.player_nfl_team(player bigint, season_year bigint DEFAULT NULL)
RETURNS text LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT nfl_team FROM player_week
  WHERE player_id = player AND nfl_team IS NOT NULL
    AND (season_year IS NULL OR (year = season_year
      AND week <= (SELECT least(current_week, total_weeks) FROM season WHERE season.year = season_year)))
  ORDER BY year DESC, week DESC LIMIT 1
$$;

-- Each team's best players by points from that team's starts. Pass a season for
-- every team in it, or a manager for all of their seasons.
CREATE FUNCTION public.team_top_players(season_year integer DEFAULT NULL, manager_id integer DEFAULT NULL, top_count integer DEFAULT 3)
RETURNS TABLE (
  year bigint, team_id bigint, team_manager_id bigint, place bigint,
  player_id bigint, player_name text, "position" text, headshot_path text, nfl_team text,
  starts bigint, start_points numeric, season_points numeric, finish bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH started AS (
    SELECT t.year, t.id AS team_id, t.manager, l.player_id, count(*) AS starts, sum(l.points) AS points,
      row_number() OVER (PARTITION BY t.id ORDER BY sum(l.points) DESC, l.player_id) AS place
    FROM team t JOIN lineup_entry l ON l.team_id = t.id
    WHERE l.is_starter AND l.player_id IS NOT NULL
      AND (season_year IS NULL OR t.year = season_year)
      AND (team_top_players.manager_id IS NULL OR t.manager = team_top_players.manager_id)
    GROUP BY t.id, l.player_id
  ), finishes AS MATERIALIZED (
    SELECT * FROM player_season_finish
  )
  SELECT s.year, s.team_id, s.manager, s.place, p.id, p.name, p.position, p.headshot_path,
    player_nfl_team(p.id, s.year), s.starts, s.points, f.points, f.finish
  FROM started s
  JOIN player p ON p.id = s.player_id
  LEFT JOIN finishes f ON f.year = s.year AND f.player_id = s.player_id
  WHERE s.place <= top_count
  ORDER BY s.year DESC, s.team_id, s.place
$$;

-- A manager's best players over all their seasons, from their starts only.
CREATE FUNCTION public.manager_top_players(manager_id integer, top_count integer DEFAULT 10)
RETURNS TABLE (
  place bigint, player_id bigint, player_name text, "position" text, headshot_path text, nfl_team text,
  starts bigint, start_points numeric, seasons jsonb
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH by_season AS (
    SELECT l.player_id, t.year, count(*) AS starts, sum(l.points) AS points
    FROM team t JOIN lineup_entry l ON l.team_id = t.id
    WHERE t.manager = manager_top_players.manager_id AND l.is_starter AND l.player_id IS NOT NULL
    GROUP BY l.player_id, t.year
  ), best AS (
    SELECT b.player_id, sum(b.starts)::bigint AS starts, sum(b.points) AS points,
      row_number() OVER (ORDER BY sum(b.points) DESC, b.player_id) AS place
    FROM by_season b GROUP BY b.player_id
  ), finishes AS MATERIALIZED (
    SELECT * FROM player_season_finish
  )
  SELECT b.place, p.id, p.name, p.position, p.headshot_path, player_nfl_team(p.id), b.starts, b.points, y.seasons
  FROM best b
  JOIN player p ON p.id = b.player_id
  JOIN (
    SELECT s.player_id, jsonb_agg(jsonb_build_object('year', s.year, 'starts', s.starts, 'start_points', s.points,
      'season_points', f.points, 'finish', f.finish) ORDER BY s.year) AS seasons
    FROM by_season s LEFT JOIN finishes f ON f.year = s.year AND f.player_id = s.player_id
    GROUP BY s.player_id
  ) y ON y.player_id = b.player_id
  WHERE b.place <= top_count
  ORDER BY b.place
$$;

-- ---------------------------------------------------------------------------
-- Matchup
-- ---------------------------------------------------------------------------
DROP FUNCTION public.matchup_box_score(integer, integer, integer);
CREATE FUNCTION public.matchup_box_score(season_year integer, selected_week integer, manager_id integer)
RETURNS TABLE (
  team_id bigint, manager_id_out bigint, is_home boolean, player_id bigint, player_name text,
  "position" text, slot text, is_starter boolean, points numeric, headshot_path text,
  certainty text, evidence text, options jsonb,
  nfl_team text, opponent text, season_points numeric, finish bigint, stats jsonb
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH g AS (
    SELECT home_team, away_team FROM game
    WHERE year = season_year AND week = selected_week
      AND matchup_box_score.manager_id IN (home_team, away_team)
  ), finishes AS MATERIALIZED (
    SELECT * FROM player_season_finish WHERE year = season_year
  )
  SELECT t.id, t.manager, t.manager = g.home_team, l.player_id, p.name,
    coalesce(l.position, p.position), l.slot, l.is_starter, l.points, p.headshot_path,
    l.certainty, l.evidence, l.options,
    coalesce(w.nfl_team, player_nfl_team(p.id, season_year)), w.opponent, f.points, f.finish,
    jsonb_strip_nulls(to_jsonb(w) - ARRAY['player_id', 'year', 'week', 'nfl_team', 'opponent', 'calculated_points', 'source'])
  FROM g
  JOIN team t ON t.year = season_year AND t.manager IN (g.home_team, g.away_team)
  JOIN lineup_entry l ON l.team_id = t.id AND l.week = selected_week
  LEFT JOIN player p ON p.id = l.player_id
  LEFT JOIN player_week w ON w.player_id = l.player_id AND w.year = season_year AND w.week = selected_week
  LEFT JOIN finishes f ON f.player_id = l.player_id
  ORDER BY (t.manager = g.home_team) DESC, l.is_starter DESC, l.id
$$;

-- ---------------------------------------------------------------------------
-- Player pages
-- ---------------------------------------------------------------------------

-- Every week of a player's season and who had them, ending with the league's.
CREATE OR REPLACE FUNCTION public.player_season(player bigint, season_year integer)
RETURNS TABLE (
  week smallint, nfl_team text, opponent text, points numeric,
  team_id bigint, manager_id bigint, manager_name text, team_name text,
  is_starter boolean, certainty text, stats jsonb
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH held AS (
    SELECT l.week, l.points, l.is_starter, l.certainty, t.id AS team_id, t.manager, t.team_name
    FROM lineup_entry l JOIN team t ON t.id = l.team_id
    WHERE l.player_id = player AND t.year = season_year
  )
  SELECT coalesce(w.week, h.week), w.nfl_team, w.opponent, coalesce(h.points, w.calculated_points),
    h.team_id, h.manager, m.name, h.team_name, h.is_starter, h.certainty,
    jsonb_strip_nulls(to_jsonb(w) - ARRAY['player_id', 'year', 'week', 'nfl_team', 'opponent', 'calculated_points', 'source'])
  FROM (
    SELECT * FROM player_week
    WHERE player_id = player AND year = season_year
      AND week <= (SELECT least(s.current_week, s.total_weeks) FROM season s WHERE s.year = season_year)
  ) w
  FULL JOIN held h ON h.week = w.week
  LEFT JOIN manager m ON m.id = h.manager
  ORDER BY 1
$$;

-- One row per season and team, in the order the teams had the player. The
-- season_ columns repeat on each row. Team is null when nobody had them.
-- Without full rosters (before 2018), weeks are weeks started, and the bench
-- and no-team points can't be told apart: use season_unstarted_points.
DROP FUNCTION public.player_career(bigint);
CREATE FUNCTION public.player_career(player bigint)
RETURNS TABLE (
  year bigint, "position" text, nfl_team text, season_games bigint, season_points numeric, finish bigint,
  full_rosters_known boolean,
  team_id bigint, manager_id bigint, manager_name text, team_name text, logo_path text,
  weeks smallint[], starts bigint, start_points numeric, inferred_starts bigint, best_start numeric,
  bench_weeks bigint, bench_points numeric,
  acquired_by text, acquired_week smallint, draft_round smallint, draft_pick smallint,
  from_manager_id bigint, from_manager_name text, waiver_bid smallint,
  season_start_points numeric, season_bench_points numeric, season_no_team_points numeric, season_unstarted_points numeric
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH held AS (
    SELECT t.year, t.id AS team_id, t.manager, t.team_name, t.logo_path,
      array_agg(l.week ORDER BY l.week) AS weeks,
      count(*) FILTER (WHERE l.is_starter) AS starts,
      coalesce(sum(l.points) FILTER (WHERE l.is_starter), 0) AS start_points,
      count(*) FILTER (WHERE l.is_starter AND l.certainty <> 'confirmed') AS inferred_starts,
      max(l.points) FILTER (WHERE l.is_starter) AS best_start,
      count(*) FILTER (WHERE NOT l.is_starter) AS bench_weeks,
      coalesce(sum(l.points) FILTER (WHERE NOT l.is_starter), 0) AS bench_points
    FROM lineup_entry l JOIN team t ON t.id = l.team_id
    WHERE l.player_id = player GROUP BY t.id
  ), nfl AS (
    SELECT * FROM player_season_finish f
    WHERE f.position = (SELECT p.position FROM player p WHERE p.id = player) AND f.player_id = player
  ), total AS (
    SELECT coalesce(n.year, h.year) AS year, n.games, coalesce(n.points, 0) AS points, n.finish,
      coalesce(h.start_points, 0) AS start_points, coalesce(h.bench_points, 0) AS bench_points
    FROM nfl n FULL JOIN (
      SELECT held.year, sum(held.start_points) AS start_points, sum(held.bench_points) AS bench_points
      FROM held GROUP BY held.year
    ) h ON h.year = n.year
  )
  SELECT s.year, p.position, player_nfl_team(player, s.year), s.games, s.points, s.finish, s.year >= 2018,
    h.team_id, h.manager, m.name, h.team_name, h.logo_path,
    h.weeks, h.starts, h.start_points, h.inferred_starts, h.best_start,
    CASE WHEN s.year >= 2018 THEN h.bench_weeks END, CASE WHEN s.year >= 2018 THEN h.bench_points END,
    a.type, a.week, a.round, a.overall_pick, fm.id, fm.name, a.bid,
    s.start_points,
    CASE WHEN s.year >= 2018 THEN s.bench_points END,
    CASE WHEN s.year >= 2018 THEN s.points - s.start_points - s.bench_points END,
    s.points - s.start_points
  FROM total s
  JOIN player p ON p.id = player
  LEFT JOIN held h ON h.year = s.year
  LEFT JOIN manager m ON m.id = h.manager
  LEFT JOIN LATERAL (
    -- The last way they arrived before the first week this team had them.
    SELECT * FROM (
      SELECT 'draft' AS type, NULL::smallint AS week, NULL::timestamptz AS occurred_at,
        d.round, d.overall_pick, NULL::bigint AS from_team_id, NULL::smallint AS bid
      FROM draft_pick d WHERE d.team_id = h.team_id AND d.player_id = player
      UNION ALL
      SELECT x.type, x.week, x.occurred_at, NULL, NULL, i.from_team_id, x.bid
      FROM transaction_item i JOIN transaction x ON x.id = i.transaction_id
      WHERE i.player_id = player AND i.to_team_id = h.team_id AND x.status = 'complete' AND x.week <= h.weeks[1]
        -- In 2020 the commissioner entered the draft by hand.
        AND NOT (x.type = 'commissioner' AND EXISTS (
          SELECT 1 FROM draft_pick d WHERE d.team_id = h.team_id AND d.player_id = player))
    ) e ORDER BY e.occurred_at DESC NULLS LAST LIMIT 1
  ) a ON true
  LEFT JOIN team ft ON ft.id = a.from_team_id
  LEFT JOIN manager fm ON fm.id = ft.manager
  ORDER BY s.year, h.weeks[1], h.team_id
$$;

-- Everything the records say happened to a player, oldest first: the draft
-- pick, then each completed move. The bid is what the team adding a player
-- paid. also_moved lists the other players and money in the same move.
CREATE FUNCTION public.player_moves(player bigint, season_year integer DEFAULT NULL)
RETURNS TABLE (
  year bigint, week smallint, occurred_at timestamptz, type text,
  from_manager_id bigint, from_manager_name text, to_manager_id bigint, to_manager_name text,
  draft_round smallint, draft_pick smallint, bid smallint, also_moved jsonb
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH moved AS (
    SELECT d.year, NULL::smallint AS week, NULL::timestamptz AS occurred_at, 'draft' AS type,
      NULL::bigint AS from_team_id, d.team_id AS to_team_id, d.round, d.overall_pick, NULL::smallint AS bid,
      NULL::bigint AS transaction_id, NULL::bigint AS item_id
    FROM draft_pick d WHERE d.player_id = player
    UNION ALL
    SELECT x.year, x.week, x.occurred_at, x.type, i.from_team_id, i.to_team_id, NULL, NULL, x.bid, x.id, i.id
    FROM transaction_item i JOIN transaction x ON x.id = i.transaction_id
    WHERE i.player_id = player AND x.status = 'complete'
      AND NOT (x.type = 'commissioner' AND EXISTS (
        SELECT 1 FROM draft_pick d WHERE d.team_id = i.to_team_id AND d.player_id = player))
  )
  SELECT v.year, v.week, v.occurred_at, v.type, fm.id, fm.name, tm.id, tm.name, v.round, v.overall_pick, v.bid, o.items
  FROM moved v
  LEFT JOIN team ft ON ft.id = v.from_team_id
  LEFT JOIN manager fm ON fm.id = ft.manager
  LEFT JOIN team tt ON tt.id = v.to_team_id
  LEFT JOIN manager tm ON tm.id = tt.manager
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object('player_id', p.id, 'player_name', p.name, 'position', p.position, 'faab', i.faab,
      'from_manager_id', f.manager, 'to_manager_id', t.manager) ORDER BY i.id) AS items
    FROM transaction_item i
    LEFT JOIN player p ON p.id = i.player_id
    LEFT JOIN team f ON f.id = i.from_team_id
    LEFT JOIN team t ON t.id = i.to_team_id
    WHERE i.transaction_id = v.transaction_id AND i.id <> v.item_id
  ) o ON true
  WHERE season_year IS NULL OR v.year = season_year
  ORDER BY v.year, v.occurred_at NULLS FIRST, v.item_id
$$;

-- Everyone who has started in the league, most starter points first. Matching
-- ignores case and punctuation, so "dj moore" finds "D.J. Moore".
CREATE FUNCTION public.player_search(
  name_query text DEFAULT NULL, position_filter text DEFAULT NULL,
  page_size integer DEFAULT 24, page_offset integer DEFAULT 0
)
RETURNS TABLE (
  player_id bigint, player_name text, "position" text, headshot_path text, nfl_team text,
  start_points numeric, starts bigint, managers bigint, best_finish bigint, best_finish_year bigint,
  total_count bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH found AS (
    SELECT p.id, p.name, p.position, p.headshot_path, s.points, s.starts, s.managers, count(*) OVER () AS total
    FROM (
      SELECT l.player_id, sum(l.points) AS points, count(*) AS starts, count(DISTINCT t.manager) AS managers
      FROM lineup_entry l JOIN team t ON t.id = l.team_id
      WHERE l.is_starter AND l.player_id IS NOT NULL GROUP BY l.player_id
    ) s
    JOIN player p ON p.id = s.player_id
    WHERE (position_filter IS NULL OR p.position = position_filter)
      AND strpos(regexp_replace(lower(p.name), '[^a-z0-9]', '', 'g'),
        regexp_replace(lower(coalesce(name_query, '')), '[^a-z0-9]', '', 'g')) > 0
    ORDER BY s.points DESC, p.id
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
  ORDER BY f.points DESC, f.id
$$;

-- ---------------------------------------------------------------------------
-- Draft, trades and waivers
-- ---------------------------------------------------------------------------

-- Player is null where the pick was never identified. The NFL team is the one
-- they started that season with.
CREATE FUNCTION public.season_draft(season_year integer)
RETURNS TABLE (
  overall_pick smallint, round smallint, pick_in_round smallint,
  team_id bigint, manager_id bigint, manager_name text, team_name text, logo_path text,
  player_id bigint, player_name text, "position" text, headshot_path text, nfl_team text,
  season_points numeric, finish bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH finishes AS MATERIALIZED (
    SELECT * FROM player_season_finish WHERE year = season_year
  )
  SELECT d.overall_pick, d.round, d.pick_in_round, t.id, m.id, m.name, t.team_name, t.logo_path,
    p.id, p.name, p.position, p.headshot_path,
    (SELECT w.nfl_team FROM player_week w
      WHERE w.player_id = p.id AND w.year = season_year AND w.nfl_team IS NOT NULL ORDER BY w.week LIMIT 1),
    CASE WHEN p.id IS NOT NULL THEN coalesce(f.points, 0) END, f.finish
  FROM draft_pick d
  JOIN team t ON t.id = d.team_id
  JOIN manager m ON m.id = t.manager
  LEFT JOIN player p ON p.id = d.player_id
  LEFT JOIN finishes f ON f.player_id = p.id
  WHERE d.year = season_year
  ORDER BY d.overall_pick
$$;

DROP FUNCTION public.trade_history(integer);
CREATE FUNCTION public.trade_history(season_year integer DEFAULT NULL)
RETURNS TABLE (
  transaction_id bigint, year bigint, week smallint, occurred_at timestamptz,
  from_manager_id bigint, from_manager_name text, to_manager_id bigint, to_manager_name text,
  player_id bigint, player_name text, "position" text, faab smallint,
  starts_after bigint, start_points_after numeric,
  headshot_path text, nfl_team text, season_points numeric, finish bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH finishes AS MATERIALIZED (
    SELECT * FROM player_season_finish
  )
  SELECT x.id, x.year, x.week, x.occurred_at, fm.id, fm.name, tm.id, tm.name,
    p.id, p.name, p.position, i.faab, a.starts, a.points,
    p.headshot_path, player_nfl_team(p.id, x.year), f.points, f.finish
  FROM transaction x
  JOIN transaction_item i ON i.transaction_id = x.id
  LEFT JOIN team ft ON ft.id = i.from_team_id
  LEFT JOIN manager fm ON fm.id = ft.manager
  LEFT JOIN team tt ON tt.id = i.to_team_id
  LEFT JOIN manager tm ON tm.id = tt.manager
  LEFT JOIN player p ON p.id = i.player_id
  LEFT JOIN finishes f ON f.year = x.year AND f.player_id = i.player_id
  LEFT JOIN LATERAL (
    SELECT count(*) AS starts, coalesce(sum(l.points), 0) AS points
    FROM lineup_entry l
    WHERE l.team_id = i.to_team_id AND l.player_id = i.player_id AND l.is_starter AND l.week >= x.week
  ) a ON i.player_id IS NOT NULL
  WHERE x.type = 'trade' AND x.status = 'complete' AND (season_year IS NULL OR x.year = season_year)
  ORDER BY x.occurred_at DESC, x.id, i.id
$$;

-- Winning waiver bids, biggest first, with what the player then scored in that
-- team's lineup. Free claims are left out.
CREATE FUNCTION public.season_waiver_bids(season_year integer)
RETURNS TABLE (
  transaction_id bigint, week smallint, bid smallint, manager_id bigint, manager_name text,
  player_id bigint, player_name text, "position" text, headshot_path text, nfl_team text,
  season_points numeric, finish bigint, starts_after bigint, start_points_after numeric
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH finishes AS MATERIALIZED (
    SELECT * FROM player_season_finish WHERE year = season_year
  )
  SELECT x.id, x.week, x.bid, m.id, m.name, p.id, p.name, p.position, p.headshot_path,
    player_nfl_team(p.id, x.year), f.points, f.finish, a.starts, a.points
  FROM transaction x
  JOIN transaction_item i ON i.transaction_id = x.id AND i.to_team_id IS NOT NULL
  JOIN team t ON t.id = i.to_team_id
  JOIN manager m ON m.id = t.manager
  JOIN player p ON p.id = i.player_id
  LEFT JOIN finishes f ON f.player_id = p.id
  CROSS JOIN LATERAL (
    SELECT count(*) AS starts, coalesce(sum(l.points), 0) AS points
    FROM lineup_entry l
    WHERE l.team_id = i.to_team_id AND l.player_id = p.id AND l.is_starter AND l.week >= x.week
  ) a
  WHERE x.year = season_year AND x.type = 'waiver' AND x.status = 'complete' AND x.bid > 0
  ORDER BY x.bid DESC, a.points DESC, x.id
$$;
