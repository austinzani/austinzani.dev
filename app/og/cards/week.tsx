import { color, fitSize } from "../theme";
import { defineCard } from "../types";
import { Badge, Canvas, Col, Label, Mono, Row, Serif } from "../ui";
import { formatScore, getShortName, getTeamImages, intParam } from "../data.server";
import { getWeek, isHomeWin, isPlayed } from "../week.server";

type Data = {
  year: number;
  week: number;
  round: string | null;
  high: { name: string; score: number; logo: string | null };
  low: { name: string; score: number };
  closest: { winnerTeam: string; loserTeam: string; margin: number };
};

/** /fantasy_football/season/:year/games?week=N — high, low and closest game. */
export default defineCard<Data>({
  load: async (params) => {
    const year = intParam(params, "year");
    const week = intParam(params, "week");
    if (!year || !week) return null;
    const [result, shortName] = await Promise.all([getWeek(year, week), getShortName()]);
    const games = result?.games.filter(isPlayed) ?? [];
    if (!result || !games.length) return null;
    const scores = games.flatMap((game) => [
      { name: game.home_manager_name, score: game.home_score ?? 0, managerId: game.home_manager_id },
      { name: game.away_manager_name, score: game.away_score ?? 0, managerId: game.away_manager_id },
    ]);
    const high = scores.reduce((best, entry) => (entry.score > best.score ? entry : best));
    const low = scores.reduce((worst, entry) => (entry.score < worst.score ? entry : worst));
    const closestGame = games.reduce((best, game) =>
      Math.abs((game.home_score ?? 0) - (game.away_score ?? 0)) < Math.abs((best.home_score ?? 0) - (best.away_score ?? 0)) ? game : best
    );
    const homeWon = isHomeWin(closestGame);
    const teamImage = await getTeamImages(year, [high.managerId]);
    return {
      year,
      week,
      round: result.isFinalWeek ? "Championship week" : result.isPlayoffs ? "Playoffs" : null,
      high: { name: shortName(high.name), score: high.score, logo: teamImage(high.managerId) },
      low: { name: shortName(low.name), score: low.score },
      closest: {
        winnerTeam: (homeWon ? closestGame.home_team : closestGame.away_team) ?? "",
        loserTeam: (homeWon ? closestGame.away_team : closestGame.home_team) ?? "",
        margin: Math.abs((closestGame.home_score ?? 0) - (closestGame.away_score ?? 0)),
      },
    };
  },
  fallback: "league",
  text: ({ year, week, round, high, low, closest }) => ({
    title: `${year} · Week ${week}${round ? ` · ${round}` : ""}`,
    description: `High: ${high.name} ${formatScore(high.score, year)}. Low: ${low.name} ${formatScore(low.score, year)}. Closest: ${closest.winnerTeam} over ${closest.loserTeam} ${closest.margin ? `by ${formatScore(closest.margin, year)}` : "on bench points"}.`,
    alt: `Week ${week} of ${year}: high score, low score and closest game.`,
  }),
  render: async ({ year, week, round, high, low, closest }, { image }) => {
    const logo = await image(high.logo);
    const statRow = (label: string, labelTint: string, body: JSX.Element, value: string, last = false) => (
      <Row
        style={{
          boxSizing: "border-box",
          alignItems: "center",
          gap: 18,
          padding: "18px 0",
          borderBottom: last ? "none" : `2px dashed ${color.rule}`,
        }}
      >
        <Label size={18} tint={labelTint} style={{ width: 130, flexShrink: 0 }}>{label}</Label>
        <div style={{ display: "flex", flex: 1, minWidth: 0 }}>{body}</div>
        <Mono size={38}>{value}</Mono>
      </Row>
    );
    const closestSize = fitSize(closest.winnerTeam + closest.loserTeam, [[34, 40], [46, 34]], 28);
    return (
      <Canvas style={{ boxSizing: "border-box", padding: "56px 70px", alignItems: "center", gap: 50 }}>
        <Col style={{ boxSizing: "border-box", width: 380, flexShrink: 0, gap: 14 }}>
          <Label size={22} tint={color.accentDeep}>{`The League · ${year}`}</Label>
          <Serif size={170} style={{ lineHeight: 0.8 }}>Week</Serif>
          <Serif size={170} style={{ lineHeight: 0.8 }}>{String(week)}</Serif>
          {round ? <Label size={18} tint={color.accentDeep} style={{ marginTop: 10 }}>{round}</Label> : null}
        </Col>
        <Col style={{ boxSizing: "border-box", flex: 1, minWidth: 0 }}>
          {statRow(
            "High",
            color.accentDeep,
            <Row style={{ alignItems: "center", gap: 14 }}>
              <Badge src={logo} name={high.name} size={62} ringWidth={2} fill={color.ink} />
              <Serif size={52} style={{ lineHeight: 1 }}>{high.name}</Serif>
            </Row>,
            formatScore(high.score, year)
          )}
          {statRow("Low", color.muted, <Serif size={52} style={{ lineHeight: 1 }}>{low.name}</Serif>, formatScore(low.score, year))}
          {statRow(
            "Closest",
            color.muted,
            <Col>
              <Serif size={closestSize} style={{ lineHeight: 1.05 }}>{closest.winnerTeam}</Serif>
              <Serif size={closestSize} italic tint={color.muted} style={{ lineHeight: 1.05 }}>{`over ${closest.loserTeam}`}</Serif>
            </Col>,
            closest.margin ? `+${formatScore(closest.margin, year)}` : "Bench",
            true
          )}
        </Col>
      </Canvas>
    );
  },
});
