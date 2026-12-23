import { readGames, type GameRow, type GameStage } from "./games";
import { formatPoints, formatTeamPoints } from "./labels";

type SeasonWeeks = { year: number; regular_season_weeks: number; total_weeks: number | null };

export type PairSide = "left" | "right";
export type PairGame = {
  year: number;
  week: number;
  /** Null for the regular season. */
  kind: "Playoffs" | "Consolation" | "Toilet Bowl" | null;
  left: number;
  right: number;
  /** Null for a tie. */
  winner: PairSide | null;
  /** ESPN settled a level game on bench points. */
  wonOnBench: boolean;
};

const kinds: Record<GameStage, PairGame["kind"]> = {
  regular: null,
  playoffs: "Playoffs",
  consolation: "Consolation",
  "third-place": "Consolation",
  "toilet-bowl": "Toilet Bowl",
};

/** Every game two managers have played, newest first. `rows` holds only their games. */
export function pairGames(rows: readonly GameRow[], seasons: readonly SeasonWeeks[], leftId: number): PairGame[] {
  return seasons
    .flatMap((season) =>
      readGames(
        rows.filter(({ year }) => year === season.year),
        { ...season, total_weeks: season.total_weeks ?? season.regular_season_weeks + 3 }
      )
    )
    .flatMap(({ year, week, stage, home, away, wonOnBench }): PairGame[] => {
      // A game still to come can be stored as 0-0.
      if (!away || home.score === null || away.score === null || (!home.score && !away.score)) return [];
      const [left, right] = home.managerId === leftId ? [home, away] : [away, home];
      return [
        {
          year,
          week,
          kind: kinds[stage],
          left: left.score ?? 0,
          right: right.score ?? 0,
          winner: left.isWinner ? "left" : right.isWinner ? "right" : null,
          wonOnBench,
        },
      ];
    })
    .sort((a, b) => b.year - a.year || b.week - a.week);
}

const wonBy = (games: readonly PairGame[], side: PairSide) => games.filter(({ winner }) => winner === side);
const margin = ({ left, right }: PairGame) => Math.abs(left - right);
const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);

export function pairRecord(games: readonly PairGame[]) {
  const left = wonBy(games, "left").length;
  const right = wonBy(games, "right").length;
  return { left, right, ties: games.length - left - right };
}

/** "Austin by 34.12" */
export function resultText(game: PairGame, leftName: string, rightName: string) {
  if (!game.winner) return "Tie";
  const name = game.winner === "left" ? leftName : rightName;
  return game.wonOnBench ? `${name} on bench points` : `${name} by ${formatTeamPoints(margin(game), game.year)}`;
}

/** What sits at the end of a game's bar, such as "+62.76". */
export const marginText = (game: PairGame) =>
  game.winner ? `+${formatTeamPoints(margin(game), game.year)}` : "Tie";

/** How long a game's bar is next to the longest one, from 0 to 1. */
export function barShare(game: PairGame, games: readonly PairGame[]) {
  const widest = Math.max(...games.map(margin));
  return widest ? margin(game) / widest : 0;
}

export type PairStat = { label: string; left: string; right: string; better: PairSide | null };

type Value = { amount: number; text: string } | null;

function stat(label: string, left: Value, right: Value): PairStat {
  const texts = { left: left?.text ?? "-", right: right?.text ?? "-" };
  const isLeftBetter = (left?.amount ?? -1) > (right?.amount ?? -1);
  return { label, ...texts, better: texts.left === texts.right ? null : isLeftBetter ? "left" : "right" };
}

/** The rows of "Stat comparison". Needs at least one game. */
export function comparePair(games: readonly PairGame[], [leftTitles, rightTitles]: readonly [number, number]): PairStat[] {
  const compare = (label: string, valueFor: (side: PairSide) => Value) =>
    stat(label, valueFor("left"), valueFor("right"));
  const whole = (amount: number): Value => ({ amount, text: `${amount}` });
  const points = (side: PairSide) => total(games.map((game) => game[side]));
  const winsOf = (kind: PairGame["kind"]) => (side: PairSide) =>
    whole(wonBy(games, side).filter((game) => game.kind === kind).length);
  // Games settled on bench points were level, so they have no margin.
  const pointsWins = (side: PairSide) => wonBy(games, side).filter(({ wonOnBench }) => !wonOnBench);
  const lastYear = Math.max(...games.map(({ year }) => year));

  return [
    compare("Regular season", winsOf(null)),
    compare("Playoff games", winsOf("Playoffs")),
    compare("Consolation games", winsOf("Consolation")),
    ...(games.some(({ kind }) => kind === "Toilet Bowl") ? [compare("Toilet Bowl games", winsOf("Toilet Bowl"))] : []),
    compare("Points", (side) => ({ amount: points(side), text: formatTeamPoints(points(side), lastYear) })),
    compare("Points a game", (side) => {
      const average = points(side) / games.length;
      return { amount: average, text: formatPoints(average) };
    }),
    compare("Biggest win by", (side) => {
      const [biggest] = pointsWins(side).sort((a, b) => margin(b) - margin(a));
      return biggest ? { amount: margin(biggest), text: formatTeamPoints(margin(biggest), biggest.year) } : null;
    }),
    compare("Average win by", (side) => {
      const wins = pointsWins(side);
      if (!wins.length) return null;
      const average = total(wins.map(margin)) / wins.length;
      return { amount: average, text: formatPoints(average) };
    }),
    compare("League titles", (side) => whole(side === "left" ? leftTitles : rightTitles)),
  ];
}
