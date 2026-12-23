import { json } from "@remix-run/node";
import { Outlet, useLoaderData, useLocation, useMatches, useOutletContext } from "@remix-run/react";
import type { ShouldRevalidateFunction } from "@remix-run/react";

import type { LoaderFunctionArgs } from "@remix-run/node";
import { getLeagueStats } from "~/utils/league-stats.server";
import { getFantasyMemberStatus } from "~/utils/fantasy-auth.server";
import {
    FantasyBackBar,
    FantasyHero,
    FantasyMenu,
    FantasyMenuBar,
} from "~/components/FantasyFootballUI";
import { PlayerPopUp, usePlayerPopUpLinks } from "~/components/FantasyParts";
import { TDS_SPORT_NAMES } from "~/utils/tour_de_sport/scoreboard";

/**
 * Route `handle` a child can export to opt out of the archive hero.
 * `ownHeader` keeps the black menu bar above the page. `pageHeader` renders
 * nothing: the page starts with <FantasyPageHeader>, which has the menu in it.
 */
export type FantasyShellHandle = { ownHeader?: boolean; pageHeader?: boolean };

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const [leagueStats, memberStatus] = await Promise.all([
        getLeagueStats(),
        getFantasyMemberStatus(request),
    ]);
    const imageBaseUrl = `${process.env.SUPABASE_URL}/storage/v1/object/public/fantasy-images/`;
    if (leagueStats.error) {
        return json({
            error: leagueStats.error,
            managers: [],
            years: [],
            latestChampionFirstName: null,
            isMember: memberStatus.isMember,
            imageBaseUrl,
        }, { headers: memberStatus.headers })
    }

    return json({
        error: null,
        managers: leagueStats.managers,
        years: leagueStats.years,
        latestChampionFirstName: leagueStats.latestChampionFirstName,
        isMember: memberStatus.isMember,
        imageBaseUrl,
    }, { headers: memberStatus.headers })
}

export const shouldRevalidate: ShouldRevalidateFunction = ({
    formAction,
    defaultShouldRevalidate,
}) => {
    if (formAction) {
        return defaultShouldRevalidate;
    }

    return false;
}
type ContextType = { years: number[], latestChampionFirstName: string | null }

function getFantasyHeroCopy(pathname: string, latestChampionFirstName: string | null) {
    if (pathname.includes("/tour_de_sport/admin")) {
        return {
            eyebrow: "Commissioner Console",
            title: "The Admin Desk",
            subtitle: "Sport status flips, manual score overrides, and emergency reassignments. Every change lands flagged on the public board.",
            showBack: true,
        };
    }

    if (pathname.includes("/tour_de_sport/draw")) {
        return {
            eyebrow: "Commissioner Console",
            title: "The Draw",
            subtitle: "Season Lock and the live sport-by-sport Draw. Commissioner only — everything run from here is final.",
            showBack: true,
        };
    }

    // Per-sport detail pages: the hero switch is pathname-only, so the sport
    // name comes from the frozen key → name map; unknown keys fall through to
    // the generic Tour de Sport hero (which the 404 boundary renders under).
    const tourDeSportSegment = pathname
        .split("/tour_de_sport/")[1]
        ?.split("/")[0];
    if (tourDeSportSegment && TDS_SPORT_NAMES[tourDeSportSegment]) {
        return {
            eyebrow: "Tour de Sport — Season 1",
            title: TDS_SPORT_NAMES[tourDeSportSegment],
            subtitle:
                "One Sport's full board — every Participant's Entity, its real-world standing, and the points it pays toward the season total.",
            showBack: true,
        };
    }

    if (pathname.includes("/tour_de_sport")) {
        return {
            eyebrow: "Season 1 — 2027",
            title: "Tour de Sport",
            subtitle: "Fourteen participants, twelve sports, one entity apiece. Real-world results decide the year.",
            showBack: true,
        };
    }

    if (pathname.includes("/town_hall")) {
        return {
            eyebrow: "League Governance",
            title: "Town Hall",
            subtitle: "The league's annual vote. Debate the ballot, cast your votes, change next season's rules.",
            showBack: true,
        };
    }

    if (pathname.includes("/rule_submission")) {
        return {
            eyebrow: "League Governance",
            title: "Rule Submission",
            subtitle: "Pitch a rule change any time of year. Every idea lands on the next Town Hall ballot.",
            showBack: true,
        };
    }

    if (pathname.includes("/constitution")) {
        return {
            eyebrow: "League Governance",
            title: "The Constitution",
            subtitle: "The league's living rulebook. Fees, rosters, scoring, and the rules of play, amended each spring at the Town Hall.",
            showBack: true,
        };
    }

    return {
        eyebrow: "Established 2011 — All-Time League",
        title: `${latestChampionFirstName ?? "Zak"}'s League to Lose`,
        subtitle: "Every season, every matchup, every grudge since 2011.",
        showBack: false,
    };
}

export default function Index() {
    const {
        years,
        latestChampionFirstName,
        isMember,
    } = useLoaderData<typeof loader>()
    const location = useLocation();
    const matches = useMatches();
    const openPlayerPopUp = usePlayerPopUpLinks();
    const hero = getFantasyHeroCopy(location.pathname, latestChampionFirstName);
    // The login page and child routes flagged `ownHeader` bring their own headers.
    const childHasOwnHeader = matches.some(
        (match) => (match.handle as FantasyShellHandle | undefined)?.ownHeader === true
    );
    const childHasPageHeader = matches.some(
        (match) => (match.handle as FantasyShellHandle | undefined)?.pageHeader === true
    );
    const shouldUseArchiveShell = !location.pathname.includes("/login") && !childHasOwnHeader;

    return (
        <div className="w-full">
            {childHasPageHeader ? null : shouldUseArchiveShell ? (
                <>
                    <FantasyHero
                        eyebrow={hero.eyebrow}
                        title={hero.title}
                        subtitle={hero.subtitle}
                        menu={<FantasyMenu isMember={isMember} />}
                    />
                    {hero.showBack ? (
                        <FantasyBackBar to="/fantasy_football">
                            League Home
                        </FantasyBackBar>
                    ) : null}
                </>
            ) : (
                <FantasyMenuBar>
                    <FantasyMenu isMember={isMember} />
                </FantasyMenuBar>
            )}
            {/* Season links to players open the pop-up from any page in here. */}
            <div onClickCapture={openPlayerPopUp}>
                <Outlet context={{
                    years,
                    latestChampionFirstName
                }} />
            </div>
            <PlayerPopUp />
        </div>

    );
}

export const useFootballContext = () => {
    return useOutletContext<ContextType>();
}
