-- Count pickups in every season, so managers from different years compare fairly.
-- team.transactions is pickups only through 2018, but from 2019 it also counts
-- drops with no pickup. The moves themselves are saved from 2018 on, so count
-- those instead. Trades and the commissioner's moves are never pickups.
-- points_vs_average keeps four decimals, so showing one doesn't round it twice.
DROP FUNCTION public.league_standings();
CREATE FUNCTION public.league_standings()
RETURNS TABLE (
  id bigint, name text, is_active boolean,
  total_games bigint, total_wins bigint, total_ties bigint, win_pct numeric,
  playoff_games bigint, playoff_wins bigint, playoff_trips bigint, total_seasons bigint,
  points_vs_average numeric, high_point_weeks bigint, low_point_weeks bigint,
  transactions bigint, pickups_per_season numeric, trades bigint,
  title_years bigint[], toilet_bowl_years bigint[]
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH average AS (
    SELECT year, avg(points_for) AS points FROM manager_game WHERE is_regular_season GROUP BY year
  ), scoring AS (
    SELECT g.manager_id, avg(g.points_for - a.points) AS above
    FROM manager_game g JOIN average a ON a.year = g.year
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
    ARRAY(SELECT year FROM season WHERE toilet_bowl_loser = a.id AND status = 'complete' ORDER BY year)
  FROM all_time() a
  LEFT JOIN scoring s ON s.manager_id = a.id
  LEFT JOIN pickups p ON p.manager_id = a.id
  ORDER BY 7 DESC NULLS LAST, a.name
$$;

-- Top five for each record. Game records cover everyone who ever played,
-- manager records only current managers.
CREATE OR REPLACE FUNCTION public.league_records()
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
      ('most_pickups', s.pickups_per_season, s.pickups_per_season),
      ('fewest_pickups', s.pickups_per_season, -s.pickups_per_season)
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
