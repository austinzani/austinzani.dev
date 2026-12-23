-- When a week's first game and first Sunday games kick off, and when it's over.
-- Week 1 starts the Thursday after Labor Day. A few weeks didn't open on Thursday
-- night or Thanksgiving. weekTimes in move-week.ts is the same.
CREATE FUNCTION public.fantasy_week_times(season_year integer, week_number integer)
RETURNS TABLE (kickoff timestamptz, sunday timestamptz, over timestamptz) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT
    (d.thursday + coalesce(o.days, 0) + coalesce(o.at,
      CASE WHEN to_char(d.thursday, 'MMDD') BETWEEN '1122' AND '1128' THEN time '12:30' ELSE time '20:20' END))
      AT TIME ZONE 'America/New_York',
    (d.thursday + 3 + time '13:00') AT TIME ZONE 'America/New_York',
    (d.thursday + 5 + time '08:00') AT TIME ZONE 'America/New_York'
  FROM (
    SELECT make_date(season_year, 9, 1) + (8 - extract(dow FROM make_date(season_year, 9, 1))::int) % 7
      + 3 + 7 * (week_number - 1) AS thursday
  ) d
  LEFT JOIN (VALUES
    (2018, 16, 2, time '16:30'), (2019, 16, 2, time '13:00'), (2020, 6, 3, time '13:00'), (2020, 13, 3, time '13:00'),
    (2020, 16, 1, time '16:30'), (2021, 17, 3, time '13:00'), (2024, 17, -1, time '13:00'), (2025, 17, 0, time '13:00'), (2026, 1, -1, time '20:20'), (2026, 12, -1, time '20:00')
  ) o (year, week, days, at) ON o.year = season_year AND o.week = week_number
$$;

-- What a player scored in a team's lineup after a trade or claim, and in which
-- weeks. It stops when the team lets them go, so a second pickup by the same
-- team counts only its own starts and nothing is counted twice.
--
-- A move filed under a week can run as late as the Wednesday after it, so this goes
-- by the time. A drop ends things only from the first week that hadn't kicked off
-- yet. A team that drops and re-adds someone mid-week keeps that week's start with
-- the first pickup, unless the second came before the Sunday games.
CREATE FUNCTION public.starts_after_move(move_id bigint, to_team bigint, player bigint)
RETURNS TABLE (starts bigint, points numeric, weeks smallint[]) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH move AS (
    SELECT x.year, x.occurred_at FROM transaction x WHERE x.id = move_id
  ), other AS (
    SELECT x.occurred_at, i.from_team_id, i.to_team_id
    FROM move m
    JOIN transaction x ON x.year = m.year AND x.status = 'complete' AND x.id <> move_id
    JOIN transaction_item i ON i.transaction_id = x.id
    WHERE i.player_id = player AND to_team IN (i.from_team_id, i.to_team_id)
  ), later AS (
    SELECT min(o.occurred_at) FILTER (WHERE o.from_team_id = to_team) AS left_at,
      min(o.occurred_at) FILTER (WHERE o.to_team_id = to_team) AS back_at
    FROM other o JOIN move m ON o.occurred_at > m.occurred_at
  )
  SELECT count(*), coalesce(sum(l.points), 0), coalesce(array_agg(l.week ORDER BY l.week), '{}')
  FROM move m CROSS JOIN later
  JOIN lineup_entry l ON l.team_id = to_team AND l.player_id = player AND l.is_starter
  CROSS JOIN LATERAL fantasy_week_times(m.year::int, l.week) w
  WHERE m.occurred_at < w.over
    AND (later.left_at IS NULL OR later.left_at >= w.kickoff)
    AND (later.back_at IS NULL OR later.back_at >= w.sunday)
    AND NOT (m.occurred_at >= w.sunday AND EXISTS (
      SELECT 1 FROM other o
      WHERE o.from_team_id = to_team AND o.occurred_at >= w.kickoff AND o.occurred_at <= m.occurred_at))
$$;

-- The week a move came partway through, if the records show it did. After the Sunday
-- games began, that takes a new team's lineup with its player's start or points. A
-- bench proves nothing in a trade, or with no points: lineups were saved after the
-- games. Before those games, it takes an old team that still has the player it let
-- go, or a player who already moved since the week's first game. A move that led to
-- another one partway through a week came partway through it too. Null for any other.
CREATE FUNCTION public.move_during_week(move_id bigint)
RETURNS smallint LANGUAGE sql STABLE SET search_path = public AS $$
  WITH RECURSIVE game_week AS (
    SELECT x.occurred_at AS moved_at, n.week, w.*
    FROM transaction x
    CROSS JOIN generate_series(1, 18) n (week)
    CROSS JOIN LATERAL fantasy_week_times(x.year::int, n.week) w
    WHERE x.id = move_id AND x.occurred_at >= w.kickoff AND x.occurred_at < w.over
  ), led_to (id, moved_at) AS (
    SELECT move_id, g.moved_at FROM game_week g
    UNION
    SELECT y.id, y.occurred_at
    FROM led_to l
    CROSS JOIN game_week g
    JOIN transaction_item i ON i.transaction_id = l.id AND i.player_id IS NOT NULL
    JOIN transaction_item o ON o.player_id = i.player_id
    JOIN transaction y ON y.id = o.transaction_id AND y.status = 'complete'
    WHERE g.moved_at >= g.sunday AND y.occurred_at >= l.moved_at AND y.occurred_at < g.over
  ), item AS (
    SELECT l.id, l.moved_at, x.type, i.player_id, i.from_team_id, i.to_team_id, g.week, g.kickoff, g.sunday
    FROM led_to l
    CROSS JOIN game_week g
    JOIN transaction x ON x.id = l.id
    JOIN transaction_item i ON i.transaction_id = l.id AND i.player_id IS NOT NULL
  )
  SELECT min(m.week)::smallint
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
  END
$$;

DROP FUNCTION public.trade_history(integer);
CREATE FUNCTION public.trade_history(season_year integer DEFAULT NULL)
RETURNS TABLE (
  transaction_id bigint, year bigint, week smallint, occurred_at timestamptz,
  from_manager_id bigint, from_manager_name text, to_manager_id bigint, to_manager_name text,
  player_id bigint, player_name text, "position" text, faab smallint,
  starts_after bigint, start_points_after numeric, start_weeks_after smallint[], during_week smallint,
  headshot_path text, nfl_team text, season_points numeric, finish bigint
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH finishes AS MATERIALIZED (
    SELECT * FROM player_season_finish
  )
  SELECT x.id, x.year, x.week, x.occurred_at, fm.id, fm.name, tm.id, tm.name,
    p.id, p.name, p.position, i.faab, a.starts, a.points, a.weeks, move_during_week(x.id),
    p.headshot_path, player_nfl_team(p.id, x.year), f.points, f.finish
  FROM transaction x
  JOIN transaction_item i ON i.transaction_id = x.id
  LEFT JOIN team ft ON ft.id = i.from_team_id
  LEFT JOIN manager fm ON fm.id = ft.manager
  LEFT JOIN team tt ON tt.id = i.to_team_id
  LEFT JOIN manager tm ON tm.id = tt.manager
  LEFT JOIN player p ON p.id = i.player_id
  LEFT JOIN finishes f ON f.year = x.year AND f.player_id = i.player_id
  LEFT JOIN LATERAL starts_after_move(x.id, i.to_team_id, i.player_id) a ON i.player_id IS NOT NULL
  WHERE x.type = 'trade' AND x.status = 'complete' AND (season_year IS NULL OR x.year = season_year)
  ORDER BY x.occurred_at DESC, x.id, i.id
$$;

DROP FUNCTION public.season_waiver_bids(integer);
CREATE FUNCTION public.season_waiver_bids(season_year integer)
RETURNS TABLE (
  transaction_id bigint, week smallint, occurred_at timestamptz, bid smallint, manager_id bigint, manager_name text,
  player_id bigint, player_name text, "position" text, headshot_path text, nfl_team text,
  season_points numeric, finish bigint, starts_after bigint, start_points_after numeric, start_weeks_after smallint[],
  during_week smallint
) LANGUAGE sql STABLE SET search_path = public AS $$
  WITH finishes AS MATERIALIZED (
    SELECT * FROM player_season_finish WHERE year = season_year
  )
  SELECT x.id, x.week, x.occurred_at, x.bid, m.id, m.name, p.id, p.name, p.position, p.headshot_path,
    player_nfl_team(p.id, x.year), f.points, f.finish, a.starts, a.points, a.weeks,
    move_during_week(x.id)
  FROM transaction x
  JOIN transaction_item i ON i.transaction_id = x.id AND i.to_team_id IS NOT NULL
  JOIN team t ON t.id = i.to_team_id
  JOIN manager m ON m.id = t.manager
  JOIN player p ON p.id = i.player_id
  LEFT JOIN finishes f ON f.player_id = p.id
  CROSS JOIN LATERAL starts_after_move(x.id, i.to_team_id, p.id) a
  WHERE x.year = season_year AND x.type = 'waiver' AND x.status = 'complete' AND x.bid > 0
  ORDER BY x.bid DESC, a.points DESC, x.id
$$;

-- As before, with the week a move came partway through.
DROP FUNCTION public.player_moves(bigint, integer);
CREATE FUNCTION public.player_moves(player bigint, season_year integer DEFAULT NULL)
RETURNS TABLE (
  year bigint, week smallint, occurred_at timestamptz, type text,
  from_manager_id bigint, from_manager_name text, to_manager_id bigint, to_manager_name text,
  draft_round smallint, draft_pick smallint, bid smallint, also_moved jsonb, during_week smallint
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
  SELECT v.year, v.week, v.occurred_at, v.type, fm.id, fm.name, tm.id, tm.name, v.round, v.overall_pick, v.bid, o.items,
    move_during_week(v.transaction_id)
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
