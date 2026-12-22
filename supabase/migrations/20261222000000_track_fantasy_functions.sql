-- The seven fantasy functions exactly as they run in production (read with
-- pg_get_functiondef on 2026-12-22). Replaying this there changes nothing;
-- locally it replaces the empty stubs from the snapshot migration.

CREATE OR REPLACE FUNCTION public.all_time()
 RETURNS SETOF all_time_object
 LANGUAGE plpgsql
AS $function$
  begin
  return query select manager.name as name,
        manager.is_active as is_active,
       (SELECT COUNT(*)
        FROM game 
        WHERE (home_team = manager.id OR away_team = manager.id) and game.is_playoffs = false and game.is_toilet_bowl = false)
        AS total_games,
        (SELECT COUNT(*)
        FROM game 
        WHERE winning_team = manager.id and game.is_playoffs = false and game.is_toilet_bowl = false)
        AS total_wins,
        (SELECT COUNT(*)
        FROM game 
        WHERE (home_team = manager.id OR away_team = manager.id) and game.is_playoffs = true and game.is_toilet_bowl = false and game.is_winners_bracket and game.is_bye_week = false)
        AS playoff_games,
        (SELECT COUNT(*)
        FROM game 
        WHERE winning_team = manager.id and game.is_playoffs = true and game.is_toilet_bowl = false and game.is_winners_bracket and game.is_bye_week = false)
        AS playoff_wins,
        (SELECT SUM(CASE WHEN manager.id = game.home_team and game.is_playoffs = false and game.is_toilet_bowl = false THEN game.home_score END) +
                SUM(CASE WHEN manager.id = game.away_team and game.is_playoffs = false and game.is_toilet_bowl = false THEN game.away_score END) 
        FROM game 
        WHERE game.away_team = manager.id or game.home_team = manager.id)
        AS total_points_for,
        (SELECT SUM(CASE WHEN manager.id = game.home_team and game.is_playoffs = false and game.is_toilet_bowl = false THEN game.away_score END) +
                SUM(CASE WHEN manager.id = game.away_team and game.is_playoffs = false and game.is_toilet_bowl = false THEN game.home_score END) 
        FROM game 
        WHERE game.away_team = manager.id or game.home_team = manager.id)
        AS total_points_against,
        (SELECT COUNT(*)
        FROM high_point 
        WHERE high_point.high_point_manager = manager.id)
        AS high_point_weeks,
        (SELECT COUNT(*)
        FROM high_point 
        WHERE high_point.low_point_manager = manager.id)
        AS low_point_weeks,
        (SELECT SUM(CASE WHEN manager.id = team.manager THEN team.transactions END)
        FROM team 
        WHERE team.manager = manager.id)
        AS transactions,
        (SELECT SUM(CASE WHEN manager.id = team.manager THEN team.trades END)
        FROM team 
        WHERE team.manager = manager.id)
        AS trades,
        (SELECT COUNT(*)
        FROM season 
        WHERE season.champ = manager.id)
        AS championships,
        (SELECT COUNT(*)
        FROM team 
        WHERE team.manager = manager.id and team.made_playoffs = true)
        AS playoff_births,
        (SELECT COUNT(*)
        FROM team 
        WHERE team.manager = manager.id)
        AS total_seasons
       from manager
       GROUP BY manager.id;
  end;
$function$
;
CREATE OR REPLACE FUNCTION public.head_to_head(team_one integer, team_two integer)
 RETURNS SETOF head_to_head_object
 LANGUAGE plpgsql
AS $function$
  begin
  return query select manager.name as name,
       (SELECT COUNT(*)
        FROM game 
        WHERE (game.is_toilet_bowl = false and game.is_playoffs = false and home_team in (team_one, team_two) and away_team in (team_one, team_two)))
        AS total_games,
        (SELECT COUNT(*)
        FROM game 
        WHERE winning_team = manager.id and game.is_toilet_bowl = false and game.is_playoffs = false and (home_team in (team_one, team_two) and away_team in (team_one, team_two)))
        AS total_wins,
        (SELECT COUNT(*)
        FROM game 
        WHERE (game.is_playoffs = true and game.is_toilet_bowl = false and game.is_winners_bracket = true and home_team in (team_one, team_two) and away_team in (team_one, team_two)))
        AS playoff_games,
        (SELECT COUNT(*)
        FROM game 
        WHERE winning_team = manager.id and game.is_playoffs = true and game.is_winners_bracket = true and game.is_toilet_bowl = false and (home_team in (team_one, team_two) and away_team in (team_one, team_two)))
        AS playoff_wins,
        (SELECT SUM(CASE WHEN manager.id = game.home_team THEN game.home_score ELSE 0 END) +
                SUM(CASE WHEN manager.id = game.away_team THEN game.away_score ELSE 0 END) 
        FROM game 
        WHERE game.away_team in (team_one, team_two) and game.home_team in (team_one, team_two) and ((game.is_toilet_bowl = false and game.is_playoffs = false) or (game.is_playoffs = true and game.is_winners_bracket = true)))
        AS total_points_for,
        (SELECT SUM(CASE WHEN manager.id = game.home_team THEN game.away_score ELSE 0 END) +
                SUM(CASE WHEN manager.id = game.away_team THEN game.home_score ELSE 0 END) 
        FROM game 
        WHERE game.away_team in (team_one, team_two) and game.home_team in (team_one, team_two) and ((game.is_toilet_bowl = false and game.is_playoffs = false) or (game.is_playoffs = true and game.is_winners_bracket = true)))
        AS total_points_against,
        (SELECT COUNT(*)
        FROM high_point 
        WHERE high_point.high_point_manager = manager.id)
        AS high_point_weeks,
        (SELECT COUNT(*)
        FROM high_point 
        WHERE high_point.low_point_manager = manager.id)
        AS low_point_weeks,
        (SELECT SUM(CASE WHEN manager.id = team.manager THEN team.transactions END)
        FROM team 
        WHERE team.manager = manager.id)
        AS transactions,
        (SELECT SUM(CASE WHEN manager.id = team.manager THEN team.trades END)
        FROM team 
        WHERE team.manager = manager.id)
        AS trades,
        (SELECT COUNT(*)
        FROM season 
        WHERE season.champ = manager.id)
        AS championships,
        (SELECT COUNT(*)
        FROM team 
        WHERE team.manager = manager.id and team.made_playoffs = true)
        AS playoff_births,
        (SELECT COUNT(*)
        FROM team 
        WHERE team.manager = manager.id)
        AS total_seasons
       from manager
       where manager.id in (team_one, team_two)
       GROUP BY manager.id;
  end;
$function$
;
CREATE OR REPLACE FUNCTION public.head_to_head_matchups(team_one integer, team_two integer)
 RETURNS SETOF game_details
 LANGUAGE plpgsql
AS $function$
  begin
  return query select game.week,
        game.year,
       game.home_score as home_score,
       game.away_score as away_score,
       home_manager.name as home_manager_name,
       home_team.team_name as home_team,
       home_team.logo as home_logo,
       game.home_seed as home_seed,
       away_manager.name as away_manager_name,
       away_team.team_name as away_team,
       away_team.logo as away_logo,
       game.away_seed as away_seed,
       game.is_playoffs as is_playoffs,
       game.is_winners_bracket as is_winners_bracket,
       game.is_toilet_bowl as is_toilet_bowl,
       game.is_bye_week as is_bye_week,
       CASE
        WHEN high_point.high_point_manager = game.away_team THEN away_manager.name
        WHEN high_point.high_point_manager = game.home_team THEN home_manager.name
        ELSE null
       END AS high_point,
       CASE
        WHEN high_point.low_point_manager = game.away_team THEN away_manager.name
        WHEN high_point.low_point_manager = game.home_team THEN home_manager.name
        ELSE null
       END AS low_point
       from game 
       join manager away_manager on away_manager.id = game.away_team 
       join manager home_manager on home_manager.id = game.home_team 
       join team home_team on home_team.manager = game.home_team and home_team.year = game.year
       join team away_team on away_team.manager = game.away_team and away_team.year = game.year
       join high_point on high_point.year = game.year and high_point.week = game.week
       where game.home_team in (team_one, team_two) and game.away_team in (team_one, team_two);
  end;
$function$
;
CREATE OR REPLACE FUNCTION public.manager_seasons(manager_id integer)
 RETURNS SETOF manager_season_object
 LANGUAGE plpgsql
AS $function$
  begin
  return query select team.year,
       (SELECT COUNT(*)
        FROM game 
        WHERE (home_team = manager_id OR away_team = manager_id) and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = team.year)
        AS total_games,
        (SELECT COUNT(*)
        FROM game 
        WHERE winning_team = manager_id and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = team.year)
        AS total_wins,
        (SELECT COUNT(*)
        FROM game 
        WHERE (home_team = manager_id OR away_team = manager_id) and game.is_playoffs = true and game.is_toilet_bowl = false and game.is_winners_bracket and game.is_bye_week = false and game.year = team.year)
        AS playoff_games,
        (SELECT COUNT(*)
        FROM game 
        WHERE winning_team = manager_id and game.is_playoffs = true and game.is_toilet_bowl = false and game.is_winners_bracket and game.is_bye_week = false and game.year = team.year)
        AS playoff_wins,
        (SELECT SUM(CASE WHEN manager_id = game.home_team and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = team.year THEN game.home_score else 0 END) +
                SUM(CASE WHEN manager_id = game.away_team and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = team.year THEN game.away_score else 0 END) 
        FROM game 
        WHERE game.away_team = manager_id or game.home_team = manager_id and game.year = team.year)
        AS total_points_for,
        (SELECT SUM(CASE WHEN manager_id = game.home_team and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = team.year THEN game.away_score else 0 END) +
                SUM(CASE WHEN manager_id = game.away_team and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = team.year THEN game.home_score else 0 END) 
        FROM game 
        WHERE game.away_team = manager_id or game.home_team = manager_id and game.year = team.year)
        AS total_points_against,
        (SELECT COUNT(*)
        FROM high_point 
        WHERE high_point.high_point_manager = manager_id and high_point.year = team.year)
        AS high_point_weeks,
        (SELECT COUNT(*)
        FROM high_point 
        WHERE high_point.low_point_manager = manager_id and high_point.year = team.year)
        AS low_point_weeks,
        logo,
        playoff_seed
       from team
       where team.manager = manager_id
       ORDER BY team.year;
  end;
$function$
;
CREATE OR REPLACE FUNCTION public.opponents(manager_id integer)
 RETURNS SETOF opponents_object
 LANGUAGE plpgsql
AS $function$
  begin
  return query select manager.name,
    manager.id,
       (SELECT COUNT(*)
        FROM game 
        WHERE (game.is_toilet_bowl = false and home_team in (manager.id, manager_id) and away_team in (manager.id, manager_id)))
        AS total_games,
        (SELECT COUNT(*)
        FROM game 
        WHERE winning_team = manager_id and game.is_toilet_bowl = false and (home_team in (manager.id, manager_id) and away_team in (manager.id, manager_id)))
        AS total_wins
       from manager
       where manager.id in (SELECT DISTINCT CASE
            WHEN away_team = manager_id  THEN home_team
            WHEN home_team = manager_id THEN away_team
        END AS manager_id
        FROM game
        WHERE away_team = manager_id OR home_team = manager_id)
       GROUP BY manager.id;
  end;
$function$
;
CREATE OR REPLACE FUNCTION public.season_details(season_year integer)
 RETURNS SETOF season_details_object
 LANGUAGE plpgsql
AS $function$
  begin
  return query select (SELECT name
        FROM manager 
        WHERE team.manager = manager.id)
        AS manager_name,
       (SELECT COUNT(*)
        FROM game 
        WHERE (home_team = team.manager OR away_team = team.manager) and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = season_year)
        AS total_games,
        (SELECT COUNT(*)
        FROM game 
        WHERE winning_team = team.manager and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = season_year)
        AS total_wins,
        (SELECT COUNT(*)
        FROM game 
        WHERE (home_team = team.manager OR away_team = team.manager) and game.is_playoffs = true and game.is_winners_bracket = true and game.year = season_year and game.is_winners_bracket and game.is_bye_week = false)
        AS playoff_games,
        (SELECT COUNT(*)
        FROM game 
        WHERE winning_team = team.manager and game.is_playoffs = true and game.is_winners_bracket = true and game.year = season_year and game.is_winners_bracket and game.is_bye_week = false)
        AS playoff_wins,
        (SELECT SUM(CASE WHEN team.manager = game.home_team and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = season_year THEN game.home_score else 0 END) +
                SUM(CASE WHEN team.manager = game.away_team and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = season_year THEN game.away_score else 0 END) 
        FROM game 
        WHERE game.away_team = team.manager or game.home_team = team.manager and game.year = season_year)
        AS total_points_for,
        (SELECT SUM(CASE WHEN team.manager = game.home_team and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = season_year THEN game.away_score else 0 END) +
                SUM(CASE WHEN team.manager = game.away_team and game.is_playoffs = false and game.is_toilet_bowl = false and game.year = season_year THEN game.home_score else 0 END) 
        FROM game 
        WHERE game.away_team = team.manager or game.home_team = team.manager and game.year = season_year)
        AS total_points_against,
        (SELECT COUNT(*)
        FROM high_point 
        WHERE high_point.high_point_manager = team.manager and high_point.year = season_year)
        AS high_point_weeks,
        (SELECT COUNT(*)
        FROM high_point 
        WHERE high_point.low_point_manager = team.manager and high_point.year = season_year)
        AS low_point_weeks,
        (SELECT COUNT(*)
        FROM season 
        WHERE season.champ = team.manager and season.year = season_year)
        AS championships
       from team
       where team.year = season_year
       GROUP BY team.manager;
  end;
$function$
;
CREATE OR REPLACE FUNCTION public.week_matchups(season_year integer, selected_week integer)
 RETURNS SETOF game_details
 LANGUAGE plpgsql
AS $function$
  begin
  return query select game.week as week,
      game.year as year,
       game.home_score as home_score,
       game.away_score as away_score,
       home_manager.name as home_manager_name,
       home_team.team_name as home_team,
       home_team.logo as home_logo,
       game.home_seed as home_seed,
       away_manager.name as away_manager_name,
       away_team.team_name as away_team,
       away_team.logo as away_logo,
       game.away_seed as away_seed,
       game.is_playoffs as is_playoffs,
       game.is_winners_bracket as is_winners_bracket,
       game.is_toilet_bowl as is_toilet_bowl,
       game.is_bye_week as is_bye_week,
       CASE
        WHEN high_point.high_point_manager = game.away_team THEN away_manager.name
        WHEN high_point.high_point_manager = game.home_team THEN home_manager.name
        ELSE null
       END AS high_point,
       CASE
        WHEN high_point.low_point_manager = game.away_team THEN away_manager.name
        WHEN high_point.low_point_manager = game.home_team THEN home_manager.name
        ELSE null
       END AS low_point
       from game 
       left join manager away_manager on away_manager.id = game.away_team 
       left join manager home_manager on home_manager.id = game.home_team 
       left join team home_team on home_team.manager = game.home_team and home_team.year = game.year
       left join team away_team on away_team.manager = game.away_team and away_team.year = game.year
       left join high_point on high_point.year = game.year and high_point.week = game.week
       where game.year = season_year and game.week = selected_week;
  end;
$function$
;
