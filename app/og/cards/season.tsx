import supabase from "~/utils/supabase";
import { color, fitSize } from "../theme";
import { defineCard } from "../types";
import { Badge, Banner, Canvas, Col, Label, Mono, Row, Serif } from "../ui";
import { formatScore, getShortName, getTeamImages, intParam } from "../data.server";

type Champion = {
  kind: "final";
  year: number;
  name: string;
  logo: string | null;
  week: number;
  winnerTeam: string;
  loserTeam: string;
  winnerScore: number;
  loserScore: number;
  record: string;
  seed: number | null;
};
type InProgress = { kind: "standings"; year: number; leaders: Array<{ name: string; record: string }> };
type Data = Champion | InProgress;

/** /fantasy_football/season/:year. Winner + final; an unfinished season shows the top of the standings. */
export default defineCard<Data>({
  load: async (params) => {
    const year = intParam(params, "year");
    if (!year) return null;
    const [{ data: season }, { data: standings }, shortName] = await Promise.all([
      supabase.from("season").select("*").eq("year", year).maybeSingle(),
      supabase.rpc("season_details", { season_year: year }),
      getShortName(),
    ]);
    if (!season || !standings?.length) return null;
    const recordOf = (row: (typeof standings)[number]) => `${row.total_wins ?? 0}–${(row.total_games ?? 0) - (row.total_wins ?? 0)}`;

    if (season.champ) {
      const [{ data: champ }, { data: finalWeek }] = await Promise.all([
        supabase.from("manager").select("name").eq("id", season.champ).maybeSingle(),
        supabase.rpc("week_matchups", { season_year: year, selected_week: season.total_weeks ?? season.regular_season_weeks + 3 }),
      ]);
      const game = finalWeek?.find(
        (row) => row.is_winners_bracket && row.is_playoffs && !row.is_bye_week && [row.home_manager_name, row.away_manager_name].includes(champ?.name ?? "")
      );
      const standing = standings.find((row) => row.manager_name === champ?.name);
      if (champ && game) {
        const champIsHome = game.home_manager_name === champ.name;
        return {
          kind: "final",
          year,
          name: shortName(champ.name),
          logo: (await getTeamImages(year, [season.champ]))(season.champ),
          week: game.week ?? 0,
          winnerTeam: (champIsHome ? game.home_team : game.away_team) ?? "",
          loserTeam: (champIsHome ? game.away_team : game.home_team) ?? "",
          winnerScore: (champIsHome ? game.home_score : game.away_score) ?? 0,
          loserScore: (champIsHome ? game.away_score : game.home_score) ?? 0,
          record: standing ? recordOf(standing) : "",
          seed: (champIsHome ? game.home_seed : game.away_seed) ?? null,
        };
      }
    }

    const sorted = [...standings].sort(
      (a, b) => (b.total_wins ?? 0) - (a.total_wins ?? 0) || (b.total_points_for ?? 0) - (a.total_points_for ?? 0)
    );
    return { kind: "standings", year, leaders: sorted.slice(0, 3).map((row) => ({ name: shortName(row.manager_name), record: recordOf(row) })) };
  },
  fallback: "league",
  text: (data) =>
    data.kind === "final"
      ? {
          title: `${data.year} Season · ${data.name} wins it all`,
          description: `${data.winnerTeam} beat ${data.loserTeam} ${formatScore(data.winnerScore, data.year)}–${formatScore(data.loserScore, data.year)} in the final.${
            data.record ? ` ${data.record} in the regular season.` : ""
          }`,
          alt: `${data.year} champion ${data.name}.`,
        }
      : {
          title: `${data.year} Season · The League`,
          description: `${data.leaders[0]?.name} leads at ${data.leaders[0]?.record}.${data.leaders
            .slice(1)
            .map((leader) => ` ${leader.name} ${leader.record}.`)
            .join("")}`,
          alt: `${data.year} standings.`,
        },
  cacheSeconds: (data) => (data.kind === "final" ? 7 * 24 * 3600 : 3600),
  render: async (data, { image }) => {
    if (data.kind === "standings") {
      return (
        <Canvas tone="night" style={{ boxSizing: "border-box", padding: "0 70px 0 80px", gap: 56, alignItems: "flex-start" }}>
          <Banner width={440} height={600}>
            <Label size={20} tint={color.nightAccent}>Season leader</Label>
            <Serif size={120} style={{ marginTop: 18, lineHeight: 0.85 }}>{String(data.year)}</Serif>
            <Serif size={72} style={{ marginTop: 40, lineHeight: 1 }}>{data.leaders[0]?.name ?? ""}</Serif>
            <Mono size={44} tint={color.accent} style={{ marginTop: 18 }}>{data.leaders[0]?.record ?? ""}</Mono>
          </Banner>
          <Col style={{ boxSizing: "border-box", flex: 1, height: 630, justifyContent: "center", gap: 22 }}>
            <Label size={22} tint={color.nightAccent}>Standings</Label>
            {data.leaders.map((leader, index) => (
              <Row key={leader.name} style={{ boxSizing: "border-box", alignItems: "baseline", justifyContent: "space-between", paddingBottom: 14, borderBottom: `2px dashed ${color.nightLine}` }}>
                <Serif size={58}>{`${index + 1}. ${leader.name}`}</Serif>
                <Mono size={48} tint={index === 0 ? color.accent : color.nightMuted}>{leader.record}</Mono>
              </Row>
            ))}
          </Col>
        </Canvas>
      );
    }
    const logo = await image(data.logo);
    return (
      <Canvas tone="night" style={{ boxSizing: "border-box", padding: "0 70px 0 80px", gap: 56, alignItems: "flex-start" }}>
        <Banner width={440} height={600}>
          <Label size={20} tint={color.nightAccent}>League champion</Label>
          <Serif size={120} style={{ marginTop: 18, lineHeight: 0.85 }}>{String(data.year)}</Serif>
          <div style={{ display: "flex", marginTop: 18 }}>
            <Badge src={logo} name={data.name} size={170} ring={color.accent} ringWidth={4} />
          </div>
          <Serif size={64} style={{ marginTop: 18, lineHeight: 1 }}>{data.name}</Serif>
        </Banner>
        <Col style={{ boxSizing: "border-box", flex: 1, minWidth: 0, height: 630, justifyContent: "center", gap: 24 }}>
          <Label size={22} tint={color.nightAccent}>{`Final · Week ${data.week}`}</Label>
          <Col style={{ gap: 4 }}>
            <Mono size={84}>{formatScore(data.winnerScore, data.year)}</Mono>
            <Mono size={84} tint={color.nightMuted}>{formatScore(data.loserScore, data.year)}</Mono>
          </Col>
          <div style={{ display: "flex", flexWrap: "wrap", fontFamily: "Instrument Serif", fontSize: fitSize(data.winnerTeam + data.loserTeam, [[36, 40], [50, 34]], 30), lineHeight: 1.2 }}>
            <span style={{ fontStyle: "italic" }}>{data.winnerTeam}</span>
            <span>&nbsp;over {data.loserTeam}</span>
          </div>
          <Label size={18} tint={color.nightMuted}>
            {[data.record && `${data.record} regular season`, data.seed && `#${data.seed} seed`].filter(Boolean).join(" · ")}
          </Label>
        </Col>
      </Canvas>
    );
  },
});
