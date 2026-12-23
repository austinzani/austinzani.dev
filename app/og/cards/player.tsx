import supabase from "~/utils/supabase";
import { finishLabel, formatPoints, listText } from "~/utils/fantasy/labels";
import { count } from "~/utils/fantasy/league-home";
import { nflTeamToShow } from "~/utils/fantasy/nfl-teams";
import { careerSeasons, managerTotals, type CareerRow } from "~/utils/fantasy/player-page";
import { getShortNameById, imageUrl, intParam } from "../data.server";
import { managerLines, starterSeasons } from "../fantasy-highlights";
import { color, fitSize, font } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, PlayerPhoto, Row, Serif } from "../ui";

type Data = {
  name: string;
  position: string;
  nflTeam: string | null;
  photo: string | null;
  seasons: { year: number; points: number | null; managers: string[]; isTop: boolean }[];
  points: number;
  starts: number;
  managers: number;
  /** For a player nobody started. Before 2018 a start can be missing from the records. */
  noStarts: string;
};

const BAR_AREA = 218;

/** /fantasy_football/players/:id. Points as a starter each season, and who had them. */
export default defineCard<Data>({
  load: async (params) => {
    const id = intParam(params, "id");
    if (!id) return null;
    const [player, career, unfinished, shortName] = await Promise.all([
      supabase.from("player").select("name, position, headshot_path").eq("id", id).maybeSingle(),
      supabase.rpc("player_career", { player: id }),
      supabase.from("season").select("year").neq("status", "complete"),
      getShortNameById(),
    ]);
    const error = player.error ?? career.error ?? unfinished.error;
    if (error) throw error;
    if (!player.data) return null;
    const careerRows = careerSeasons((career.data ?? []) as CareerRow[]);
    const totals = managerTotals(careerRows);
    return {
      name: player.data.name,
      position: player.data.position,
      nflTeam: nflTeamToShow((career.data ?? []) as CareerRow[]),
      photo: imageUrl(player.data.headshot_path),
      seasons: starterSeasons(careerRows, (unfinished.data ?? []).map((season) => season.year)).map(
        ({ managerIds, ...season }) => ({ ...season, managers: managerLines(managerIds.map(shortName)) })
      ),
      points: totals.reduce((sum, total) => sum + total.points, 0),
      starts: totals.reduce((sum, total) => sum + total.starts, 0),
      managers: totals.length,
      noStarts: careerRows.length && careerRows.every((season) => season.rostersKnown) ? "Never started" : "No known starts",
    };
  },
  fallback: "league",
  text: ({ name, position, seasons, points, starts, managers, noStarts }) => {
    const topYears = seasons.filter((season) => season.isTop).map((season) => `${season.year}`);
    return {
      title: `${name} · The League`,
      description: starts
        ? `${formatPoints(points)} points in ${count(starts, "start")} for ${count(managers, "manager")}.${
            topYears.length ? ` The No. 1 ${finishLabel(position, null)} in ${listText(topYears)}.` : ""
          }`
        : `${noStarts} in the league.`,
      alt: `${name}'s points as a starter each season, and who had them.`,
    };
  },
  render: async ({ name, position, nflTeam, photo, seasons, noStarts }, { image }) => {
    const scale = Math.max(1, ...seasons.map((season) => season.points ?? 0));
    const isCrowded = seasons.length > 11;
    const column = { display: "flex", flex: 1, maxWidth: 160 } as const;
    const kicker = ["The League", finishLabel(position, null), position === "DST" ? null : nflTeam].filter(Boolean).join(" · ");
    return (
      <Canvas style={{ padding: "40px 64px 34px", flexDirection: "column", justifyContent: "space-between" }}>
        <Row style={{ alignItems: "flex-end", gap: 28 }}>
          <PlayerPhoto src={await image(photo)} isLogo={position === "DST"} width={210} style={{ borderBottom: `3px solid ${color.ink}` }} />
          <Col style={{ flex: 1, minWidth: 0 }}>
            <Label size={20} tint={color.accentDeep}>{kicker}</Label>
            <Serif size={fitSize(name, [[25, 84], [30, 70]], 56)} style={{ marginTop: 8, lineHeight: 0.95 }}>{name}</Serif>
          </Col>
        </Row>
        {seasons.length ? (
          <Col>
            <Row style={{ height: BAR_AREA, gap: isCrowded ? 6 : 10, alignItems: "flex-end", borderBottom: `3px solid ${color.ink}` }}>
              {seasons.map((season) => (
                <div
                  key={season.year}
                  style={{
                    ...column,
                    boxSizing: "border-box",
                    justifyContent: "center",
                    height: season.points === null ? 0 : Math.max(34, Math.round((season.points / scale) * (BAR_AREA - 3))),
                    paddingTop: season.points === null ? 0 : 8,
                    borderRadius: "4px 4px 0 0",
                    backgroundColor: season.isTop ? color.accent : color.bar,
                    fontFamily: font.mono,
                    fontWeight: 600,
                    fontSize: 20,
                    lineHeight: 1,
                  }}
                >
                  {season.points === null ? "" : formatPoints(season.points, 0)}
                </div>
              ))}
            </Row>
            <Row style={{ marginTop: 9, gap: isCrowded ? 6 : 10, height: 70 }}>
              {seasons.map((season) => (
                <Col key={season.year} style={{ ...column, flexDirection: "column", alignItems: "center" }}>
                  <div style={{ display: "flex", fontFamily: font.mono, fontWeight: 600, fontSize: 17, lineHeight: 1, color: color.muted, marginBottom: 7 }}>
                    {`’${String(season.year).slice(-2)}`}
                  </div>
                  {season.managers.map((manager) => (
                    <div key={manager} style={{ display: "flex", fontWeight: 600, fontSize: isCrowded ? 15 : 20, lineHeight: 1.1, whiteSpace: "nowrap" }}>{manager}</div>
                  ))}
                </Col>
              ))}
            </Row>
          </Col>
        ) : (
          <Serif size={96} tint={color.muted}>{noStarts}</Serif>
        )}
        {seasons.length ? (
          <Row style={{ alignItems: "center", gap: 10 }}>
            <Label size={16}>Points as a starter</Label>
            {seasons.some((season) => season.isTop) ? (
              <div style={{ width: 18, height: 18, backgroundColor: color.accent, borderRadius: 3, marginLeft: 16 }} />
            ) : null}
            {seasons.some((season) => season.isTop) ? <Label size={16}>{`Finished as the No. 1 ${finishLabel(position, null)}`}</Label> : null}
          </Row>
        ) : (
          <Label size={16}>Fantasy football since 2011</Label>
        )}
      </Canvas>
    );
  },
});
