-- Weekly highs and lows, counted from the games. Everyone level on the week's
-- top or bottom score gets it (high_point holds one manager a week). A score of
-- 0 is a lineup nobody set, so it is never the low. high_point still says which
-- weeks have been played.

CREATE VIEW public.week_high_low WITH (security_invoker = true) AS
SELECT s.year, s.week, s.manager_id, s.points_for = s.high AS is_high, coalesce(s.points_for = s.low, false) AS is_low
FROM (
  SELECT g.year, g.week, g.manager_id, g.points_for,
    max(g.points_for) OVER w AS high,
    min(g.points_for) FILTER (WHERE g.points_for > 0) OVER w AS low
  FROM public.manager_game g
  JOIN public.high_point h ON h.year = g.year AND h.week = g.week
  WHERE NOT g.is_bye_week
  WINDOW w AS (PARTITION BY g.year, g.week)
) s
WHERE s.points_for IN (s.high, s.low);
REVOKE ALL ON public.week_high_low FROM anon, authenticated;
GRANT SELECT ON public.week_high_low TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.all_time()
 RETURNS TABLE(id bigint, name text, is_active boolean, total_games bigint, total_wins bigint, total_ties bigint, playoff_games bigint, playoff_wins bigint, total_points_for double precision, total_points_against double precision, high_point_weeks bigint, low_point_weeks bigint, transactions bigint, trades bigint, championships bigint, toilet_bowl_losses bigint, playoff_births bigint, total_seasons bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT m.id, m.name, m.is_active,
    g.games, g.wins, g.ties, g.playoff_games, g.playoff_wins, g.points_for, g.points_against,
    (SELECT count(*) FROM week_high_low h WHERE h.manager_id = m.id AND h.is_high),
    (SELECT count(*) FROM week_high_low h WHERE h.manager_id = m.id AND h.is_low),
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
$function$
;

CREATE OR REPLACE FUNCTION public.manager_seasons(manager_id integer)
 RETURNS TABLE(year bigint, team_id bigint, team_name text, status text, total_games bigint, total_wins bigint, total_ties bigint, playoff_games bigint, playoff_wins bigint, total_points_for double precision, total_points_against double precision, high_point_weeks bigint, low_point_weeks bigint, logo text, logo_path text, playoff_seed smallint, is_champion boolean, is_toilet_bowl_loser boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT t.year, t.id, t.team_name, s.status,
    g.games, g.wins, g.ties, g.playoff_games, g.playoff_wins, g.points_for, g.points_against,
    (SELECT count(*) FROM week_high_low h WHERE h.manager_id = t.manager AND h.year = t.year AND h.is_high),
    (SELECT count(*) FROM week_high_low h WHERE h.manager_id = t.manager AND h.year = t.year AND h.is_low),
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
$function$
;
