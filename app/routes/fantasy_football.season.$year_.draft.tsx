import type { LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import type { ShouldRevalidateFunction } from "@remix-run/react";
import { Link, isRouteErrorResponse, useLoaderData, useRouteError } from "@remix-run/react";

import ErrorState from "~/components/ErrorState";
import {
  FantasyPageHeader,
  FantasyPageMain,
  FantasySection,
  FinishBadge,
  ManagerCircle,
  Note,
  PlayerName,
  PlayerPhoto,
  SortChips,
  StepControl,
  TextLink,
  TwoWaySwitch,
  cardClass,
  focusClass,
  useFantasyLeague,
  useScrollToChosen,
  useUrlChoice,
} from "~/components/FantasyParts";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import type { FantasyShellHandle } from "~/routes/fantasy_football";
import {
  draftTeams,
  pickPoints,
  pointsNote,
  readDraft,
  sortPicks,
  type DraftPick,
  type DraftRow,
} from "~/utils/fantasy/draft";
import { fantasyPaths } from "~/utils/fantasy/paths";
import supabase from "~/utils/supabase";

export const handle: FantasyShellHandle = { pageHeader: true };

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const yearText = params.year ?? "";
  if (!/^\d{4}$/.test(yearText)) throw new Response("No such season", { status: 404 });
  const year = Number(yearText);

  const [season, rows, preview] = await Promise.all([
    supabase
      .from("season")
      .select("status, regular_season_weeks, total_weeks, current_week")
      .eq("year", year)
      .maybeSingle(),
    supabase.rpc("season_draft", { season_year: year }),
    getPreview(request, "season", { year }),
  ]);
  if (!season.error && !season.data) throw new Response("No such season", { status: 404 });

  const error = season.error ?? rows.error;
  if (error) console.error(`The ${year} draft could not be loaded:`, error.message);
  if (error || !season.data) return { preview, year, data: null };

  const { status, regular_season_weeks, total_weeks, current_week } = season.data;
  const totalWeeks = total_weeks ?? regular_season_weeks + 3;
  return {
    preview,
    year,
    data: {
      status,
      lastWeek: status === "upcoming" ? 0 : Math.min(current_week ?? totalWeeks, totalWeeks),
      // The generated types miss that a pick can have no player.
      picks: readDraft((rows.data ?? []) as DraftRow[]),
    },
  };
};

export const meta: MetaFunction<typeof loader> = (args) =>
  args.data ? previewMeta(`${args.data.year} draft`)(args) : [{ title: "Draft not found" }];

// Every pick is already loaded.
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;

type DraftData = NonNullable<ReturnType<typeof useLoaderData<typeof loader>>["data"]>;

type PickCardProps = { pick: DraftPick; year: number; lastWeek: number; label: string; detail: string };

function PickCard({ pick, year, lastWeek, label, detail }: PickCardProps) {
  const { player } = pick;
  const points = pickPoints(pick, lastWeek);
  const className = `${cardClass} flex min-w-0 flex-col gap-[9px] p-3 wide:p-3.5`;
  const content = (
    <>
      <span className="flex min-h-[21px] items-center justify-between gap-2">
        <span className="font-mono text-[15px] font-semibold">{label}</span>
        {player ? <FinishBadge position={player.position} finish={pick.finish} /> : null}
      </span>
      <PlayerPhoto player={player ?? { position: "", headshotPath: null }} size="card" />
      <span className="flex min-w-0 flex-col text-[13px] leading-[1.4] text-ink-muted [overflow-wrap:anywhere]">
        <span className="text-[15px] font-semibold leading-[1.3] text-ink group-hover:text-accent-text">
          {player ? <PlayerName player={player} /> : "Unknown player"}
        </span>
        {points ? <span>{points}</span> : null}
        <span>{detail}</span>
      </span>
    </>
  );
  return player ? (
    <Link to={fantasyPaths.player(player.id, year)} className={`group ${className} ${focusClass}`}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

type Team = ReturnType<typeof draftTeams>[number];

function TeamPicker({ teams, value, onChange }: { teams: Team[]; value: string; onChange: (id: string) => void }) {
  const rowRef = useScrollToChosen(value);
  return (
    <div
      ref={rowRef}
      role="group"
      aria-label="Team"
      className="-mx-[18px] flex gap-2 overflow-x-auto px-[18px] py-1.5 [scrollbar-width:none] wide:mx-0 wide:flex-col wide:gap-1.5 wide:overflow-visible wide:p-0 [&::-webkit-scrollbar]:hidden"
    >
      {teams.map(({ managerId, name, logoPath }) => {
        const isChosen = `${managerId}` === value;
        return (
          <button
            key={managerId}
            type="button"
            aria-pressed={isChosen}
            onClick={() => onChange(`${managerId}`)}
            className={`flex min-h-[76px] w-[84px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-md border-[1.5px] border-line text-[13px] font-semibold wide:min-h-[50px] wide:w-full wide:flex-row wide:justify-start wide:px-3 wide:text-[15px] ${
              isChosen ? "bg-ink text-paper" : "bg-surface text-ink hover:text-accent-text"
            } ${focusClass}`}
          >
            <ManagerCircle manager={{ id: managerId, name, logoPath }} scope="season" />
            {name}
          </button>
        );
      })}
    </div>
  );
}

function Draft({ year, data: { status, lastWeek, picks } }: { year: number; data: DraftData }) {
  const { fullName, shortName } = useFantasyLeague();
  const rounds = Math.max(...picks.map((pick) => pick.round));
  const teams = draftTeams(picks, shortName);
  const [firstTeam, ...otherTeams] = teams.map((team) => `${team.managerId}`);

  const [view, setView] = useUrlChoice("view", ["round", "team"]);
  const [round, setRound] = useUrlChoice("round", ["1", ...Array.from({ length: rounds - 1 }, (_, i) => `${i + 2}`)]);
  const [manager, setManager] = useUrlChoice("manager", [firstTeam, ...otherTeams]);
  const [sort, setSort] = useUrlChoice("sort", ["pick", "points"]);

  const isByTeam = view === "team";
  const shown = sortPicks(
    picks.filter((pick) => (isByTeam ? `${pick.managerId}` === manager : `${pick.round}` === round)),
    sort
  );
  const cards = shown.map((pick) => (
    <PickCard
      key={pick.overall}
      pick={pick}
      year={year}
      lastWeek={lastWeek}
      label={isByTeam ? `Rd ${pick.round}` : `Pick ${pick.overall}`}
      detail={isByTeam ? `Pick ${pick.overall}` : shortName(pick.managerId)}
    />
  ));
  const gridClass = "grid grid-cols-2 gap-2 wide:gap-3";

  return (
    <div className="flex flex-col gap-[22px]">
      <div className="flex flex-col gap-3 wide:flex-row wide:flex-wrap wide:items-center wide:justify-between">
        <TwoWaySwitch
          label="View picks"
          options={[
            { value: "round", label: "By round" },
            { value: "team", label: "By team" },
          ]}
          value={view}
          onChange={setView}
        />
        {isByTeam ? null : (
          <StepControl unit="Round" value={Number(round)} max={rounds} showMax onChange={(next) => setRound(`${next}`)} />
        )}
        {lastWeek ? (
          <SortChips
            label="Sort picks by"
            options={[
              { value: "pick", label: "Pick order" },
              { value: "points", label: "Most points" },
            ]}
            value={sort}
            onChange={setSort}
          />
        ) : null}
      </div>
      {isByTeam ? (
        <div className="flex flex-col gap-5 wide:grid wide:grid-cols-[210px_minmax(0,1fr)] wide:items-start wide:gap-9">
          <TeamPicker teams={teams} value={manager} onChange={setManager} />
          <FantasySection title={fullName(Number(manager))}>
            <div className={`${gridClass} wide:grid-cols-4 wider:grid-cols-6`}>{cards}</div>
          </FantasySection>
        </div>
      ) : (
        <div className={`${gridClass} wide:grid-cols-5 wider:grid-cols-7`}>{cards}</div>
      )}
      <p className="text-[13px] leading-[1.4] text-ink-muted">{pointsNote(status, lastWeek)}</p>
    </div>
  );
}

export default function DraftPage() {
  const { year, data } = useLoaderData<typeof loader>();
  const { hasError } = useFantasyLeague();
  const picks = data?.picks ?? [];
  const rounds = new Set(picks.map((pick) => pick.round)).size;
  return (
    <>
      <FantasyPageHeader
        section="seasons"
        title="The draft"
        subtitle={picks.length ? `${picks.length} picks over ${rounds} rounds` : undefined}
        back={{ to: fantasyPaths.season(year), label: `${year} season` }}
      />
      <FantasyPageMain>
        {!data || hasError ? (
          <ErrorState message="This draft could not be loaded." />
        ) : picks.length ? (
          <Draft key={year} year={year} data={data} />
        ) : (
          <Note>No draft is saved for the {year} season.</Note>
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
      <FantasyPageHeader section="seasons" title="The draft" />
      <FantasyPageMain>
        <ErrorState
          title={isMissing ? "Season not found" : undefined}
          message={isMissing ? "The league has no season for that year." : "This draft could not be loaded."}
        />
        {latestSeason ? (
          <TextLink to={fantasyPaths.draft(latestSeason)}>Open the {latestSeason} draft</TextLink>
        ) : null}
      </FantasyPageMain>
    </>
  );
}
