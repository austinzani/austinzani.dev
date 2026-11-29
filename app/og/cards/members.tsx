import { color } from "../theme";
import { defineCard } from "../types";
import { Canvas, Col, Label, Row, Serif } from "../ui";

/**
 * Members-only pages redirect signed-out visitors (and link unfurlers) to the
 * login page, so this card is chosen there from ?redirectTo= and never shows
 * league content. Only the label changes per page.
 */
const PAGES: Record<string, { kicker: string; title: string; description: string }> = {
  constitution: {
    kicker: "The League Constitution · Est. 2011",
    title: "The League Constitution",
    description: "Members only. Sign in to read the rules, as amended by Town Hall vote.",
  },
  town_hall: {
    kicker: "The League · Town Hall",
    title: "Town Hall · The League",
    description: "Members only. Sign in to vote on this year’s rule changes.",
  },
  rule_submission: {
    kicker: "The League · Propose a rule",
    title: "Propose a Rule · The League",
    description: "Members only. Sign in to put a rule change on the Town Hall ballot.",
  },
  draw: {
    kicker: "Tour de Sport · Draft night",
    title: "Draft Night · Tour de Sport",
    description: "Members only. Sign in to run the Tour de Sport draw.",
  },
  login: {
    kicker: "The League · Members",
    title: "Sign in · The League",
    description: "Members only. Sign in for the Constitution, Town Hall and Tour de Sport draft night.",
  },
};

export function membersPageFor(redirectTo: string | null): string {
  const path = redirectTo ?? "";
  if (path.includes("/tour_de_sport/draw") || path.includes("/tour_de_sport/admin")) return "draw";
  if (path.includes("/constitution")) return "constitution";
  if (path.includes("/town_hall")) return "town_hall";
  if (path.includes("/rule_submission")) return "rule_submission";
  return "login";
}

type Data = (typeof PAGES)[string];

export default defineCard<Data>({
  load: async (params) => PAGES[params.get("page") ?? "login"] ?? PAGES.login,
  text: (page) => ({ title: page.title, description: page.description, alt: `${page.title}: members only.` }),
  cacheSeconds: 7 * 24 * 3600,
  render: (page) => (
    <Canvas style={{ boxSizing: "border-box", padding: "60px 72px", flexDirection: "column", justifyContent: "space-between" }}>
      <Label size={24} tint={color.accentDeep}>{page.kicker}</Label>
      <Col>
        <Serif size={168} italic style={{ lineHeight: 0.84 }}>We the</Serif>
        <Serif size={168} italic tint={color.accentInk} style={{ lineHeight: 0.84 }}>Managers…</Serif>
      </Col>
      <Row>
        <Row style={{ boxSizing: "border-box", alignItems: "center", gap: 12, border: `2.5px solid ${color.ink}`, borderRadius: 999, padding: "10px 22px" }}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={color.ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
            <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
          </svg>
          <Label size={19} tint={color.ink}>Members only · sign in</Label>
        </Row>
      </Row>
    </Canvas>
  ),
});
