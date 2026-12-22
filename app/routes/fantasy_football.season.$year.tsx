import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import type { ShouldRevalidateFunction } from "@remix-run/react";
import { Link, isRouteErrorResponse, useLoaderData, useRouteError } from "@remix-run/react";
import { Fragment, useId, useState } from "react";

import ErrorState from "~/components/ErrorState";
import {
  Chevron,
  ExpandableCard,
  FantasyPageHeader,
  FantasyPageMain,
  FantasySection,
  KeyValueList,
  ManagerCircle,
  Note,
  PlayerRow,
  SortChips,
  StatGrid,
  SummaryFacts,
  TextLink,
  cardClass,
  contentClass,
  focusClass,
  labelClass,
  useFantasyLeague,
  useOpenCard,
  useUrlChoice,
} from "~/components/FantasyParts";
import SeasonWeek from "~/components/SeasonWeek";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import { formatTeamPoints, numberWord } from "~/utils/fantasy/labels";
import { fantasyPaths } from "~/utils/fantasy/paths";
import {
  formatItems,
  playoffPicture,
  playoffsNotice,
  seasonEyebrow,
  seasonFacts,
  seasonSubtitle,
  sortTeams,
  summarizeSeason,
  teamRecord,
  teamSorts,
  teamSortValues,
  teamValue,
  type SeasonTeam,
  type WeekResult,
} from "~/utils/fantasy/season-page";
import { benchText, scoringChanges, scoringSections, startersText } from "~/utils/fantasy/season-rules";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

const OLD_WEEK_VIEW = "week-by-week";

/** Season card, or the week / single-game card when the URL points at one. */
const seasonPreview = (request: Request, year: string) => {
  const search = new URL(request.url).searchParams;
  const week = search.get("view") === OLD_WEEK_VIEW ? search.get("week") : null;
  const game = search.get("game");
  if (week && game) return getPreview(request, "matchup", { year, week, game });
  if (week) return getPreview(request, "week", { year, week });
  return getPreview(request, "season", { year });
};

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const yearText = params.year ?? "";
  if (!/^\d{4}$/.test(yearText)) throw new Response("No such season", { status: 404 });
  const year = Number(yearText);

  const [preview, seasons, details, teamSeasons, games, topPlayers, scoring] = await Promise.all([
    seasonPreview(request, yearText),
    supabase.from("season").select().order("year"),
    supabase.rpc("season_details", { season_year: year }),
    supabase.from("team_season").select().eq("year", year),
    supabase
      .from("manager_game")
      .select("week, manager_id, opponent_id, points_for, points_against, won, tied, is_regular_season, is_playoff_game, is_bye_week")
      .eq("year", year),
    supabase.rpc("team_top_players", { season_year: year }),
    supabase.from("season_scoring").select("year, stat, points").in("year", [year - 1, year]),
  ]);
  const row = seasons.data?.find((season) => season.year === year);
  if (seasons.data && !row) throw new Response("No such season", { status: 404 });

  const teamIds = (teamSeasons.data ?? []).flatMap((team) => (team.team_id === null ? [] : [team.team_id]));
  const search = new URL(request.url).searchParams;
  const totalWeeks = row?.total_weeks ?? (row?.regular_season_weeks ?? 0) + 3;
  const week = Math.min(Math.max(Math.trunc(Number(search.get("week"))) || 1, 1), totalWeeks);
  const [unknownStarts, matchups] = await Promise.all([
    supabase.from("lineup_entry").select("team_id").in("team_id", teamIds).eq("is_starter", true).eq("certainty", "unknown"),
    search.get("view") === OLD_WEEK_VIEW
      ? supabase.rpc("week_matchups", { selected_week: week, season_year: year })
      : null,
  ]);

  const error = [seasons, details, teamSeasons, games, topPlayers, scoring, unknownStarts, matchups].find(
    (result) => result?.error
  )?.error;
  if (error) console.error(`Season ${year} could not be loaded:`, error.message);
  if (error || !row) return { preview, year, data: null };

  const season = { ...row, total_weeks: totalWeeks };
  const rules = scoring.data ?? [];
  const slots = season.roster_slots;
  const teamByManager = new Map((teamSeasons.data ?? []).map((team) => [team.manager_id, team.team_id]));
  return {
    preview,
    year,
    data: {
      season,
      summary: summarizeSeason(season, details.data ?? [], teamSeasons.data ?? [], games.data ?? []),
      previousYear: seasons.data?.some((other) => other.year === year - 1) ? year - 1 : null,
      nextYear: seasons.data?.some((other) => other.year === year + 1) ? year + 1 : null,
      topPlayers: topPlayers.data ?? [],
      unknownStarts: Object.fromEntries(
        [...teamByManager].map(([managerId, teamId]) => [
          managerId,
          (unknownStarts.data ?? []).filter((start) => start.team_id === teamId).length,
        ])
      ) as Record<number, number>,
      scoring: scoringSections(rules.filter((rule) => rule.year === year), !slots || slots.includes("K")),
      changes: scoringChanges(
        year,
        rules.filter((rule) => rule.year === year),
        year - 1,
        rules.filter((rule) => rule.year === year - 1)
      ),
      week: matchups ? { number: week, matchups: matchups.data ?? [], highlightGame: search.get("game") } : null,
    },
  };
};

const seasonMeta = previewMeta();
export const meta: MetaFunction<typeof loader> = (args) =>
  args.data ? seasonMeta(args) : [{ title: "Season not found" }];

// Sorting only changes the order of what's shown.
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) => {
  const withoutSort = (url: URL) => {
    const params = new URLSearchParams(url.search);
    params.delete("sort");
    return `${url.pathname}?${params}`;
  };
  return currentUrl.search !== nextUrl.search && withoutSort(currentUrl) === withoutSort(nextUrl)
    ? false
    : defaultShouldRevalidate;
};

type SeasonData = NonNullable<ReturnType<typeof useLoaderData<typeof loader>>["data"]>;

function YearLinks({ year, previousYear, nextYear }: { year: number; previousYear: number | null; nextYear: number | null }) {
  const linkClass = `flex min-h-[48px] min-w-[80px] items-center text-ink no-underline hover:text-accent-text ${focusClass}`;
  return (
    <nav aria-label="Other seasons" className="border-b-[1.5px] border-line bg-paper-muted">
      <div className={`${contentClass} flex items-center justify-between font-mono text-[14.5px] font-semibold`}>
        {previousYear ? (
          <Link to={fantasyPaths.season(previousYear)} prefetch="intent" className={linkClass}>
            <span aria-hidden="true">←&nbsp;</span>
            <span className="sr-only">Previous season, </span>
            {previousYear}
          </Link>
        ) : (
          <span className="min-w-[80px]" />
        )}
        <span>{year} season</span>
        {nextYear ? (
          <Link to={fantasyPaths.season(nextYear)} prefetch="intent" className={`${linkClass} justify-end`}>
            <span className="sr-only">Next season, </span>
            {nextYear}
            <span aria-hidden="true">&nbsp;→</span>
          </Link>
        ) : (
          <span className="min-w-[80px]" />
        )}
      </div>
    </nav>
  );
}

const tileClass = `${cardClass} flex min-h-[56px] w-full items-center justify-between gap-2 px-3.5 py-1.5 text-left text-[15px] font-semibold leading-tight no-underline hover:text-accent-text ${focusClass}`;

function LinkTile({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className={tileClass}>
      {children}
      <span aria-hidden="true">→</span>
    </Link>
  );
}

function SeasonLinks({ season, summary }: Pick<SeasonData, "season" | "summary">) {
  const names = useFantasyLeague();
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);
  const noticeId = useId();
  const hasPlayoffs = summary.stage === "playoffs" || summary.stage === "complete";

  return (
    <>
      <div className="grid grid-cols-2 gap-2 wide:grid-cols-4 [@media(min-width:1720px)]:!grid-cols-1">
        <LinkTile to={fantasyPaths.seasonWeek(season.year, summary.stage === "complete" ? 1 : Math.max(summary.lastWeek, 1))}>
          Weekly games
        </LinkTile>
        {hasPlayoffs ? (
          <LinkTile to={fantasyPaths.seasonWeek(season.year, season.regular_season_weeks + 1)}>Playoffs</LinkTile>
        ) : (
          <button
            type="button"
            aria-expanded={isNoticeOpen}
            aria-controls={noticeId}
            onClick={() => setIsNoticeOpen((isOpen) => !isOpen)}
            className={tileClass}
          >
            Playoffs
            <Chevron isOpen={isNoticeOpen} />
          </button>
        )}
        <LinkTile to={fantasyPaths.draft(season.year)}>Draft</LinkTile>
        <LinkTile to={fantasyPaths.moves(season.year)}>Trades and waivers</LinkTile>
      </div>
      {hasPlayoffs ? null : (
        <div id={noticeId} role="status">
          {isNoticeOpen ? (
            <Note>
              <strong>The playoffs haven't started.</strong> {playoffsNotice(season, summary, names)}
            </Note>
          ) : null}
        </div>
      )}
    </>
  );
}

const resultNames = { W: "win", L: "loss", T: "tie" };

function WeekResults({ results, weeks }: { results: WeekResult[]; weeks: number }) {
  if (!results.length) return null;
  const last = results[results.length - 1].week;
  return (
    <div className="flex flex-col gap-[3px]">
      <h3 className={labelClass}>{last > 1 ? `Weeks 1-${last}` : "Week 1"}</h3>
      <ol className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {results.map(({ week, result }) => (
          <li
            key={week}
            style={{ gridColumn: week }}
            className={`flex h-6 items-center justify-center border border-line font-mono text-[11px] font-semibold ${
              result === "W" ? "bg-ink text-paper" : "bg-surface text-ink"
            }`}
          >
            <span aria-hidden="true">{result}</span>
            <span className="sr-only">
              Week {week}, {resultNames[result]}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function TeamDetails({ team, data }: { team: SeasonTeam; data: SeasonData }) {
  const { year, regular_season_weeks: weeks } = data.season;
  const players = data.topPlayers.filter((player) => player.team_manager_id === team.managerId);
  const unknown = data.unknownStarts[team.managerId] ?? 0;
  return (
    <>
      {data.summary.lastWeek ? (
        <StatGrid
          stats={[
            { label: "Record", value: teamRecord(team), phoneOnly: true },
            { label: "Points for", value: formatTeamPoints(team.pointsFor, year), phoneOnly: true },
            { label: "Against", value: formatTeamPoints(team.pointsAgainst, year), phoneOnly: true },
            { label: "High weeks", value: team.highWeeks, phoneOnly: true },
            { label: "Low weeks", value: team.lowWeeks, phoneOnly: true },
            { label: "Pickups", value: team.pickups ?? "-", phoneOnly: true },
          ]}
        />
      ) : null}
      <WeekResults results={team.results} weeks={weeks} />
      {players.length ? (
        <div>
          <h3 className={labelClass}>Top players, points as a starter</h3>
          {players.map((player) => (
            <PlayerRow
              key={player.player_id}
              to={fantasyPaths.player(player.player_id, year)}
              player={{
                name: player.player_name,
                position: player.position,
                headshotPath: player.headshot_path,
                nflTeam: player.nfl_team,
              }}
              points={player.start_points}
              finish={player.finish}
            />
          ))}
          {unknown ? (
            <p className="pt-2 text-[13px] leading-[1.4] text-ink-muted">
              We don't know who filled {numberWord(unknown)} of this team's starting spots, so those points aren't
              counted for anyone.
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-x-[22px]">
        <TextLink to={fantasyPaths.draft(year, { managerId: team.managerId })}>Draft</TextLink>
        <TextLink to={fantasyPaths.manager(team.managerId)}>Manager</TextLink>
        <TextLink to={fantasyPaths.moves(year)}>Moves</TextLink>
      </div>
    </>
  );
}

function Standings({ data }: { data: SeasonData }) {
  const { season, summary } = data;
  const { fullName } = useFantasyLeague();
  const [sort, setSort] = useUrlChoice("sort", teamSortValues);
  const hasScores = summary.lastWeek > 0;
  const teams = sortTeams(summary.teams, hasScores ? sort : "record");
  const picture = playoffPicture(season, summary);
  const openCard = useOpenCard(hasScores ? season.champ ?? teams[0]?.managerId : null);

  if (!teams.length) {
    return (
      <FantasySection title="Teams">
        <Note>No teams have joined this season yet.</Note>
      </FantasySection>
    );
  }
  return (
    <FantasySection title={hasScores ? "Standings" : "Teams"}>
      {hasScores ? (
        <SortChips label="Sort teams by" options={teamSorts} value={sort} onChange={setSort} />
      ) : null}
      <div className="flex flex-col gap-2">
        {teams.map((team, index) => (
          <Fragment key={team.managerId}>
            <ExpandableCard
              {...openCard(team.managerId)}
              rank={hasScores ? index + 1 : undefined}
              media={
                <ManagerCircle
                  manager={{ id: team.managerId, name: team.managerName, logoPath: team.logoPath }}
                  scope="season"
                />
              }
              title={fullName(team.managerId)}
              subtitle={team.teamName}
              highlight={
                picture?.lastSpotManagerId === team.managerId ? "Last playoff spot, on points" : team.outcome
              }
              stats={
                hasScores
                  ? [
                      { label: "Points for", value: formatTeamPoints(team.pointsFor, season.year) },
                      { label: "Against", value: formatTeamPoints(team.pointsAgainst, season.year) },
                      { label: "High", value: team.highWeeks },
                      { label: "Low", value: team.lowWeeks },
                      { label: "Pickups", value: team.pickups ?? "-" },
                    ]
                  : undefined
              }
              value={hasScores ? teamValue(team, sort, season.year) : undefined}
            >
              <TeamDetails team={team} data={data} />
            </ExpandableCard>
            {picture && sort === "record" && index + 1 === picture.spotsByRecord ? (
              <p className={`${labelClass} border-b-2 border-accent py-1 !text-accent-text`}>
                Top {picture.spotsByRecord} make the playoffs, plus the top scorer below
              </p>
            ) : null}
          </Fragment>
        ))}
      </div>
    </FantasySection>
  );
}

function Rules({ season, summary, scoring, changes }: SeasonData) {
  const openCard = useOpenCard();
  const slots = season.roster_slots;
  return (
    <FantasySection title={`How ${season.year} ${summary.stage === "complete" ? "worked" : "works"}`}>
      {changes ? <Note>{changes}</Note> : null}
      <ExpandableCard compact title="Format and lineup" {...openCard("format")}>
        <KeyValueList
          items={[
            ...formatItems(season, summary.teams.length),
            ...(slots?.length
              ? [
                  { label: "Starters", value: startersText(slots) },
                  { label: "Bench", value: benchText(slots) },
                ]
              : []),
          ]}
        />
      </ExpandableCard>
      {scoring.length ? (
        <ExpandableCard compact title="Scoring" {...openCard("scoring")}>
          {scoring.map((section) => (
            <div key={section.title}>
              <h3 className={labelClass}>{section.title}</h3>
              <KeyValueList items={section.items} />
            </div>
          ))}
        </ExpandableCard>
      ) : null}
      <ExpandableCard compact title="Waivers and trades" {...openCard("waivers")}>
        <KeyValueList
          items={[
            { label: "Waiver budget", value: season.waiver_budget ? `$${season.waiver_budget}` : "None, by waiver order" },
            { label: "Trade deadline", value: season.trade_deadline_week ? `Week ${season.trade_deadline_week}` : "None" },
          ]}
        />
      </ExpandableCard>
    </FantasySection>
  );
}

function SeasonOverview({ data }: { data: SeasonData }) {
  const names = useFantasyLeague();
  const facts = seasonFacts(data.season, data.summary, names);
  return (
    <div className="flex flex-col gap-[30px] wide:gap-8 [@media(min-width:1720px)]:grid [@media(min-width:1720px)]:grid-cols-[350px_minmax(0,1.6fr)_minmax(0,1fr)] [@media(min-width:1720px)]:items-start [@media(min-width:1720px)]:gap-11">
      <div className="flex min-w-0 flex-col gap-3.5">
        {facts ? <SummaryFacts facts={facts} stackOnWide /> : null}
        <SeasonLinks season={data.season} summary={data.summary} />
      </div>
      <div className="flex flex-col gap-[30px] [@media(min-width:1181px)]:grid [@media(min-width:1181px)]:grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)] [@media(min-width:1181px)]:items-start [@media(min-width:1181px)]:gap-9 [@media(min-width:1720px)]:contents">
        <Standings data={data} />
        <Rules {...data} />
      </div>
    </div>
  );
}

export default function SeasonPage() {
  const { year, data } = useLoaderData<typeof loader>();
  const names = useFantasyLeague();

  if (!data || names.hasError) {
    return (
      <>
        <FantasyPageHeader section="seasons" eyebrow="Season" title={year} />
        <FantasyPageMain>
          <ErrorState message="This season could not be loaded." />
        </FantasyPageMain>
      </>
    );
  }

  const { season, summary, week } = data;
  return (
    <>
      <FantasyPageHeader
        section="seasons"
        eyebrow={week ? "Weekly games" : seasonEyebrow(season, summary)}
        title={year}
        subtitle={week ? undefined : seasonSubtitle(season, summary, names)}
        back={week ? { to: fantasyPaths.season(year), label: `${year} season` } : undefined}
      />
      {week ? null : <YearLinks year={year} previousYear={data.previousYear} nextYear={data.nextYear} />}
      <FantasyPageMain>
        {week ? (
          <SeasonWeek
            year={year}
            week={week.number}
            totalWeeks={season.total_weeks}
            isPlayoffs={week.number > season.regular_season_weeks}
            matchups={week.matchups}
            highlightGame={week.highlightGame}
          />
        ) : (
          <SeasonOverview key={year} data={data} />
        )}
      </FantasyPageMain>
    </>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const { latestSeason } = useFantasyLeague();
  const isMissing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <>
      <FantasyPageHeader section="seasons" eyebrow="Season" title={isMissing ? "No such season" : "Season"} />
      <FantasyPageMain>
        <ErrorState
          title={isMissing ? "Season not found" : undefined}
          message={isMissing ? "The league has no season for that year." : "This season could not be loaded."}
        />
        {latestSeason ? (
          <TextLink to={fantasyPaths.season(latestSeason)}>Open the {latestSeason} season</TextLink>
        ) : null}
      </FantasyPageMain>
    </>
  );
}
