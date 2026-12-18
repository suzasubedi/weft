import { describe, expect, it } from "vitest";
import { BRANDS } from "../data/brands";
import { MATERIALS } from "../data/materials";
import { parseComposition } from "./parseComposition";
import { scoreItem } from "./score";
import { _reasonIds, whyGrade } from "./whyGrade";

function why(label: string, brandId?: string) {
  const { fibres } = parseComposition(label);
  const brand = BRANDS.find((b) => b.id === brandId) ?? null;
  return whyGrade(fibres, scoreItem(fibres, brand)!, brand);
}

describe("whyGrade", () => {
  it("has a short reason for every fibre", () => {
    for (const m of MATERIALS) expect(_reasonIds, m.id).toContain(m.id);
  });
  it("explains 100% cotton in plain words", () => {
    expect(why("100% cotton")).toBe("It's 100% cotton. Regular cotton needs huge amounts of water and pesticides to grow.");
  });
  it("names the fibre that pulls a blend down, and the blend penalty", () => {
    const text = why("60% organic cotton, 40% polyester");
    expect(text).toMatch(/^The 40% polyester pulls it down\./);
    expect(text).toMatch(/hard to recycle/);
  });
  it("stays short", () => {
    for (const m of MATERIALS) {
      const text = why(`100% ${m.aliases[0]}`, "zara");
      expect(text.length, m.id).toBeLessThan(200);
    }
  });
});
