import { createSupabaseServerClient } from "~/utils/supabase.server";
import { color } from "../theme";
import { defineCard } from "../types";
import { Canvas, Label, Row, Serif } from "../ui";

type Sport = { key: string; name: string; status: "pending" | "counting" | "final" };
type Data = { year: number; sports: Sport[]; focus: Sport | null };

const SHORT: Record<string, string> = {
  "Premier League": "Premier Lg",
  "College Football": "College FB",
  "College Basketball": "College BB",
};

const listNames = (names: string[]) =>
  names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** /fantasy_football/tour_de_sport (and /tour_de_sport/:sport, which highlights that sport). */
export default defineCard<Data>({
  load: async (params) => {
    const supabase = createSupabaseServerClient();
    const { data: season } = await supabase.from("tds_seasons").select("id, year").order("year", { ascending: false }).limit(1).maybeSingle();
    if (!season) return null;
    const { data: rows } = await supabase
      .from("tds_sports")
      .select("sport_key, name, status, sport_index")
      .eq("season_id", season.id)
      .order("sport_index", { ascending: true });
    const sports: Sport[] = (rows ?? []).map((row) => ({ key: row.sport_key, name: row.name, status: row.status }));
    if (!sports.length) return null;
    const focusKey = params.get("sport");
    return { year: season.year, sports, focus: sports.find((sport) => sport.key === focusKey) ?? null };
  },
  fallback: "league",
  cacheSeconds: 3600,
  text: ({ year, sports, focus }) => {
    const counting = sports.filter((sport) => sport.status === "counting").map((sport) => sport.name);
    if (focus) {
      const state = focus.status === "counting" ? "Counting now." : focus.status === "final" ? "Final." : "Not counting yet.";
      return {
        title: `${focus.name} · Tour de Sport ${year}`,
        description: `${focus.name} is one of ${sports.length} sports in The League’s Tour de Sport. ${state}`,
        alt: `Tour de Sport ${year} sports, ${focus.name} highlighted.`,
      };
    }
    return {
      title: `Tour de Sport ${year}`,
      description: `Every manager drafts teams across ${sports.length} sports.${counting.length ? ` ${listNames(counting)} ${counting.length === 1 ? "is" : "are"} counting now.` : ""}`,
      alt: `The ${sports.length} Tour de Sport ${year} sports.`,
    };
  },
  render: ({ year, sports, focus }) => {
    const hasFinal = sports.some((sport) => sport.status === "final");
    const dot = (fill: string, ring?: string) => (
      <div style={{ boxSizing: "border-box", width: 14, height: 14, borderRadius: 7, backgroundColor: fill, border: ring ? `2px solid ${ring}` : "none" }} />
    );
    return (
      <Canvas style={{ boxSizing: "border-box", padding: "50px 64px", flexDirection: "column", gap: 28 }}>
        <Row style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
          <Row style={{ alignItems: "baseline", gap: 24 }}>
            <Serif size={110}>Tour de Sport</Serif>
            <Serif size={110} italic tint={color.accentInk}>{String(year)}</Serif>
          </Row>
          <Label size={20} tint={color.accentDeep} style={{ paddingBottom: 12 }}>The League</Label>
        </Row>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, columnGap: 14 }}>
          {sports.map((sport) => {
            const isFocus = focus?.key === sport.key;
            const fill = sport.status === "counting" ? color.accent : sport.status === "final" ? color.ink : color.paper;
            return (
              <Row
                key={sport.key}
                style={{
                  boxSizing: "border-box",
                  width: 257,
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "26px 18px",
                  border: `${isFocus ? 4 : 2.5}px solid ${color.ink}`,
                  borderRadius: 10,
                  backgroundColor: fill,
                  boxShadow: isFocus ? `6px 7px 0 ${color.ink}` : "none",
                  opacity: focus && !isFocus ? 0.55 : 1,
                }}
              >
                <Label size={23} tint={sport.status === "final" ? color.paper : color.ink} style={{ letterSpacing: 1.3 }}>
                  {SHORT[sport.name] ?? sport.name}
                </Label>
                {sport.status === "counting" ? dot(color.ink) : null}
              </Row>
            );
          })}
        </div>
        <Row style={{ alignItems: "center", gap: 10 }}>
          {dot(color.accent, color.ink)}
          <Label size={18}>Counting now</Label>
          {hasFinal ? <div style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: color.ink, marginLeft: 18 }} /> : null}
          {hasFinal ? <Label size={18}>Final</Label> : null}
        </Row>
      </Canvas>
    );
  },
});
