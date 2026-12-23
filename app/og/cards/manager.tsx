import supabase from "~/utils/supabase";
import { color, font } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Mono, Row, Serif } from "../ui";
import { getSeasons, getShortName, intParam } from "../data.server";
import { managerChart, type ManagerChart, type ManagerSeason } from "../manager-chart";

type Data = { name: string; seasons: ManagerSeason[]; chart: ManagerChart; wins: number; losses: number; playoffs: number; titles: number[] };

const shortYear = (year: number) => `’${String(year).slice(-2)}`;
const yearSpan = (from: number, to: number) => (from === to ? `${from}` : `${from}–${String(to).slice(-2)}`);
const earlierPlayoffs = ({ from, to, playoffs }: Extract<ManagerChart, { kind: "trimmed" }>["earlier"]) =>
  from === to ? (playoffs ? "Playoffs" : "No playoffs") : `${playoffs} playoff${playoffs === 1 ? "" : "s"}`;
const BAR_AREA = 240;

/**
 * /fantasy_football/manager/:id. The person, not the team: team names and
 * logos change every year, so the card shows only the first name and career.
 */
export default defineCard<Data>({
  load: async (params) => {
    const id = intParam(params, "id");
    if (!id) return null;
    const [{ data: manager }, { data: rows }, seasons, shortName] = await Promise.all([
      supabase.from("manager").select("name").eq("id", id).maybeSingle(),
      supabase.rpc("manager_seasons", { manager_id: id }),
      getSeasons(),
      getShortName(),
    ]);
    if (!manager || !rows?.length) return null;
    const seasonByYear = new Map(seasons.map((season) => [season.year, season]));
    const careers: ManagerSeason[] = rows
      .filter((row) => row.year !== null)
      .map((row) => {
        const season = seasonByYear.get(row.year!);
        const wins = row.total_wins ?? 0;
        return {
          year: row.year!,
          wins,
          losses: (row.total_games ?? 0) - wins,
          playoffs: row.playoff_seed !== null && row.playoff_seed <= (season?.playoff_team_count ?? 0),
          title: season?.champ === id,
        };
      });
    return {
      name: shortName(manager.name),
      seasons: careers,
      chart: managerChart(careers),
      wins: careers.reduce((sum, season) => sum + season.wins, 0),
      losses: careers.reduce((sum, season) => sum + season.losses, 0),
      playoffs: careers.filter((season) => season.playoffs).length,
      titles: careers.filter((season) => season.title).map((season) => season.year),
    };
  },
  fallback: "league",
  text: ({ name, seasons, wins, losses, playoffs, titles }) => ({
    title: `${name} · The League`,
    description: `${seasons.length} season${seasons.length === 1 ? "" : "s"}, ${wins}–${losses} all time, ${playoffs} playoff trip${
      playoffs === 1 ? "" : "s"
    }. ${titles.length ? `${titles.length}× champ (${titles.join(", ")}).` : "Still chasing a first title."}`,
    alt: `${name}'s wins per season in The League.`,
  }),
  render: ({ name, seasons, chart, wins, losses, titles }) => {
    const first = seasons.reduce((min, season) => Math.min(min, season.year), Infinity);
    const span =
      seasons.length === 1 ? `1 season · ${first}` : chart.kind === "tiles" ? `${seasons.length} seasons · ${first}–${String(first + seasons.length - 1).slice(-2)}` : `${seasons.length} seasons · since ${first}`;
    const status = titles.length ? `${titles.length}× champ` : "still chasing";
    return (
      <Canvas style={{ boxSizing: "border-box", padding: "50px 64px", flexDirection: "column", gap: 22 }}>
        <Row style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
          <Col>
            <Label size={22} tint={color.accentDeep}>The League · Manager</Label>
            <Serif size={120} style={{ marginTop: 8, lineHeight: 0.85 }}>{name}</Serif>
          </Col>
          <Col style={{ alignItems: "flex-end", paddingBottom: 6 }}>
            <Mono size={48}>{`${wins}–${losses}`}</Mono>
            <Label size={16} style={{ marginTop: 8 }}>{chart.kind === "tiles" ? span : `${span} · ${status}`}</Label>
          </Col>
        </Row>
        {chart.kind === "tiles" ? <Tiles seasons={chart.seasons} /> : <Bars chart={chart} />}
        {chart.kind === "tiles" ? null : (
          <Row style={{ alignItems: "center", gap: 10 }}>
            <Label size={16}>Wins per season</Label>
            <div style={{ width: 18, height: 18, backgroundColor: color.accent, borderRadius: 3, marginLeft: 16 }} />
            <Label size={16}>Made the playoffs</Label>
            {titles.length ? <div style={{ width: 18, height: 18, backgroundColor: color.ink, borderRadius: 3, marginLeft: 16 }} /> : null}
            {titles.length ? <Label size={16}>Won the title</Label> : null}
          </Row>
        )}
      </Canvas>
    );
  },
});

function Tiles({ seasons }: { seasons: ManagerSeason[] }) {
  return (
    <Row style={{ marginTop: "auto", gap: 20 }}>
      {seasons.map((season, index) => (
        <Col
          key={season.year}
          style={{
            boxSizing: "border-box",
            width: 330,
            border: `3px solid ${color.ink}`,
            borderRadius: 12,
            backgroundColor: color.paper,
            padding: "22px 26px",
            gap: 10,
            boxShadow: index === 0 ? `8px 10px 0 ${color.accent}` : "none",
          }}
        >
          <Serif size={84}>{String(season.year)}</Serif>
          <Mono size={40}>{`${season.wins}–${season.losses}`}</Mono>
          <Row>
            <Label
              size={15}
              tint={season.title ? color.paper : color.ink}
              style={{
                boxSizing: "border-box",
                backgroundColor: season.title ? color.ink : season.playoffs ? color.accent : color.rule,
                padding: "6px 12px",
                borderRadius: 999,
              }}
            >
              {season.title ? "Champion" : season.playoffs ? "Playoffs" : "Missed playoffs"}
            </Label>
          </Row>
        </Col>
      ))}
    </Row>
  );
}

function Bars({ chart }: { chart: Exclude<ManagerChart, { kind: "tiles" }> }) {
  const scale = Math.max(8, ...chart.seasons.map((season) => season.wins));
  const earlierWidth = 150;
  const offset = chart.kind === "trimmed" ? earlierWidth + 12 : 0;
  return (
    <Col>
      <Row style={{ alignItems: "flex-end", height: 250, gap: 12 }}>
        {chart.kind === "trimmed" ? (
          <Col
            style={{
              boxSizing: "border-box",
              width: earlierWidth,
              height: 250,
              flexShrink: 0,
              border: `2.5px solid ${color.ink}`,
              borderRadius: 10,
              backgroundColor: color.sumFill,
              justifyContent: "center",
              gap: 6,
              padding: 14,
            }}
          >
            <Label size={14}>{yearSpan(chart.earlier.from, chart.earlier.to)}</Label>
            <Mono size={30}>{`${chart.earlier.wins}–${chart.earlier.losses}`}</Mono>
            <Label size={14} tint={color.accentDeep}>{earlierPlayoffs(chart.earlier)}</Label>
          </Col>
        ) : null}
        <Row style={{ boxSizing: "border-box", flex: 1, height: 250, alignItems: "flex-end", gap: 8, borderBottom: `3px solid ${color.ink}` }}>
          {chart.seasons.map((season) => (
            <div
              key={season.year}
              style={{
                boxSizing: "border-box",
                display: "flex",
                justifyContent: "center",
                flex: 1,
                maxWidth: 64,
                height: Math.max(28, Math.round((season.wins / scale) * BAR_AREA)),
                paddingTop: 6,
                borderRadius: "4px 4px 0 0",
                backgroundColor: season.title ? color.ink : season.playoffs ? color.accent : color.bar,
                color: season.title ? color.paper : color.ink,
                fontFamily: font.mono,
                fontWeight: 600,
                fontSize: 15,
              }}
            >
              {String(season.wins)}
            </div>
          ))}
        </Row>
      </Row>
      <Row style={{ marginTop: 8, gap: 8, paddingLeft: offset }}>
        {chart.seasons.map((season) => (
          <div
            key={season.year}
            style={{ display: "flex", justifyContent: "center", flex: 1, maxWidth: 64, fontFamily: font.mono, fontWeight: 600, fontSize: 15, color: color.muted }}
          >
            {shortYear(season.year)}
          </div>
        ))}
      </Row>
    </Col>
  );
}
