-- Win margins, and an "Adjusted" view of the league home: totals per season, and
-- points scaled to the latest season's scoring, so 2011 and 2026 compare fairly.

-- What an average team scored in a regular season game, and what to multiply that
-- season's points by. Everything scales to the latest season whose regular season
-- is over, so a new season's first weeks don't move every number.
CREATE VIEW public.season_scale WITH (security_invoker = true) AS
WITH average AS (
  SELECT year, avg(points_for)::numeric AS points
  FROM public.manager_game WHERE is_regular_season AND points_for > 0 GROUP BY year
), latest AS (
  SELECT a.year, a.points FROM average a JOIN public.season s ON s.year = a.year
  WHERE s.status IN ('playoffs', 'complete') ORDER BY a.year DESC LIMIT 1
)
SELECT a.year, a.points AS league_average, l.points / a.points AS scale, l.year AS scaled_to_year
FROM average a CROSS JOIN latest l;
REVOKE ALL ON public.season_scale FROM anon, authenticated;
GRANT SELECT ON public.season_scale TO anon, authenticated, service_role;

-- As before, with the finished seasons a title could be won in, and points against
-- the average in the latest scoring.
DROP FUNCTION public.league_standings();
CREATE FUNCTION public.league_standings()
RETURNS TABLE (
  id bigint, name text, is_active boolean,
  total_games bigint, total_wins bigint, total_ties bigint, win_pct numeric,
  playoff_games bigint, playoff_wins bigint, playoff_trips bigint, total_seasons bigint,
  points_vs_average numeric, high_point_weeks bigint, low_point_weeks bigint,
  transactions bigint, pickups_per_season numeric, trades bigint,
  title_years bigint[], toilet_bowl_years bigint[],
  finished_seasons bigint, adjusted_points_vs_average numeric
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH average AS (
    SELECT year, avg(points_for) AS points FROM manager_game WHERE is_regular_season GROUP BY year
  ), scoring AS (
    SELECT g.manager_id, avg(g.points_for - a.points) AS above,
      avg((g.points_for - a.points)::numeric * s.scale) AS adjusted
    FROM manager_game g JOIN average a ON a.year = g.year LEFT JOIN season_scale s ON s.year = g.year
    WHERE g.is_regular_season GROUP BY g.manager_id
  ), pickups AS (
    SELECT t.manager AS manager_id, sum(CASE WHEN t.year < 2018 THEN t.transactions ELSE (
      SELECT count(DISTINCT x.id) FROM transaction x JOIN transaction_item i ON i.transaction_id = x.id
      WHERE i.to_team_id = t.id AND i.player_id IS NOT NULL
        AND x.status = 'complete' AND x.type IN ('waiver', 'free_agent')
    ) END) AS total
    FROM team t GROUP BY t.manager
  )
  SELECT a.id, a.name, a.is_active, a.total_games, a.total_wins, a.total_ties,
    round((a.total_wins + a.total_ties / 2.0) / nullif(a.total_games, 0), 4),
    a.playoff_games, a.playoff_wins, a.playoff_births, a.total_seasons,
    round(s.above::numeric, 4), a.high_point_weeks, a.low_point_weeks,
    a.transactions, round(p.total / nullif(a.total_seasons, 0), 1), a.trades,
    ARRAY(SELECT year FROM season WHERE champ = a.id AND status = 'complete' ORDER BY year),
    ARRAY(SELECT year FROM season WHERE toilet_bowl_loser = a.id AND status = 'complete' ORDER BY year),
    (SELECT count(*) FROM team t JOIN season n ON n.year = t.year WHERE t.manager = a.id AND n.status = 'complete'),
    round(s.adjusted, 4)
  FROM all_time() a
  LEFT JOIN scoring s ON s.manager_id = a.id
  LEFT JOIN pickups p ON p.manager_id = a.id
  ORDER BY 7 DESC NULLS LAST, a.name
$$;

-- Top five for each record, as scored or adjusted. scored_value is always the real
-- number. Game and margin records cover everyone who ever played, manager records
-- only current managers. Margins are regular season points a game: a season counts
-- once its regular season is over, and a career from three seasons.
DROP FUNCTION public.league_records();
CREATE FUNCTION public.league_records(adjusted boolean DEFAULT false)
RETURNS TABLE (
  record text, place bigint, manager_id bigint, manager_name text, value numeric,
  year bigint, week bigint, points numeric, opponent_id bigint, opponent_name text, opponent_points numeric,
  title_years bigint[], trades bigint, total_seasons bigint,
  scored_value numeric, league_average numeric, games bigint, wins bigint, ties bigint, total_margin numeric
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH played AS MATERIALIZED (
    SELECT g.*, m.name, o.name AS opponent, s.league_average, CASE WHEN adjusted THEN s.scale ELSE 1 END AS scale,
      (g.points_for - g.points_against)::numeric AS margin
    FROM manager_game g JOIN manager m ON m.id = g.manager_id JOIN manager o ON o.id = g.opponent_id
    LEFT JOIN season_scale s ON s.year = g.year
    WHERE NOT g.is_bye_week AND g.points_for > 0
  ), game_records AS (
    SELECT r.record, p.*, r.value,
      row_number() OVER (PARTITION BY r.record ORDER BY r.value * p.scale * r.direction DESC, p.year, p.week, p.manager_id) AS place
    FROM played p CROSS JOIN LATERAL (VALUES
      ('highest_score', true, p.points_for::numeric, 1),
      ('lowest_score', true, p.points_for::numeric, -1),
      ('biggest_win', p.won, p.margin, 1),
      ('best_score_in_loss', NOT p.won AND NOT p.tied, p.points_for::numeric, 1)
    ) AS r(record, counts, value, direction)
    WHERE r.counts
  ), margins AS (
    SELECT p.manager_id, p.name, p.year, count(DISTINCT p.year) AS seasons, count(*) AS games,
      count(*) FILTER (WHERE p.won) AS wins, count(*) FILTER (WHERE p.tied) AS ties,
      sum(p.margin) AS total, avg(p.margin) AS scored, avg(p.margin * p.scale) AS value, avg(p.league_average) AS league_average
    FROM played p WHERE p.is_regular_season
    GROUP BY GROUPING SETS ((p.manager_id, p.name, p.year), (p.manager_id, p.name))
  ), margin_records AS (
    SELECT r.record, g.*,
      row_number() OVER (PARTITION BY r.record ORDER BY g.value * r.direction DESC, g.year, g.name) AS place
    FROM margins g LEFT JOIN season s ON s.year = g.year CROSS JOIN LATERAL (VALUES
      ('best_season_margin', s.status IN ('playoffs', 'complete'), 1),
      ('worst_season_margin', s.status IN ('playoffs', 'complete'), -1),
      ('best_career_margin', g.year IS NULL AND g.seasons >= 3, 1),
      ('worst_career_margin', g.year IS NULL AND g.seasons >= 3, -1)
    ) AS r(record, counts, direction)
    WHERE r.counts
  ), manager_records AS (
    SELECT r.record, s.*, r.scored, v.value, r.seasons,
      row_number() OVER (PARTITION BY r.record ORDER BY v.value * r.direction DESC, s.win_pct DESC, s.name) AS place
    FROM league_standings() s CROSS JOIN LATERAL (VALUES
      ('most_titles', cardinality(s.title_years), s.finished_seasons, 1),
      ('most_playoff_trips', s.playoff_trips, s.total_seasons, 1),
      ('most_high_weeks', s.high_point_weeks, s.total_seasons, 1),
      ('most_low_weeks', s.low_point_weeks, s.total_seasons, 1),
      ('most_pickups', s.pickups_per_season, NULL, 1),
      ('fewest_pickups', s.pickups_per_season, NULL, -1)
    ) AS r(record, scored, seasons, direction)
    -- Pickups are already per season.
    CROSS JOIN LATERAL (SELECT CASE WHEN adjusted AND r.seasons IS NOT NULL
      THEN coalesce(r.scored::numeric / nullif(r.seasons, 0), 0) ELSE r.scored END AS value) v
    WHERE s.is_active
  )
  SELECT g.record, g.place, g.manager_id, g.name, round(g.value * g.scale, CASE WHEN adjusted THEN 4 ELSE 2 END), g.year, g.week,
    round(g.points_for::numeric, 2), g.opponent_id, g.opponent, round(g.points_against::numeric, 2),
    NULL::bigint[], NULL::bigint, NULL::bigint,
    round(g.value, 2), round(g.league_average, 4), NULL::bigint, NULL::bigint, NULL::bigint, NULL::numeric
  FROM game_records g WHERE g.place <= 5
  UNION ALL
  SELECT m.record, m.place, m.manager_id, m.name, round(m.value, 4), m.year, NULL, NULL, NULL, NULL, NULL,
    NULL, NULL, m.seasons, round(m.scored, 4), round(m.league_average, 4), m.games, m.wins, m.ties, round(m.total, 2)
  FROM margin_records m WHERE m.place <= 5
  UNION ALL
  SELECT m.record, m.place, m.id, m.name, CASE WHEN adjusted THEN round(m.value, 4) ELSE m.value END, NULL, NULL, NULL, NULL, NULL, NULL,
    m.title_years, m.trades, coalesce(CASE WHEN adjusted THEN m.seasons END, m.total_seasons), m.scored, NULL, NULL, NULL, NULL, NULL
  FROM manager_records m WHERE m.place <= 5
  ORDER BY 1, 2
$$;
