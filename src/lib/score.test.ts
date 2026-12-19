import { describe, expect, it } from "vitest";
import { BRAND_BY_ID, transparencyPercent } from "../data/brands";
import { parseComposition } from "./parseComposition";
import { AVERAGE_TRANSPARENCY, BLEND_PENALTY, gradeFor, scoreItem } from "./score";

const score = (label: string, brandId?: string) =>
  scoreItem(parseComposition(label).fibres, brandId ? BRAND_BY_ID[brandId] : null)!;

describe("gradeFor", () => {
  it("maps scores to bands at the boundaries", () => {
    expect(gradeFor(100)).toBe("A");
    expect(gradeFor(80)).toBe("A");
    expect(gradeFor(79)).toBe("B");
    expect(gradeFor(50)).toBe("C");
    expect(gradeFor(34)).toBe("E");
    expect(gradeFor(0)).toBe("E");
  });
});

describe("scoreItem", () => {
  it("returns null when there are no fibres", () => {
    expect(scoreItem([])).toBeNull();
  });

  it("uses the fibre score directly for a single fibre", () => {
    const result = score("100% organic linen");
    expect(result.materialScore).toBe(92);
    expect(result.total).toBe(92);
    expect(result.grade).toBe("A");
    expect(result.blendPenalty).toBe(0);
  });

  it("weights fibres by percentage and penalises synthetic blends", () => {
    // cotton 22 * 0.6 + polyester 30 * 0.4 = 25.2, minus the blend penalty
    const result = score("60% cotton, 40% polyester");
    expect(result.blendPenalty).toBe(BLEND_PENALTY);
    expect(result.materialScore).toBe(Math.round(25.2 - BLEND_PENALTY));
    expect(result.syntheticShare).toBe(40);
  });

  it("does not count a tiny synthetic share as a blend", () => {
    expect(score("97% cotton 3% elastane").blendPenalty).toBe(0);
  });

  it("does not penalise all-synthetic garments as blends", () => {
    expect(score("80% polyester 20% elastane").blendPenalty).toBe(0);
  });

  it("nudges by brand transparency around the average brand, at most ±7", () => {
    const hm = BRAND_BY_ID.hm;
    const result = score("100% organic cotton", "hm");
    expect(result.brandScore).toBe(transparencyPercent(hm));
    expect(result.brandNudge).toBe(Math.min(7, Math.round(0.3 * (transparencyPercent(hm) - AVERAGE_TRANSPARENCY))));
    expect(result.total).toBe(74 + result.brandNudge);
    expect(score("100% organic cotton", "shein").brandNudge).toBe(-7);
  });

  it("never lets a brand drag a good fibre down more than a few points", () => {
    for (const id of ["patagonia", "zara", "primark"]) {
      const r = score("100% organic cotton", id);
      expect(r.grade).toBe("B");
      expect(Math.abs(r.total - 74) <= 3).toBe(true);
    }
  });

  it("can move an item's grade depending on the brand", () => {
    const transparent = score("100% lyocell", "hm");
    const opaque = score("100% lyocell", "shein");
    expect(transparent.total).toBeGreaterThan(opaque.total);
  });

  it("names the fibre that drags the score down most", () => {
    expect(score("70% organic cotton, 30% nylon").biggestConcern?.material.id).toBe("nylon");
    expect(score("100% recycled wool").biggestConcern).toBeNull();
  });
});

describe("transparencyPercent", () => {
  it("converts FTI points out of 250 into a percentage", () => {
    expect(transparencyPercent(BRAND_BY_ID.hm)).toBe(71.1);
    expect(transparencyPercent(BRAND_BY_ID.shein)).toBe(6.6);
  });
});
