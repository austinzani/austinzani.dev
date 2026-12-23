-- Each season's waiver budget and trade deadline, from ESPN's saved settings for
-- 2011-18 and Sleeper's from 2019. The Sleeper sync keeps later seasons current.
ALTER TABLE public.season
  ADD COLUMN waiver_budget smallint,
  ADD COLUMN trade_deadline_week smallint;
COMMENT ON COLUMN public.season.waiver_budget IS 'Dollars per team. Null when claims went by waiver order instead of bids.';
COMMENT ON COLUMN public.season.trade_deadline_week IS 'Trades close after this week. Null when there was no deadline.';

UPDATE public.season SET
  waiver_budget = CASE WHEN year >= 2016 THEN 100 END,
  trade_deadline_week = CASE WHEN year BETWEEN 2019 AND 2022 THEN 10 ELSE 11 END
WHERE year BETWEEN 2011 AND 2026;

-- Adds pickups, counted as league_standings() counts them. transactions also has
-- drops with no pickup from 2019 on.
CREATE OR REPLACE VIEW public.team_season WITH (security_invoker = true) AS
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
  coalesce(s.status = 'complete' AND s.toilet_bowl_loser = t.manager, false) AS is_toilet_bowl_loser,
  CASE WHEN t.year < 2018 THEN t.transactions ELSE (
    SELECT count(DISTINCT x.id) FROM public.transaction x JOIN public.transaction_item i ON i.transaction_id = x.id
    WHERE i.to_team_id = t.id AND i.player_id IS NOT NULL
      AND x.status = 'complete' AND x.type IN ('waiver', 'free_agent')
  ) END AS pickups
FROM public.team t
JOIN public.season s ON s.year = t.year
LEFT JOIN average ON average.year = t.year
LEFT JOIN scoring ON scoring.year = t.year AND scoring.manager_id = t.manager
LEFT JOIN knocked_out k ON k.year = t.year AND k.manager_id = t.manager
LEFT JOIN place ON place.year = t.year AND place.manager_id = t.manager;
