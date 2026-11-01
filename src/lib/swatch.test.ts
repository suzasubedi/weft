import { describe, expect, it } from "vitest";
import { MATERIAL_BY_ID } from "../data/materials";
import { SWATCH_COLOURS, backdropFor, colourFor, weaveFor } from "./swatch";

describe("weaveFor", () => {
  it("draws denim for jeans and knits for sweaters, whatever the fibre", () => {
    expect(weaveFor(MATERIAL_BY_ID.cotton, "jeans")).toBe("twill");
    expect(weaveFor(MATERIAL_BY_ID.cotton, "sweater")).toBe("knit");
  });

  it("picks a weave from the fibre otherwise", () => {
    expect(weaveFor(MATERIAL_BY_ID.linen)).toBe("plain");
    expect(weaveFor(MATERIAL_BY_ID.polyester)).toBe("satin");
    expect(weaveFor(MATERIAL_BY_ID.lyocell)).toBe("drape");
    expect(weaveFor(undefined)).toBe("jersey");
  });
});

describe("colours", () => {
  it("gives the same item the same colour every time", () => {
    expect(colourFor("60% cotton")).toEqual(colourFor("60% cotton"));
  });

  it("never puts a garment on a backdrop of its own colour", () => {
    for (const garment of SWATCH_COLOURS) {
      for (const key of ["a", "tee", "60% cotton, 40% polyester", "mud-regular-dunn", "zzz"]) {
        expect(backdropFor(key, garment) === garment.bg).toBe(false);
      }
    }
  });
});
