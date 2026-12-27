import { describe, expect, it, vi } from "vitest";
import { filterButtonText, type FilterSetting } from "./controls";

const setting = (value: string, label = "Stats"): FilterSetting => ({
  label,
  options: [{ value: "a", label: "As scored" }, { value: "b", label: "Adjusted" }],
  value,
  onChange: vi.fn(),
});

describe("filterButtonText", () => {
  it("names the choice for one setting, and counts the changed ones for more", () => {
    expect(filterButtonText([setting("a")])).toBe("As scored");
    expect(filterButtonText([setting("b")])).toBe("Adjusted");
    expect(filterButtonText([setting("a"), setting("a", "Games")])).toBe("Filters");
    expect(filterButtonText([setting("b"), setting("a", "Games")])).toBe("Filters · 1");
  });
});
