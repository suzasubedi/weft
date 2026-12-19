import { describe, expect, it } from "vitest";
import { parseComposition } from "./parseComposition";
import { rulesReadWell, withoutCertifications } from "./typedLabel";

const fibres = (text: string) =>
  Object.fromEntries(parseComposition(withoutCertifications(text)).fibres.map((f) => [f.material.id, Math.round(f.percent)]));

describe("labels a tester typed (Dec 2026)", () => {
  it("reads a shop's prose sentence without pairing the lead-in with a percentage", () => {
    expect(fibres("Standard Fit, 190gsm single jersey main fabric made from 60% recycled cotton and 40% recycled polyester.")).toEqual({
      "recycled-cotton": 60,
      "recycled-polyester": 40,
    });
  });

  it("keeps every part of a shell / lining / filling label written without colons", () => {
    const p = parseComposition("Shell 100% nylon, Lining 100% polyester, Filling 90% down 10% feathers");
    expect(p.fibres.map((f) => f.material.id).sort()).toEqual(["nylon", "polyester"]);
    expect(p.unknown.map((u) => u.name)).toEqual(["down", "feathers"]);
  });

  it("keeps 'organic' when a certification is named", () => {
    expect(fibres("100% organic cotton (GOTS certified)")).toEqual({ "organic-cotton": 100 });
    expect(fibres("100% GOTS certified organic cotton")).toEqual({ "organic-cotton": 100 });
  });

  it("reads 'percent' as %", () => {
    expect(fibres("100 percent cotton")).toEqual({ cotton: 100 });
  });

  it("still reads name-first labels", () => {
    expect(fibres("Cotton 60% Polyester 40%")).toEqual({ cotton: 60, polyester: 40 });
  });

  it("hands misspelled names to the model, and tidy text (in any language the rules know) to the rules", () => {
    for (const t of ["100% C0TTON", "Bawelna 100%"]) expect(rulesReadWell(t), t).toBe(false);
    for (const t of ["Baumwolle 100%", "95% polyesteri, 5% elastaani", "algodón"]) expect(rulesReadWell(t), t).toBe(true);
    for (const t of ["60% cotton, 40% polyester", "100% organic cotton", "Shell 100% nylon, Lining 100% polyester, Filling 90% down 10% feathers"])
      expect(rulesReadWell(t), t).toBe(true);
  });
});
