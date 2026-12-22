import { color, fitSize } from "../theme";
import { defineCard } from "../types";
import { Badge, Canvas, Col, Label, Mono, Row, Serif } from "../ui";
import { formatScore, getManagers, getShortName, intParam } from "../data.server";
import { gameSlug } from "../names";
import { getWeek, isPlayed } from "../week.server";

type Side = { name: string; team: string; seed: number | null; score: number | null; logo: string | null };
type Data = { year: number; week: number; round: string; played: boolean; winner: Side; loser: Side };

/** One game: …/season/:year/games/:week/:manager. `game` is either manager's slug ("aaron-z"). */
export default defineCard<Data>({
  load: async (params) => {
    const year = intParam(params, "year");
    const week = intParam(params, "week");
    const slug = params.get("game");
    if (!year || !week || !slug) return null;
    const [result, shortName] = await Promise.all([getWeek(year, week), getShortName()]);
    const game = result?.games.find(
      (row) => !row.is_bye_week && (gameSlug(row.home_manager_name) === slug || gameSlug(row.away_manager_name) === slug)
    );
    if (!result || !game) return null;
    const home: Side = { name: shortName(game.home_manager_name), team: game.home_team ?? "", seed: game.home_seed, score: game.home_score, logo: game.home_logo };
    const away: Side = { name: shortName(game.away_manager_name), team: game.away_team ?? "", seed: game.away_seed, score: game.away_score, logo: game.away_logo };
    const played = isPlayed(game);
    // Level games were settled on bench points, so the scores can't say who won.
    const homeWon = game.winning_manager_id
      ? game.winning_manager_id === game.home_manager_id
      : (game.home_score ?? 0) >= (game.away_score ?? 0);
    const winner = played && !homeWon ? away : home;
    const loser = winner === home ? away : home;
    const managers = await getManagers();
    const champName = managers.find((manager) => manager.id === result.season.champ)?.name;
    const winnerFullName = winner === home ? game.home_manager_name : game.away_manager_name;
    const isFinal = result.isFinalWeek && game.is_playoffs && game.is_winners_bracket && played && winnerFullName === champName;
    const round = isFinal
      ? "Championship"
      : game.is_toilet_bowl && game.is_winners_bracket
        ? "Toilet Bowl"
        : game.is_playoffs && game.is_winners_bracket
          ? "Playoffs"
          : game.is_playoffs || game.is_toilet_bowl
            ? "Consolation"
            : `Week ${week}`;
    return { year, week, round, played, winner, loser };
  },
  fallback: "league",
  text: ({ year, week, round, played, winner, loser }) => ({
    title: `${round} · ${winner.name} ${formatScore(winner.score)}, ${loser.name} ${formatScore(loser.score)}`,
    description: played
      ? `${year} Week ${week} final. ${winner.seed ? `#${winner.seed} ` : ""}${winner.team} over ${loser.seed ? `#${loser.seed} ` : ""}${loser.team}.`
      : `${year} Week ${week}: ${winner.team} vs ${loser.team}.`,
    alt: `${winner.team} vs ${loser.team}, ${year} week ${week}.`,
  }),
  cacheSeconds: (data) => (data.played ? 7 * 24 * 3600 : 900),
  render: async ({ year, week, round, played, winner, loser }, { image }) => {
    const [winnerLogo, loserLogo] = await Promise.all([image(winner.logo), image(loser.logo)]);
    const row = (side: Side, logo: string | null, leading: boolean) => (
      <Row
        style={{
          boxSizing: "border-box",
          alignItems: "center",
          gap: 24,
          padding: "22px 34px",
          backgroundColor: color.nightRow,
          borderRadius: 14,
        }}
      >
        {side.seed ? <div
          style={{
            boxSizing: "border-box",
            width: 64,
            height: 64,
            flexShrink: 0,
            borderRadius: 32,
            border: "2px solid #6b6157",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "IBM Plex Mono",
            fontWeight: 600,
            fontSize: 26,
            color: color.nightMuted,
          }}
        >
          {String(side.seed)}
        </div> : null}
        <Badge src={logo} name={side.name} size={124} ring={leading ? color.accent : color.nightLine} dim={!leading && played} />
        <Col style={{ boxSizing: "border-box", flex: 1, minWidth: 0, gap: 8 }}>
          <Serif size={fitSize(side.team, [[18, 54], [26, 44]], 36)} tint={leading || !played ? color.nightText : color.nightMuted} style={{ lineHeight: 1 }}>
            {side.team}
          </Serif>
          <Label size={18} tint={leading || !played ? color.nightMuted : "#8f8476"}>{side.name}</Label>
        </Col>
        <Mono size={92} tint={played ? (leading ? color.accent : color.nightMuted) : color.nightMuted}>{formatScore(side.score)}</Mono>
      </Row>
    );
    const margin = Math.abs((winner.score ?? 0) - (loser.score ?? 0));
    return (
      <Canvas tone="night" style={{ boxSizing: "border-box", padding: "46px 56px", flexDirection: "column", gap: 18 }}>
        <Row style={{ justifyContent: "space-between", alignItems: "center" }}>
          <Label size={22} tint={color.nightAccent}>{`The League · ${year} · ${round}`}</Label>
          <Label
            size={20}
            tint={color.ink}
            style={{ boxSizing: "border-box", backgroundColor: played ? color.accent : color.nightMuted, padding: "8px 18px", borderRadius: 6 }}
          >
            {played ? "Final" : "Upcoming"}
          </Label>
        </Row>
        {row(winner, winnerLogo, true)}
        {row(loser, loserLogo, !played)}
        <Label size={18} tint={color.nightMuted}>{played ? `Week ${week} · ${margin ? `decided by ${formatScore(margin)}` : "settled on bench points"}` : `Week ${week}`}</Label>
      </Canvas>
    );
  },
});
