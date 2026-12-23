-- Every page that shows a finish like "WR4" added up all 104,000 stat lines again,
-- which took over a second on the live server. The totals only change in a sync,
-- so they're saved now, and the scripts refresh them when they finish.
DROP VIEW public.player_season_finish;
CREATE MATERIALIZED VIEW public.player_season_finish AS
SELECT w.year, w.player_id, p.position, count(*) AS games, sum(w.points) AS points,
  rank() OVER (PARTITION BY w.year, p.position ORDER BY sum(w.points) DESC) AS finish
FROM public.player_week_points w
JOIN public.player p ON p.id = w.player_id
GROUP BY w.year, w.player_id, p.position;
COMMENT ON MATERIALIZED VIEW public.player_season_finish IS 'Saved totals. Run refresh_fantasy_stats() after changing player_week, lineup_entry, season or player.';

-- The unique index lets a refresh run without blocking readers.
CREATE UNIQUE INDEX player_season_finish_key ON public.player_season_finish (player_id, year);
CREATE INDEX player_season_finish_year_idx ON public.player_season_finish (year);
REVOKE ALL ON public.player_season_finish FROM anon, authenticated;
GRANT SELECT ON public.player_season_finish TO anon, authenticated, service_role;

-- It checks the caller itself: some Supabase Postgres versions crash when a role is
-- refused a function by its permissions.
CREATE FUNCTION public.refresh_fantasy_stats() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET statement_timeout = '60s' AS $$
BEGIN
  IF current_setting('role') IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'Only the sync can refresh these';
  END IF;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.player_season_finish;
END
$$;

-- A function with its own settings can't be merged into the query that calls it, so
-- this one ran by itself thousands of times a page. It reads no tables, so it doesn't
-- need a search path.
ALTER FUNCTION public.fantasy_week_times(integer, integer) RESET search_path;

-- The same answer as before, much sooner. Most claims go through between weeks, so
-- it stops there. For the rest, the planner expected far more rows than there are
-- and read whole tables, so it's told to use the indexes.
CREATE OR REPLACE FUNCTION public.move_during_week(move_id bigint)
RETURNS smallint LANGUAGE plpgsql STABLE
SET search_path = public SET enable_hashjoin = off SET enable_mergejoin = off SET enable_seqscan = off AS $$
DECLARE
  g record;
  found_week smallint;
BEGIN
  -- Week 1 opens between September 3 and 10, so only the nearest few weeks can match.
  SELECT x.occurred_at AS moved_at, n.week, w.* INTO g
  FROM transaction x
  CROSS JOIN LATERAL (SELECT (x.occurred_at::date - make_date(x.year::int, 9, 4)) / 7 AS near) d
  CROSS JOIN LATERAL generate_series(greatest(d.near - 1, 1), least(d.near + 2, 18)) n (week)
  CROSS JOIN LATERAL fantasy_week_times(x.year::int, n.week) w
  WHERE x.id = move_id AND x.occurred_at >= w.kickoff AND x.occurred_at < w.over;
  IF NOT FOUND THEN RETURN NULL; END IF;

  WITH RECURSIVE led_to (id, moved_at) AS (
      SELECT move_id, g.moved_at
      UNION
      SELECT y.id, y.occurred_at
      FROM led_to l
      JOIN transaction_item i ON i.transaction_id = l.id AND i.player_id IS NOT NULL
      JOIN transaction_item o ON o.player_id = i.player_id
      JOIN transaction y ON y.id = o.transaction_id AND y.status = 'complete'
      WHERE g.moved_at >= g.sunday AND y.occurred_at >= l.moved_at AND y.occurred_at < g.over
    ), item AS (
      SELECT l.id, l.moved_at, x.type, i.player_id, i.from_team_id, i.to_team_id, g.week, g.kickoff, g.sunday
      FROM led_to l
      JOIN transaction x ON x.id = l.id
      JOIN transaction_item i ON i.transaction_id = l.id AND i.player_id IS NOT NULL
    )
    SELECT min(m.week)::smallint INTO found_week
    FROM item m
    LEFT JOIN lineup_entry new ON new.team_id = m.to_team_id AND new.player_id = m.player_id AND new.week = m.week
    LEFT JOIN lineup_entry old ON old.team_id = m.from_team_id AND old.player_id = m.player_id AND old.week = m.week
    CROSS JOIN LATERAL (
      SELECT coalesce(bool_or(i.from_team_id = m.to_team_id AND y.occurred_at BETWEEN m.kickoff AND m.moved_at), false) AS had_already,
        coalesce(bool_or(y.occurred_at >= m.kickoff AND y.occurred_at < m.moved_at), false) AS just_moved
      FROM transaction y
      JOIN transaction_item i ON i.transaction_id = y.id
      WHERE i.player_id = m.player_id AND y.status = 'complete' AND y.id <> m.id
    ) o
    WHERE CASE WHEN m.moved_at >= m.sunday
      THEN (new.is_starter OR (m.type <> 'trade' AND new.points <> 0)) AND NOT o.had_already
      ELSE old.id IS NOT NULL OR o.just_moved
    END;
  RETURN found_week;
END
$$;

NOTIFY pgrst, 'reload schema';
