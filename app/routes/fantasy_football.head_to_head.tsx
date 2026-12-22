import {Link, useLoaderData} from "@remix-run/react";
import supabase from "~/utils/supabase";

import {capitalizeFirstLetter} from "~/utils/helpers";
import type {LoaderFunctionArgs} from "@remix-run/node";
import {useFootballContext} from "~/routes/fantasy_football";
import {Database} from "../../db_types";
import {ScoreCardGroup} from "~/components/ScoreCard";
import {BreadcrumbItem, Breadcrumbs} from "~/components/Breadcrumb";
import {getPreview} from "~/og/index.server";
import {previewMeta} from "~/og/meta";
import ManagerAvatar from "~/components/ManagerAvatar";
import ErrorState from "~/components/ErrorState";
import {
    FantasyMain,
    FantasyPanel,
    FantasySectionHeading,
} from "~/components/FantasyFootballUI";

interface loaderData {
    error: string | null,
    headToHead: null | Database['public']['Functions']['head_to_head']['Returns'][number][],
    matchups: null | Database['public']['Views']['game_detail']['Row'][],
    team_one_id: number,
    team_two_id: number
}

export const loader = async (args: LoaderFunctionArgs) => {
    const search = new URL(args.request.url).searchParams;
    const [data, preview] = await Promise.all([
        loadHeadToHead(args),
        getPreview(args.request, "head-to-head", {
            team_one: search.get("team_one"),
            team_two: search.get("team_two"),
        }),
    ]);
    return {...data, preview};
};

export const meta = previewMeta();

const loadHeadToHead = async ({request}: LoaderFunctionArgs): Promise<loaderData> => {
    const url = new URL(request.url);
    const team_one = url.searchParams.get("team_one");
    const team_two = url.searchParams.get("team_two");
    if (team_one && team_two) {
        const team_one_int = parseInt(team_one);
        const team_two_int = parseInt(team_two);
        if (!team_one_int || !team_two_int) {
            // TODO: Route them back to the all time page
        }
        const [headToHead, matchups] = await Promise.all([
            supabase.rpc('head_to_head', {team_one: team_one_int, team_two: team_two_int}),
            supabase.rpc('head_to_head_matchups', {team_one: team_one_int, team_two: team_two_int})])
        const {data: headToHeadResponse, error: headToHeadError} = headToHead
        const {data: matchupsResponse, error: matchupsError} = matchups
        if (headToHeadError || matchupsError) {
            // Todo: Route them back to the all time page
        }
        // Sort the matchups by year then week
        const sortedMatchups = matchupsResponse?.sort((a, b) => {
            if (a.year === b.year) {
                return b.week - a.week;
            }
            return b.year - a.year;
        }) ?? null
        return {
            error: null,
            headToHead: headToHeadResponse,
            matchups: sortedMatchups,
            team_one_id: team_one_int,
            team_two_id: team_two_int
        }
    }
    return {
        error: "Invalid manager id",
        headToHead: null,
        matchups: null,
        team_one_id: 0,
        team_two_id: 0
    }
}

type HeadToHeadAlt = Database['public']['Functions']['head_to_head']['Returns'][number] & {
    record: string,
    playoff_record: string
}

type StatRowProps = {
    leftValue: string | number;
    rightValue: string | number;
    label: string;
    isHigherBetter?: boolean;
}

const StatRow = ({ leftValue, rightValue, label, isHigherBetter = true }: StatRowProps) => {
    const leftNum = typeof leftValue === 'string' ? parseFloat(leftValue) : leftValue;
    const rightNum = typeof rightValue === 'string' ? parseFloat(rightValue) : rightValue;
    const leftWins = !isNaN(leftNum) && !isNaN(rightNum) && 
        ((isHigherBetter && leftNum > rightNum) || (!isHigherBetter && leftNum < rightNum));
    const rightWins = !isNaN(leftNum) && !isNaN(rightNum) && 
        ((isHigherBetter && rightNum > leftNum) || (!isHigherBetter && rightNum < leftNum));

    return (
        <div className="flex items-center py-2">
            <div className={`flex-1 text-right ${leftWins ? 'font-semibold text-accent' : 'text-ink-muted'}`}>
                {leftValue}
            </div>
            <div className="w-32 px-2 text-center font-mono text-xs uppercase tracking-wide text-ink-muted">
                {label}
            </div>
            <div className={`flex-1 text-left ${rightWins ? 'font-semibold text-accent' : 'text-ink-muted'}`}>
                {rightValue}
            </div>
        </div>
    );
};

const HeadToHeadStats = ({ head_to_head }: {
    head_to_head: Database['public']['Functions']['head_to_head']['Returns'][number][]
}) => {
    if (head_to_head.length < 2) {
        return <ErrorState message="No head-to-head record is available for this manager pair." />;
    }

    const team_one_manager = capitalizeFirstLetter(head_to_head[0].name);
    const team_two_manager = capitalizeFirstLetter(head_to_head[1].name);
    const { managers } = useFootballContext();
    
    const team_one_id = managers.find((manager) => manager.name.toLowerCase() === team_one_manager.toLowerCase())?.id ?? 0;
    const team_two_id = managers.find((manager) => manager.name.toLowerCase() === team_two_manager.toLowerCase())?.id ?? 0;
    
    const head_to_head_alt: HeadToHeadAlt[] = head_to_head.map((manager) => ({
        ...manager,
        record: `${manager.total_wins}-${manager.total_games - manager.total_wins}`,
        playoff_record: `${manager.playoff_wins}-${manager.playoff_games - manager.playoff_wins}`
    }));

    const [team1, team2] = head_to_head_alt;
    const calculateWinRate = (wins: number, games: number) => 
        games > 0 ? ((wins / games) * 100).toFixed(1) + '%' : '0%';

    return (
        <FantasyPanel className="mb-8 rounded-[10px] border-line p-6">
            <div className="mb-5 flex items-center">
                <Link 
                    to={`/fantasy_football/manager/${team_one_id}`}
                    className="flex flex-1 items-center justify-end gap-3 pr-4 text-right font-display text-[26px] leading-none text-ink no-underline transition-colors hover:text-accent dark:text-zinc-50"
                    prefetch="intent"
                >
                    <span>{team_one_manager}</span>
                    <ManagerAvatar id={team_one_id} name={team_one_manager} className="h-11 w-11 text-sm" />
                </Link>
                <div className="w-11 text-center text-[15px] text-zinc-500">
                    vs
                </div>
                <Link 
                    to={`/fantasy_football/manager/${team_two_id}`}
                    className="flex flex-1 items-center gap-3 pl-4 text-left font-display text-[26px] leading-none text-ink no-underline transition-colors hover:text-accent dark:text-zinc-50"
                    prefetch="intent"
                >
                    <ManagerAvatar id={team_two_id} name={team_two_manager} className="h-11 w-11 text-sm" />
                    {team_two_manager}
                </Link>
            </div>

            {/* Records Section */}
            <div className="space-y-1 mb-6">
                <StatRow
                    leftValue={team1.record}
                    rightValue={team2.record}
                    label="Record"
                />
                <div className="flex items-center text-sm text-ink-muted">
                    <div className="flex-1 text-right">
                        {calculateWinRate(team1.total_wins, team1.total_games)} win rate
                    </div>
                    <div className="w-32" />
                    <div className="flex-1 text-left">
                        {calculateWinRate(team2.total_wins, team2.total_games)} win rate
                    </div>
                </div>
            </div>

            {/* Points Section */}
            <div className="space-y-1 mb-6">
                <StatRow
                    leftValue={team1.total_points_for.toFixed(2)}
                    rightValue={team2.total_points_for.toFixed(2)}
                    label="Points Scored"
                />
                <StatRow
                    leftValue={team1.high_point_weeks}
                    rightValue={team2.high_point_weeks}
                    label="High Points"
                />
                <StatRow
                    leftValue={team1.low_point_weeks}
                    rightValue={team2.low_point_weeks}
                    label="Low Points"
                    isHigherBetter={false}
                />
                <StatRow
                    leftValue={team1.playoff_record}
                    rightValue={team2.playoff_record}
                    label="Playoffs"
                />
                <StatRow
                    leftValue={team1.playoff_births}
                    rightValue={team2.playoff_births}
                    label="Berths"
                />
                <StatRow
                    leftValue={team1.championships}
                    rightValue={team2.championships}
                    label="Titles"
                />
                <StatRow
                    leftValue={team1.total_seasons}
                    rightValue={team2.total_seasons}
                    label="Seasons"
                />
            </div>
        </FantasyPanel>
    );
};

export default function Manager() {
    const {error, matchups, headToHead, team_one_id, team_two_id} = useLoaderData<loaderData>()
    const {managers} = useFootballContext();
    const team_one_manager = managers.find((manager) => manager.id === team_one_id)?.name ?? "";
    const team_two_manager = managers.find((manager) => manager.id === team_two_id)?.name ?? "";
    return (
        <div className="w-full">
            <FantasyMain>
                <Breadcrumbs className="mb-3">
                    <BreadcrumbItem href={`/fantasy_football`}>League History</BreadcrumbItem>
                    <BreadcrumbItem href={`/fantasy_football/manager/${team_one_id}`}>{capitalizeFirstLetter(team_one_manager)}</BreadcrumbItem>
                    <BreadcrumbItem>{`vs. ${capitalizeFirstLetter(team_two_manager)}`}</BreadcrumbItem>
                </Breadcrumbs>
                {headToHead?.length ? (
                    <HeadToHeadStats head_to_head={headToHead}/>
                ) : (
                    <ErrorState message={error ?? "No head-to-head record is available for this manager pair."} />
                )}
                <FantasySectionHeading>Matchup History</FantasySectionHeading>
                {matchups && <ScoreCardGroup matchups={matchups} showDate={true}/>}
            </FantasyMain>
        </div>
    );
}
