import supabase from "~/utils/supabase";
import { readDraft, sortPicks, type DraftRow } from "~/utils/fantasy/draft";
import { count } from "~/utils/fantasy/league-home";
import { getShortNameById, imageUrl, intParam } from "../data.server";
import { lastName } from "../fantasy-highlights";
import { color, fitSize } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Mono, PlayerPhoto, Row, Serif } from "../ui";

type Pick = { overall: number; player: string; manager: string; photo: string | null; isLogo: boolean };
type Data = { year: number; first: string | null; firstManager: string; teams: number; rounds: number; total: number; picks: Pick[] };

const GAP = 12;

/** /fantasy_football/season/:year/draft. Every first-round pick. Before a draft, the season card shows. */
export default defineCard<Data>({
  load: async (params) => {
    const year = intParam(params, "year");
    if (!year) return null;
    const [draft, shortName] = await Promise.all([supabase.rpc("season_draft", { season_year: year }), getShortNameById()]);
    if (draft.error) throw draft.error;
    const picks = sortPicks(readDraft((draft.data ?? []) as DraftRow[]), "pick");
    const firstRound = picks.filter((pick) => pick.round === 1);
    if (!firstRound.length) return null;
    return {
      year,
      first: firstRound[0].player?.name ?? null,
      firstManager: shortName(firstRound[0].managerId),
      teams: firstRound.length,
      rounds: Math.max(...picks.map((pick) => pick.round)),
      total: picks.length,
      picks: firstRound.map(({ overall, player, managerId }) => ({
        overall,
        player: player ? lastName(player.name, player.position) : "Unknown",
        manager: shortName(managerId),
        photo: imageUrl(player?.headshotPath),
        isLogo: player?.position === "DST",
      })),
    };
  },
  fallback: "season",
  fallbackParams: ["year"],
  text: ({ year, first, firstManager, teams, rounds, total }) => ({
    title: `${year} Draft · The League`,
    description: `${first ? `${firstManager} took ${first} first. ` : ""}${count(teams, "team")}, ${count(rounds, "round")}, ${count(total, "pick")}.`,
    alt: `Every first-round pick of the ${year} draft.`,
  }),
  render: async ({ year, picks }, { image }) => {
    const photos = await Promise.all(picks.map((pick) => image(pick.photo)));
    const perRow = Math.ceil(picks.length / 2);
    const width = Math.floor((1088 - GAP * (perRow - 1)) / perRow);
    return (
      <Canvas style={{ padding: "40px 56px", flexDirection: "column", justifyContent: "space-between" }}>
        <Row style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
          <Serif size={96} style={{ lineHeight: 0.85 }}>{`${year} Draft`}</Serif>
          <Label size={22} tint={color.accentDeep}>The League · Round 1</Label>
        </Row>
        <Row style={{ flexWrap: "wrap", gap: GAP }}>
          {picks.map((pick, index) => (
            <Col
              key={pick.overall}
              style={{ position: "relative", width, height: 206, alignItems: "center", border: `2px solid ${color.ink}`, borderRadius: 8, backgroundColor: color.paper, overflow: "hidden" }}
            >
              <Row style={{ width: "100%", height: 118, justifyContent: "center", alignItems: "flex-end", backgroundColor: color.sumFill, borderBottom: `2px solid ${color.ink}` }}>
                <PlayerPhoto src={photos[index]} isLogo={pick.isLogo} width={142} />
              </Row>
              <Mono size={20} tint={color.accentDeep} style={{ position: "absolute", left: 8, top: 8 }}>{String(pick.overall)}</Mono>
              <Serif size={fitSize(pick.player, [[10, 31], [13, 26]], 21)} style={{ height: 31, alignItems: "center", marginTop: 9, lineHeight: 1, whiteSpace: "nowrap" }}>{pick.player}</Serif>
              <div style={{ display: "flex", marginTop: 5, fontSize: 19, fontWeight: 600, lineHeight: 1.2, color: color.muted }}>{pick.manager}</div>
            </Col>
          ))}
        </Row>
      </Canvas>
    );
  },
});
