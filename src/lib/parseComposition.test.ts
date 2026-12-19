import { describe, expect, it } from "vitest";
import { matchMaterial, parseComposition } from "./parseComposition";

const ids = (input: string) => parseComposition(input).fibres.map((f) => [f.material.id, f.percent]);

describe("matchMaterial", () => {
  it("prefers the most specific alias", () => {
    expect(matchMaterial("Organic Cotton")?.id).toBe("organic-cotton");
    expect(matchMaterial("cotton")?.id).toBe("cotton");
    expect(matchMaterial("recycled polyester")?.id).toBe("recycled-polyester");
  });

  it("understands trade names and synonyms", () => {
    expect(matchMaterial("TENCEL™ lyocell")?.id).toBe("lyocell");
    expect(matchMaterial("spandex")?.id).toBe("elastane");
    expect(matchMaterial("polyamide")?.id).toBe("nylon");
    expect(matchMaterial("rayon")?.id).toBe("viscose");
  });

  it("only matches whole words", () => {
    // "pu" is an alias for polyurethane but must not match inside "pure".
    expect(matchMaterial("pure silk")?.id).toBe("silk");
  });

  it("returns undefined for fibres it doesn't know", () => {
    expect(matchMaterial("yak hair")).toBeUndefined();
  });
});

describe("parseComposition", () => {
  it("reads percent-first labels", () => {
    expect(ids("60% cotton, 40% polyester")).toEqual([
      ["cotton", 60],
      ["polyester", 40],
    ]);
  });

  it("reads name-first labels without commas", () => {
    expect(ids("Cotton 95% Elastane 5%")).toEqual([
      ["cotton", 95],
      ["elastane", 5],
    ]);
  });

  it("accepts decimal commas", () => {
    expect(ids("97,5% organic cotton 2,5% elastane")).toEqual([
      ["organic-cotton", 97.5],
      ["elastane", 2.5],
    ]);
  });

  it("treats a bare fibre name as 100%", () => {
    const result = parseComposition("Linen");
    expect(result.fibres[0].material.id).toBe("linen");
    expect(result.fibres[0].percent).toBe(100);
    expect(result.warnings).toHaveLength(1);
  });

  it("scales percentages that don't add up to 100", () => {
    const result = parseComposition("50% cotton 30% polyester");
    expect(result.fibres.map((f) => f.percent)).toEqual([62.5, 37.5]);
    expect(result.warnings[0]).toMatch(/add up to 80%/);
  });

  it("leaves unknown fibres out and says so", () => {
    const result = parseComposition("80% cotton, 20% yak");
    expect(result.fibres).toHaveLength(1);
    expect(result.fibres[0].percent).toBe(100);
    expect(result.unknown).toEqual([{ name: "yak", percent: 20 }]);
    expect(result.warnings.some((w) => w.includes('"yak"'))).toBe(true);
  });

  it("combines multi-part labels, the main fabric counting most", () => {
    // A lining counts a quarter as much as the shell: 100 : 25.
    const result = parseComposition("Shell: 100% polyester. Lining: 100% cotton");
    expect(result.fibres.map((f) => [f.material.id, f.percent])).toEqual([
      ["polyester", 80],
      ["cotton", 20],
    ]);
    expect(result.warnings[0]).toMatch(/several parts/);
  });

  it("merges the same fibre listed twice, a trim counting a tenth", () => {
    // Body 70 cotton + 30 polyester; rib (trim) 100 cotton × 0.1 = 10 more cotton: 80 : 30.
    expect(ids("Body: 70% cotton 30% polyester. Rib: 100% cotton")).toEqual([
      ["cotton", 72.7],
      ["polyester", 27.3],
    ]);
  });

  it("returns a helpful warning for unreadable input", () => {
    const result = parseComposition("made with love");
    expect(result.fibres).toEqual([]);
    expect(result.warnings[0]).toMatch(/Couldn't read/);
  });

  it("returns nothing for empty input", () => {
    expect(parseComposition("   ")).toEqual({ fibres: [], unknown: [], warnings: [] });
  });
});

describe("labels in other languages", () => {
  const read = (t: string) => parseComposition(t).fibres.map((f) => [f.material?.name, f.percent]);
  it("reads Finnish, with its word endings", () => {
    expect(read("95% polyesteri, 5% elastaani")).toEqual([["Polyester", 95], ["Elastane", 5]]);
    expect(read("100 % puuvillaa")).toEqual([["Cotton", 100]]);
    expect(read("100% luomupuuvilla")).toEqual([["Organic cotton", 100]]);
  });
  it("reads Finnish parts: päällinen is the shell, vuori the lining", () => {
    expect(read("Päällinen: 70% kierrätettyä polyesteriä, 30% villaa. Vuori: 100% viskoosi")).toEqual([
      ["Recycled polyester", 56],
      ["Wool", 24],
      ["Viscose / rayon", 20],
    ]);
  });
  it("reads Swedish and German", () => {
    expect(read("60% bomull, 40% återvunnen polyester")).toEqual([["Cotton", 60], ["Recycled polyester", 40]]);
    expect(read("Obermaterial: 98% Bio-Baumwolle, 2% Elasthan")).toEqual([["Organic cotton", 98], ["Elastane", 2]]);
  });
  it("leaves words that only contain a fibre name alone", () => {
    expect(read("100% online exclusive")).toEqual([]);
    expect(read("50% Lindex member price")).toEqual([]);
  });
});
