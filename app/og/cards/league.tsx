import supabase from "~/utils/supabase";
import { color } from "../theme";
import { defineCard } from "../types";
import { Badge, Col, Label, Serif, TicketNotches, Canvas } from "../ui";
import { getSeasons, getShortName } from "../data.server";

type Data = { seasons: number; managers: number; founded: number; champ: { name: string; year: number; logo: string | null } | null };

/** /fantasy_football (league home + all-time archive). Defending champ updates after each title game. */
export default defineCard<Data>({
  load: async () => {
    const [seasons, shortName] = await Promise.all([getSeasons(), getShortName()]);
    if (!seasons.length) return null;
    const { count: managers } = await supabase.from("team").select("*", { count: "exact", head: true }).eq("year", seasons[0].year);
    const latestWithChamp = seasons.find((season) => season.champ !== null);
    let champ: Data["champ"] = null;
    if (latestWithChamp?.champ) {
      const [{ data: manager }, { data: careers }] = await Promise.all([
        supabase.from("manager").select("name").eq("id", latestWithChamp.champ).maybeSingle(),
        supabase.rpc("manager_seasons", { manager_id: latestWithChamp.champ }),
      ]);
      champ = {
        name: shortName(manager?.name),
        year: latestWithChamp.year,
        logo: careers?.find((season) => season.year === latestWithChamp.year)?.logo ?? null,
      };
    }
    return {
      seasons: seasons.length,
      managers: managers ?? 0,
      founded: seasons[seasons.length - 1].year,
      champ,
    };
  },
  text: ({ seasons, founded, champ }) => ({
    title: `The League · Fantasy football since ${founded}`,
    description: `${seasons} seasons of standings, matchups and records.${champ ? ` Defending champ: ${champ.name}.` : ""}`,
    alt: `The League ticket${champ ? `, defending champ ${champ.name}` : ""}.`,
  }),
  render: async ({ seasons, managers, founded, champ }, { image }) => {
    const logo = await image(champ?.logo);
    return (
      <Canvas style={{ boxSizing: "border-box", alignItems: "center", justifyContent: "center" }}>
        <div
          style={{
            boxSizing: "border-box",
            position: "relative",
            display: "flex",
            width: 1080,
            height: 480,
            backgroundColor: color.ticket,
            color: "#fafafa",
            borderRadius: 14,
            transform: "rotate(-1deg)",
          }}
        >
          <Col style={{ boxSizing: "border-box", flex: 1, padding: "54px 56px 46px", justifyContent: "space-between" }}>
            <Label size={22} tint={color.nightAccent}>{`Fantasy football · Est. ${founded}`}</Label>
            <Serif size={150} style={{ lineHeight: 0.85 }}>The League</Serif>
            <Label size={19} tint="#a1a1aa">{`${seasons} seasons · ${managers} managers · 1 Constitution`}</Label>
          </Col>
          <Col
            style={{
              boxSizing: "border-box",
              width: 320,
              borderLeft: "3px dashed #3f3f46",
              alignItems: "center",
              justifyContent: "center",
              gap: 16,
              padding: 24,
            }}
          >
            {champ ? (
              <>
                <Label size={17} tint="#a1a1aa">Defending champ</Label>
                <Badge src={logo} name={champ.name} size={150} ring={color.accent} />
                <Serif size={52} style={{ lineHeight: 1 }}>{champ.name}</Serif>
                <Label size={17} tint={color.nightAccent}>{`${champ.year} title`}</Label>
              </>
            ) : (
              <Label size={17} tint="#a1a1aa">Season one</Label>
            )}
          </Col>
          <TicketNotches fill={color.paper} height={480} />
        </div>
      </Canvas>
    );
  },
});
