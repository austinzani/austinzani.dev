import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import type { ShouldRevalidateFunction } from "@remix-run/react";
import { isRouteErrorResponse, useLoaderData, useRouteError } from "@remix-run/react";

import ErrorState from "~/components/ErrorState";
import {
  FantasyPageHeader,
  FantasyPageMain,
  FantasySection,
  GameCard,
  Note,
  StepControl,
  TextLink,
  TwoWaySwitch,
  useFantasyLeague,
  useUrlChoice,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import { gameColumns, readGames, roundSections, type Game, type GameSection } from "~/utils/fantasy/games";
import { fantasyPaths } from "~/utils/fantasy/paths";
import { playoffsStart } from "~/utils/fantasy/season-page";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

const views = ["weekly", "playoffs"] as const;

/** The week in the address, or the one the page opens on. */
function chosenWeek(search: URLSearchParams, lastWeek: number, firstChoice: number) {
  const week = Number(search.get("week"));
  return Number.isInteger(week) && week >= 1 && week <= lastWeek ? week : firstChoice;
}

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const yearText = params.year ?? "";
  if (!/^\d{4}$/.test(yearText)) throw new Response("No such season", { status: 404 });
  const year = Number(yearText);

  const [season, rows] = await Promise.all([
    supabase
      .from("season")
      .select("year, status, regular_season_weeks, total_weeks, playoff_team_count")
      .eq("year", year)
      .maybeSingle(),
    supabase.from("game_detail").select(gameColumns).eq("year", year),
  ]);
  if (!season.error && !season.data) throw new Response("No such season", { status: 404 });

  const error = season.error ?? rows.error;
  if (error) console.error(`Games of ${year} could not be loaded:`, error.message);
  if (error || !season.data) {
    return { preview: await getPreview(request, "season", { year }), year, data: null };
  }

  const total_weeks = season.data.total_weeks ?? season.data.regular_season_weeks + 3;
  const games = readGames(rows.data ?? [], { ...season.data, total_weeks });
  const lastWeek = Math.max(0, ...games.map((game) => game.week));
  const lastScoredWeek = Math.max(0, ...games.filter((game) => game.home.score).map((game) => game.week));
  const defaultWeek = season.data.status === "complete" ? 1 : lastScoredWeek || 1;

  const search = new URL(request.url).searchParams;
  const week = chosenWeek(search, lastWeek, defaultWeek);
  const showsWeek = lastWeek > 0 && search.get("view") !== "playoffs";
  return {
    preview: await (showsWeek ? getPreview(request, "week", { year, week }) : getPreview(request, "season", { year })),
    year,
    data: { season: season.data, games, lastWeek, defaultWeek },
  };
};

export const meta: MetaFunction<typeof loader> = (args) => {
  if (!args.data) return [{ title: "Games not found" }];
  const { year, data } = args.data;
  const search = new URLSearchParams(args.location.search);
  const week = data ? chosenWeek(search, data.lastWeek, data.defaultWeek) : null;
  const part = search.get("view") === "playoffs" ? "playoffs" : week ? `Week ${week}` : "games";
  return previewMeta(`${year} ${part}`)(args);
};

// Every week is already loaded.
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;

const gridClass = "grid gap-2 wide:grid-cols-2 wider:grid-cols-3";

function Section({ section, className }: { section: GameSection; className: string }) {
  return (
    <FantasySection title={section.title} aside={`Week ${section.week}`}>
      <div className={className}>
        {section.games.map((game) => (
          <GameCard key={game.home.managerId} game={game} />
        ))}
      </div>
    </FantasySection>
  );
}

function WeekGames({ games }: { games: Game[] }) {
  if (games.every((game) => game.stage === "regular")) {
    return (
      <div className={gridClass}>
        {games.map((game) => (
          <GameCard key={game.home.managerId} game={game} />
        ))}
      </div>
    );
  }
  return (["playoffs", "toilet-bowl", "consolation"] as const)
    .flatMap((part) => roundSections(games, part))
    .map((section) => <Section key={section.title} section={section} className={gridClass} />);
}

function Playoffs({ games }: { games: Game[] }) {
  const playoffs = roundSections(games, "playoffs");
  const toiletBowl = roundSections(games, "toilet-bowl");
  const consolation = roundSections(games.filter((game) => game.away), "consolation");
  // The Toilet Bowl started in 2019. Before that everyone else played consolation games.
  const second = toiletBowl.length ? toiletBowl : consolation;
  const columnClass = "flex min-w-0 flex-col gap-[30px] wide:gap-8";
  const columnGrid = "grid gap-2 wider:grid-cols-2";
  return (
    <>
      <div className="grid gap-[30px] wide:grid-cols-2 wide:gap-10">
        {[playoffs, second].map((sections, index) => (
          <div key={index} className={columnClass}>
            {sections.map((section) => (
              <Section key={section.week} section={section} className={columnGrid} />
            ))}
          </div>
        ))}
      </div>
      {toiletBowl.length
        ? consolation.map((section) => <Section key={section.week} section={section} className={gridClass} />)
        : null}
    </>
  );
}

type GamesData = NonNullable<ReturnType<typeof useLoaderData<typeof loader>>["data"]>;

function Games({ data: { season, games, lastWeek, defaultWeek } }: { data: GamesData }) {
  const [view, setView] = useUrlChoice("view", views);
  const weeks = Array.from({ length: lastWeek }, (_, index) => `${index + 1}`);
  const [weekText, setWeek] = useUrlChoice("week", [`${defaultWeek}`, ...weeks]);
  const week = Number(weekText);
  const hasPlayoffs = lastWeek > season.regular_season_weeks;

  if (!games.length) return <Note>No games have been played this season yet.</Note>;
  return (
    <>
      <TwoWaySwitch
        label="Show"
        options={[
          { value: "weekly", label: "Weekly" },
          { value: "playoffs", label: "Playoffs" },
        ]}
        value={view}
        onChange={setView}
      />
      {view === "weekly" ? (
        <>
          <StepControl unit="Week" value={week} max={lastWeek} onChange={(next) => setWeek(`${next}`)} />
          <WeekGames games={games.filter((game) => game.week === week)} />
        </>
      ) : hasPlayoffs ? (
        <Playoffs games={games} />
      ) : (
        <Note>
          <strong>The playoffs haven't started.</strong> {playoffsStart(season)}
        </Note>
      )}
    </>
  );
}

export default function GamesPage() {
  const { year, data } = useLoaderData<typeof loader>();
  const { hasError } = useFantasyLeague();
  return (
    <>
      <FantasyPageHeader
        section="seasons"
        title="Games"
        back={{ to: fantasyPaths.season(year), label: `${year} season` }}
      />
      <FantasyPageMain>
        {data && !hasError ? (
          <Games key={year} data={data} />
        ) : (
          <ErrorState message="These games could not be loaded." />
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
      <FantasyPageHeader section="seasons" title="Games" />
      <FantasyPageMain>
        <ErrorState
          title={isMissing ? "Season not found" : undefined}
          message={isMissing ? "The league has no season for that year." : "These games could not be loaded."}
        />
        {latestSeason ? (
          <TextLink to={fantasyPaths.games(latestSeason)}>Open the {latestSeason} games</TextLink>
        ) : null}
      </FantasyPageMain>
    </>
  );
}
