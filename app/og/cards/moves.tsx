import supabase from "~/utils/supabase";
import { formatPoints } from "~/utils/fantasy/labels";
import { count } from "~/utils/fantasy/league-home";
import { readBids, readTrades, type BidRow, type TradeRow } from "~/utils/fantasy/moves";
import { getShortNameById, imageUrl, intParam } from "../data.server";
import { moveHighlights, type Highlight } from "../fantasy-highlights";
import { color, fitSize } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Mono, PlayerCircle, Row, Serif } from "../ui";

type Data = { year: number; trades: number; rows: Highlight[] };

const PHOTOS_SHOWN = 3;
const valueText = ({ value }: Highlight) => (value.kind === "bid" ? `$${value.amount}` : formatPoints(value.amount));

/** /fantasy_football/season/:year/moves. Trades and bids weren't saved before 2018, so those years show the season card. */
export default defineCard<Data>({
  load: async (params) => {
    const year = intParam(params, "year");
    if (!year) return null;
    const [season, tradeRows, bidRows, shortName] = await Promise.all([
      supabase.from("season").select("regular_season_weeks, total_weeks").eq("year", year).maybeSingle(),
      supabase.rpc("trade_history", { season_year: year }),
      supabase.rpc("season_waiver_bids", { season_year: year }),
      getShortNameById(),
    ]);
    const error = season.error ?? tradeRows.error ?? bidRows.error;
    if (error) throw error;
    if (!season.data) return null;
    const when = { year, totalWeeks: season.data.total_weeks ?? season.data.regular_season_weeks + 3 };
    const trades = readTrades((tradeRows.data ?? []) as TradeRow[], when, shortName);
    const rows = moveHighlights(trades, readBids((bidRows.data ?? []) as BidRow[], when), shortName);
    return rows.length ? { year, trades: trades.length, rows } : null;
  },
  fallback: "season",
  fallbackParams: ["year"],
  cacheSeconds: 3600,
  text: ({ year, trades, rows }) => ({
    title: `${year} Trades and waivers · The League`,
    description: [
      ...(trades ? [`${count(trades, "trade")}.`] : []),
      ...rows.map((row) => `${row.label}: ${row.title}, ${valueText(row)}${row.value.kind === "points" ? " points after" : ""}.`),
    ].join(" "),
    alt: `The biggest trade and waiver bids of ${year}.`,
  }),
  render: async ({ year, trades, rows }, { image }) => {
    const photos = await Promise.all(
      rows.map((row) => Promise.all(row.players.slice(0, PHOTOS_SHOWN).map((player) => image(imageUrl(player.headshotPath)))))
    );
    return (
      <Canvas style={{ padding: "42px 64px 26px", flexDirection: "column", justifyContent: "space-between" }}>
        <Row style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
          <Col>
            <Label size={22} tint={color.accentDeep}>{`The League · ${year}`}</Label>
            <Serif size={92} style={{ marginTop: 8 }}>Trades and waivers</Serif>
          </Col>
          <Mono size={32} style={{ paddingBottom: 10 }}>{count(trades, "trade")}</Mono>
        </Row>
        <Col>
          {rows.map((row, index) => (
            <Row
              key={row.label}
              style={{ height: 118, gap: 22, alignItems: "center", borderBottom: index === rows.length - 1 ? "none" : `2px dashed ${color.rule}` }}
            >
              <Row style={{ width: 250, flexShrink: 0 }}>
                {photos[index].map((photo, place) => (
                  <PlayerCircle key={place} src={photo} isLogo={row.players[place].position === "DST"} size={92} style={{ marginLeft: place ? -20 : 0 }} />
                ))}
              </Row>
              <Col style={{ flex: 1, minWidth: 0 }}>
                <Label size={16} tint={color.accentDeep}>{row.label}</Label>
                <Serif size={fitSize(row.title, [[30, 46], [40, 36]], 28)} style={{ lineHeight: 1.05, whiteSpace: "nowrap" }}>{row.title}</Serif>
                <div style={{ display: "flex", marginTop: 2, fontSize: row.detail.length > 52 ? 18 : 21, fontWeight: 600, lineHeight: 1.2, color: color.muted }}>{row.detail}</div>
              </Col>
              <Col style={{ alignItems: "flex-end", flexShrink: 0 }}>
                <Mono size={44}>{valueText(row)}</Mono>
                <div style={{ display: "flex", marginTop: 7, fontSize: 19, fontWeight: 600, lineHeight: 1.2, color: color.muted }}>
                  {row.value.kind === "bid" ? "waiver bid" : "points after"}
                </div>
              </Col>
            </Row>
          ))}
        </Col>
      </Canvas>
    );
  },
});
