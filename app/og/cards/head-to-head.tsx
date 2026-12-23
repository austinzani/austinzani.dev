import supabase from "~/utils/supabase";
import { color } from "../theme";
import { defineCard } from "../types";
import { Badge, Canvas, Col, Label, Row, Serif } from "../ui";
import { formatScore, getManagers, getSeasons, getShortName, intParam } from "../data.server";
import { pairGames, pairRecord, type PairSide } from "~/utils/fantasy/head-to-head";

type Side = { name: string; wins: number; playoffWins: number; points: number };
type Data = { left: Side; right: Side; meetings: number; playoffGames: number; lastYear: number };

/**
 * /fantasy_football/head_to_head?team_one=&team_two=. Record leader on the
 * left, counting every game like the page does. Initials instead of logos,
 * since team logos change every year.
 */
export default defineCard<Data>({
  load: async (params) => {
    const one = intParam(params, "team_one");
    const two = intParam(params, "team_two");
    if (!one || !two || one === two) return null;
    const [{ data: rows }, seasons, managers, shortName] = await Promise.all([
      supabase.rpc("head_to_head_matchups", { team_one: one, team_two: two }),
      getSeasons(),
      getManagers(),
      getShortName(),
    ]);
    if (!rows) return null;
    const games = pairGames(rows, seasons, one);
    const playoffGames = games.filter((game) => game.kind === "Playoffs");
    const record = pairRecord(games);
    const playoffRecord = pairRecord(playoffGames);
    const sideFor = (id: number, side: PairSide): Side | null => {
      const fullName = managers.find((manager) => manager.id === id)?.name;
      if (!fullName) return null;
      const points = games.reduce((sum, game) => sum + game[side], 0);
      return { name: shortName(fullName), wins: record[side], playoffWins: playoffRecord[side], points };
    };
    const a = sideFor(one, "left");
    const b = sideFor(two, "right");
    if (!a || !b) return null;
    const [left, right] = b.wins > a.wins ? [b, a] : [a, b];
    return { left, right, meetings: games.length, playoffGames: playoffGames.length, lastYear: Math.max(...games.map(({ year }) => year)) };
  },
  fallback: "league",
  text: ({ left, right, meetings, playoffGames, lastYear }) => ({
    title: `${left.name} vs ${right.name} · ${meetings ? `${left.wins}–${right.wins} all time` : "never met"}`,
    description: meetings
      ? `${meetings} meeting${meetings === 1 ? "" : "s"}${playoffGames ? `, ${left.playoffWins}–${right.playoffWins} in the playoffs` : ""}. Points: ${formatScore(left.points, lastYear)} to ${formatScore(right.points, lastYear)}.`
      : `${left.name} and ${right.name} haven't played each other yet.`,
    alt: `${left.name} vs ${right.name} head-to-head record.`,
  }),
  render: ({ left, right, meetings, playoffGames, lastYear }) => {
    const tied = left.wins === right.wins;
    const person = (side: Side, leading: boolean) => (
      <Col style={{ width: 260, alignItems: "center", gap: 16, flexShrink: 0 }}>
        <Badge name={side.name} size={220} ring={leading ? color.accent : color.nightLine} ringWidth={5} letterTint={leading ? color.accent : color.nightMuted} />
        <Serif size={60} tint={leading ? color.nightText : color.nightMuted} style={{ lineHeight: 1 }}>{side.name}</Serif>
      </Col>
    );
    return (
      <Canvas tone="night" style={{ boxSizing: "border-box", padding: "50px 60px", flexDirection: "column", justifyContent: "space-between", alignItems: "center" }}>
        <Label size={22} tint={color.nightAccent}>{`The League · Head to head · ${meetings} meeting${meetings === 1 ? "" : "s"}`}</Label>
        <Row style={{ width: 1080, alignItems: "center", justifyContent: "space-between" }}>
          {person(left, !tied)}
          <Row style={{ fontFamily: "IBM Plex Mono", fontWeight: 600, fontSize: 200, lineHeight: 1, letterSpacing: -8 }}>
            <span style={{ color: tied ? color.nightText : color.accent }}>{String(left.wins)}</span>
            <span>–</span>
            <span>{String(right.wins)}</span>
          </Row>
          {person(right, false)}
        </Row>
        <Label size={19} tint={color.nightMuted}>
          {[playoffGames ? `Playoffs ${left.playoffWins}–${right.playoffWins}` : null, `Points ${formatScore(left.points, lastYear)} to ${formatScore(right.points, lastYear)}`]
            .filter(Boolean)
            .join(" · ")}
        </Label>
      </Canvas>
    );
  },
});
