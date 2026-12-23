-- Fantasy read functions, rebuilt on one view.
-- Existing columns keep their names and meaning. Added: ties, team and manager
-- IDs, Toilet Bowl losses and season status. Titles and Toilet Bowl losses
-- count only once a season is complete.

DROP FUNCTION public.all_time();
DROP FUNCTION public.head_to_head(integer, integer);
DROP FUNCTION public.head_to_head_matchups(integer, integer);
DROP FUNCTION public.manager_seasons(integer);
DROP FUNCTION public.opponents(integer);
DROP FUNCTION public.season_details(integer);
DROP FUNCTION public.week_matchups(integer, integer);
DROP TYPE public.all_time_object, public.head_to_head_object, public.game_details,
  public.manager_season_object, public.opponents_object, public.season_details_object;

-- One row per manager per game, so nothing below has to handle home and away.
CREATE VIEW public.manager_game WITH (security_invoker = true) AS
SELECT
  g.year, g.week, s.manager_id, s.opponent_id, s.points_for, s.points_against,
  coalesce(g.winning_team = s.manager_id, false) AS won,
  (g.winning_team IS NULL AND NOT g.is_bye_week AND s.points_for = s.points_against) AS tied,
  g.is_bye_week,
  g.is_toilet_bowl,
  (NOT g.is_playoffs AND NOT g.is_toilet_bowl) AS is_regular_season,
  (g.is_playoffs AND g.is_winners_bracket AND NOT g.is_toilet_bowl AND NOT g.is_bye_week) AS is_playoff_game
FROM public.game g
CROSS JOIN LATERAL (VALUES
  (g.home_team, g.away_team, g.home_score, g.away_score),
  (g.away_team, g.home_team, g.away_score, g.home_score)
) AS s(manager_id, opponent_id, points_for, points_against)
WHERE s.manager_id IS NOT NULL;
GRANT SELECT ON public.manager_game TO anon, authenticated, service_role;

CREATE FUNCTION public.all_time()
RETURNS TABLE (
  id bigint, name text, is_active boolean,
  total_games bigint, total_wins bigint, total_ties bigint,
  playoff_games bigint, playoff_wins bigint,
  total_points_for double precision, total_points_against double precision,
  high_point_weeks bigint, low_point_weeks bigint,
  transactions bigint, trades bigint,
  championships bigint, toilet_bowl_losses bigint,
  playoff_births bigint, total_seasons bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT m.id, m.name, m.is_active,
    g.games, g.wins, g.ties, g.playoff_games, g.playoff_wins, g.points_for, g.points_against,
    (SELECT count(*) FROM high_point h WHERE h.high_point_manager = m.id),
    (SELECT count(*) FROM high_point h WHERE h.low_point_manager = m.id),
    t.transactions, t.trades,
    (SELECT count(*) FROM season s WHERE s.champ = m.id AND s.status = 'complete'),
    (SELECT count(*) FROM season s WHERE s.toilet_bowl_loser = m.id AND s.status = 'complete'),
    t.playoffs, t.seasons
  FROM manager m
  CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE is_regular_season) AS games,
      count(*) FILTER (WHERE is_regular_season AND won) AS wins,
      count(*) FILTER (WHERE is_regular_season AND tied) AS ties,
      count(*) FILTER (WHERE is_playoff_game) AS playoff_games,
      count(*) FILTER (WHERE is_playoff_game AND won) AS playoff_wins,
      sum(points_for) FILTER (WHERE is_regular_season) AS points_for,
      sum(points_against) FILTER (WHERE is_regular_season) AS points_against
    FROM manager_game WHERE manager_id = m.id
  ) g
  CROSS JOIN LATERAL (
    SELECT sum(transactions) AS transactions, sum(trades) AS trades,
      count(*) FILTER (WHERE made_playoffs) AS playoffs, count(*) AS seasons
    FROM team WHERE manager = m.id
  ) t
$$;

CREATE FUNCTION public.head_to_head(team_one integer, team_two integer)
RETURNS TABLE (
  id bigint, name text,
  total_games bigint, total_wins bigint, total_ties bigint,
  playoff_games bigint, playoff_wins bigint,
  total_points_for double precision, total_points_against double precision,
  high_point_weeks bigint, low_point_weeks bigint,
  transactions bigint, trades bigint,
  championships bigint, playoff_births bigint, total_seasons bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT a.id, a.name, g.games, g.wins, g.ties, g.playoff_games, g.playoff_wins,
    g.points_for, g.points_against, a.high_point_weeks, a.low_point_weeks,
    a.transactions, a.trades, a.championships, a.playoff_births, a.total_seasons
  FROM all_time() a
  CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE is_regular_season) AS games,
      count(*) FILTER (WHERE is_regular_season AND won) AS wins,
      count(*) FILTER (WHERE is_regular_season AND tied) AS ties,
      count(*) FILTER (WHERE is_playoff_game) AS playoff_games,
      count(*) FILTER (WHERE is_playoff_game AND won) AS playoff_wins,
      sum(points_for) FILTER (WHERE is_regular_season OR is_playoff_game) AS points_for,
      sum(points_against) FILTER (WHERE is_regular_season OR is_playoff_game) AS points_against
    FROM manager_game
    WHERE manager_id = a.id AND opponent_id IN (team_one, team_two)
  ) g
  WHERE a.id IN (team_one, team_two)
$$;

CREATE FUNCTION public.manager_seasons(manager_id integer)
RETURNS TABLE (
  year bigint, team_id bigint, team_name text, status text,
  total_games bigint, total_wins bigint, total_ties bigint,
  playoff_games bigint, playoff_wins bigint,
  total_points_for double precision, total_points_against double precision,
  high_point_weeks bigint, low_point_weeks bigint,
  logo text, logo_path text, playoff_seed smallint,
  is_champion boolean, is_toilet_bowl_loser boolean
) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT t.year, t.id, t.team_name, s.status,
    g.games, g.wins, g.ties, g.playoff_games, g.playoff_wins, g.points_for, g.points_against,
    (SELECT count(*) FROM high_point h WHERE h.high_point_manager = t.manager AND h.year = t.year),
    (SELECT count(*) FROM high_point h WHERE h.low_point_manager = t.manager AND h.year = t.year),
    t.logo, t.logo_path, t.playoff_seed,
    coalesce(s.status = 'complete' AND s.champ = t.manager, false),
    coalesce(s.status = 'complete' AND s.toilet_bowl_loser = t.manager, false)
  FROM team t
  JOIN season s ON s.year = t.year
  CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE is_regular_season) AS games,
      count(*) FILTER (WHERE is_regular_season AND won) AS wins,
      count(*) FILTER (WHERE is_regular_season AND tied) AS ties,
      count(*) FILTER (WHERE is_playoff_game) AS playoff_games,
      count(*) FILTER (WHERE is_playoff_game AND won) AS playoff_wins,
      coalesce(sum(points_for) FILTER (WHERE is_regular_season), 0) AS points_for,
      coalesce(sum(points_against) FILTER (WHERE is_regular_season), 0) AS points_against
    FROM manager_game mg WHERE mg.manager_id = t.manager AND mg.year = t.year
  ) g
  WHERE t.manager = manager_seasons.manager_id
  ORDER BY t.year
$$;

CREATE FUNCTION public.season_details(season_year integer)
RETURNS TABLE (
  manager_id bigint, manager_name text, team_id bigint, team_name text,
  logo text, logo_path text, playoff_seed smallint, status text,
  total_games bigint, total_wins bigint, total_ties bigint,
  playoff_games bigint, playoff_wins bigint,
  total_points_for double precision, total_points_against double precision,
  high_point_weeks bigint, low_point_weeks bigint,
  championships bigint, toilet_bowl_losses bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT m.id, m.name, ms.team_id, ms.team_name, ms.logo, ms.logo_path, ms.playoff_seed, ms.status,
    ms.total_games, ms.total_wins, ms.total_ties, ms.playoff_games, ms.playoff_wins,
    ms.total_points_for, ms.total_points_against, ms.high_point_weeks, ms.low_point_weeks,
    ms.is_champion::int::bigint, ms.is_toilet_bowl_loser::int::bigint
  FROM team t
  JOIN manager m ON m.id = t.manager
  CROSS JOIN LATERAL manager_seasons(m.id::integer) ms
  WHERE t.year = season_year AND ms.year = season_year
$$;

CREATE FUNCTION public.opponents(manager_id integer)
RETURNS TABLE (name text, id bigint, total_games bigint, total_wins bigint, total_ties bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT m.name, m.id,
    count(*) FILTER (WHERE NOT g.is_toilet_bowl),
    count(*) FILTER (WHERE NOT g.is_toilet_bowl AND g.won),
    count(*) FILTER (WHERE NOT g.is_toilet_bowl AND g.tied)
  FROM manager_game g
  JOIN manager m ON m.id = g.opponent_id
  WHERE g.manager_id = opponents.manager_id
  GROUP BY m.id, m.name
$$;

CREATE VIEW public.game_detail WITH (security_invoker = true) AS
SELECT g.week, g.year, g.home_score, g.away_score,
  hm.name AS home_manager_name, ht.team_name AS home_team, ht.logo AS home_logo, g.home_seed,
  am.name AS away_manager_name, at.team_name AS away_team, at.logo AS away_logo, g.away_seed,
  g.is_playoffs, g.is_winners_bracket, g.is_toilet_bowl, g.is_bye_week,
  CASE h.high_point_manager WHEN g.away_team THEN am.name WHEN g.home_team THEN hm.name END AS high_point,
  CASE h.low_point_manager WHEN g.away_team THEN am.name WHEN g.home_team THEN hm.name END AS low_point,
  g.home_team AS home_manager_id, g.away_team AS away_manager_id,
  ht.id AS home_team_id, at.id AS away_team_id,
  ht.logo_path AS home_logo_path, at.logo_path AS away_logo_path
FROM public.game g
JOIN public.manager hm ON hm.id = g.home_team
LEFT JOIN public.manager am ON am.id = g.away_team
LEFT JOIN public.team ht ON ht.manager = g.home_team AND ht.year = g.year
LEFT JOIN public.team at ON at.manager = g.away_team AND at.year = g.year
LEFT JOIN public.high_point h ON h.year = g.year AND h.week = g.week;
GRANT SELECT ON public.game_detail TO anon, authenticated, service_role;

CREATE FUNCTION public.week_matchups(season_year integer, selected_week integer)
RETURNS SETOF public.game_detail LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT * FROM game_detail WHERE year = season_year AND week = selected_week
$$;

CREATE FUNCTION public.head_to_head_matchups(team_one integer, team_two integer)
RETURNS SETOF public.game_detail LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT * FROM game_detail
  WHERE home_manager_id IN (team_one, team_two) AND away_manager_id IN (team_one, team_two)
$$;

-- ---------------------------------------------------------------------------
-- New
-- ---------------------------------------------------------------------------

-- Both lineups for the game a manager played in a week.
CREATE FUNCTION public.matchup_box_score(season_year integer, selected_week integer, manager_id integer)
RETURNS TABLE (
  team_id bigint, manager_id_out bigint, is_home boolean, player_id bigint, player_name text,
  "position" text, slot text, is_starter boolean, points numeric, headshot_path text,
  certainty text, evidence text, options jsonb
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH g AS (
    SELECT home_team, away_team FROM game
    WHERE year = season_year AND week = selected_week
      AND matchup_box_score.manager_id IN (home_team, away_team)
  )
  SELECT t.id, t.manager, t.manager = g.home_team, l.player_id, p.name,
    coalesce(l.position, p.position), l.slot, l.is_starter, l.points, p.headshot_path,
    l.certainty, l.evidence, l.options
  FROM g
  JOIN team t ON t.year = season_year AND t.manager IN (g.home_team, g.away_team)
  JOIN lineup_entry l ON l.team_id = t.id AND l.week = selected_week
  LEFT JOIN player p ON p.id = l.player_id
  ORDER BY (t.manager = g.home_team) DESC, l.is_starter DESC, l.id
$$;

-- Every week of a player's season, and who had them.
CREATE FUNCTION public.player_season(player bigint, season_year integer)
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
  FROM (SELECT * FROM player_week WHERE player_id = player AND year = season_year) w
  FULL JOIN held h ON h.week = w.week
  LEFT JOIN manager m ON m.id = h.manager
  ORDER BY 1
$$;

-- A player's league history, one row per season and team (team is null for
-- seasons nobody had them).
CREATE FUNCTION public.player_career(player bigint)
RETURNS TABLE (
  year bigint, season_games bigint, season_points numeric,
  team_id bigint, manager_id bigint, manager_name text, team_name text,
  starts bigint, start_points numeric, bench_weeks bigint, best_start numeric
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH nfl AS (
    SELECT year::bigint AS year, count(*) AS games, sum(calculated_points) AS points
    FROM player_week WHERE player_id = player GROUP BY year
  ), held AS (
    SELECT t.year, t.id AS team_id, t.manager, t.team_name,
      count(*) FILTER (WHERE l.is_starter) AS starts,
      sum(l.points) FILTER (WHERE l.is_starter) AS start_points,
      count(*) FILTER (WHERE NOT l.is_starter) AS bench_weeks,
      max(l.points) FILTER (WHERE l.is_starter) AS best_start
    FROM lineup_entry l JOIN team t ON t.id = l.team_id
    WHERE l.player_id = player GROUP BY t.id
  )
  SELECT coalesce(nfl.year, h.year), nfl.games, nfl.points, h.team_id, h.manager, m.name, h.team_name,
    h.starts, h.start_points, h.bench_weeks, h.best_start
  FROM nfl FULL JOIN held h ON h.year = nfl.year
  LEFT JOIN manager m ON m.id = h.manager
  ORDER BY 1, h.starts DESC
$$;

-- Unbroken spells on a team, such as weeks 1 to 5, then week 10 on. Before
-- 2018 only starts are known, so those spells are weeks started.
CREATE FUNCTION public.roster_history(player bigint)
RETURNS TABLE (
  year bigint, team_id bigint, manager_id bigint, manager_name text, team_name text,
  first_week smallint, last_week smallint, starts bigint, start_points numeric, full_rosters_known boolean
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH held AS (
    SELECT t.year, t.id AS team_id, t.manager, t.team_name, l.week, l.is_starter, l.points,
      l.week - row_number() OVER (PARTITION BY t.id ORDER BY l.week) AS spell
    FROM lineup_entry l JOIN team t ON t.id = l.team_id
    WHERE l.player_id = player
  )
  SELECT h.year, h.team_id, h.manager, m.name, h.team_name, min(h.week), max(h.week),
    count(*) FILTER (WHERE h.is_starter), sum(h.points) FILTER (WHERE h.is_starter), h.year >= 2018
  FROM held h JOIN manager m ON m.id = h.manager
  GROUP BY h.year, h.team_id, h.manager, m.name, h.team_name, h.spell
  ORDER BY h.year, min(h.week)
$$;

-- Every completed trade, one row per thing that moved, with what the player
-- scored for the new team afterwards.
CREATE FUNCTION public.trade_history(season_year integer DEFAULT NULL)
RETURNS TABLE (
  transaction_id bigint, year bigint, week smallint, occurred_at timestamptz,
  from_manager_id bigint, from_manager_name text, to_manager_id bigint, to_manager_name text,
  player_id bigint, player_name text, "position" text, faab smallint,
  starts_after bigint, start_points_after numeric
) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT x.id, x.year, x.week, x.occurred_at, fm.id, fm.name, tm.id, tm.name,
    p.id, p.name, p.position, i.faab, a.starts, a.points
  FROM transaction x
  JOIN transaction_item i ON i.transaction_id = x.id
  LEFT JOIN team ft ON ft.id = i.from_team_id
  LEFT JOIN manager fm ON fm.id = ft.manager
  LEFT JOIN team tt ON tt.id = i.to_team_id
  LEFT JOIN manager tm ON tm.id = tt.manager
  LEFT JOIN player p ON p.id = i.player_id
  LEFT JOIN LATERAL (
    SELECT count(*) AS starts, coalesce(sum(l.points), 0) AS points
    FROM lineup_entry l
    WHERE l.team_id = i.to_team_id AND l.player_id = i.player_id AND l.is_starter AND l.week >= x.week
  ) a ON i.player_id IS NOT NULL
  WHERE x.type = 'trade' AND x.status = 'complete' AND (season_year IS NULL OR x.year = season_year)
  ORDER BY x.occurred_at DESC, x.id, i.id
$$;
