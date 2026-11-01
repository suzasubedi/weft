import { describe, expect, it } from "vitest";
import { ALTERNATIVES, CATEGORIES } from "../data/alternatives";
import { alternativesFor, betterAlternatives, guessCategory } from "./alternatives";
import { matchMaterial, parseComposition } from "./parseComposition";

describe("alternatives data", () => {
  it("every pick has a composition the parser fully understands", () => {
    for (const alt of ALTERNATIVES) {
      const parsed = parseComposition(alt.composition);
      expect(parsed.unknown).toEqual([]);
      expect(parsed.warnings).toEqual([]);
    }
  });

  it("every category has at least one pick", () => {
    for (const c of CATEGORIES) expect(alternativesFor(c.id).length > 0).toBe(true);
  });

  it("every pick links to an https product page", () => {
    for (const alt of ALTERNATIVES) expect(alt.url.startsWith("https://")).toBe(true);
  });

  it("recognises Lenzing Ecovero as its own fibre", () => {
    expect(matchMaterial("viscose (LENZING™ ECOVERO™)")?.id).toBe("ecovero");
  });
});

describe("betterAlternatives", () => {
  it("only returns picks that beat the item, best first", () => {
    const picks = betterAlternatives("jeans", 25);
    expect(picks.length > 0).toBe(true);
    for (const p of picks) expect(p.fibreScore >= 30).toBe(true);
    const scores = picks.map((p) => p.fibreScore);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("returns nothing when the item already scores higher", () => {
    expect(betterAlternatives("tee", 99)).toEqual([]);
  });
});

describe("guessCategory", () => {
  it("reads garment types from product names", () => {
    expect(guessCategory("Basic Slim Fit T-Shirt")).toBe("tee");
    expect(guessCategory("Relaxed Linen Shirt")).toBe("shirt");
    expect(guessCategory("Hooded Sweatshirt")).toBe("hoodie");
    expect(guessCategory("Better Sweater Fleece Jacket")).toBe("hoodie");
    expect(guessCategory("Wool Blend Coat")).toBe("jacket");
    expect(guessCategory("High Waist Straight Jeans")).toBe("jeans");
    expect(guessCategory("Ribbed Knit Cardigan")).toBe("sweater");
    expect(guessCategory("Seamless Leggings")).toBe("activewear");
    expect(guessCategory("Satin Midi Dress")).toBe("dress");
  });

  it("returns null for things it can't place", () => {
    expect(guessCategory("Leather Belt")).toBeNull();
  });
});
