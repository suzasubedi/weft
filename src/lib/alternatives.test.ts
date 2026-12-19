import { describe, expect, it } from "vitest";
import { ALTERNATIVES, CATEGORIES } from "../data/alternatives";
import { alternativesFor, betterAlternatives, guessCategory, guessCategoryFromUrl, guessFit, similarSearchUrl, swapsFor } from "./alternatives";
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

describe("swaps fit the person", () => {
  const GINA = "https://www.ginatricot.com/fi/vaatteet/puserotpaitapuserot/puserot/shaped-broderie-blouse-322181000";

  it("reads a Gina Tricot blouse as a women's shirt or blouse", () => {
    expect(guessFit(GINA, "Shaped broderie blouse")).toBe("women");
    expect(guessCategory("Shaped broderie blouse")).toBe("shirt");
  });

  it("never offers a men's shirt for a women's blouse, and puts the broderie blouse first", () => {
    const picks = betterAlternatives("shirt", 22, { fit: "women", name: "Shaped broderie blouse" });
    expect(picks.length > 0).toBe(true);
    for (const p of picks) expect(p.fit === "women" || p.fit === "unisex").toBe(true);
    expect(picks[0].id).toBe("people-tree-ariana");
  });

  it("gives men men's picks", () => {
    const picks = betterAlternatives("shirt", 22, { fit: "men" });
    expect(picks.map((p) => p.id)).toEqual(["armedangels-vaaleronimus"]);
  });

  it("reads who a piece is for from common link and name patterns", () => {
    expect(guessFit("https://www2.hm.com/en_gb/productpage.1.html", "Women's linen shirt")).toBe("women");
    expect(guessFit("https://shop.example/naisten/paidat/x")).toBe("women");
    expect(guessFit("https://shop.example/herren/hemden/x")).toBe("men");
    expect(guessFit("https://shop.example/women/men-style-blazer")).toBeUndefined();
    expect(guessFit("https://shop.example/p/123", "Relaxed tee")).toBeUndefined();
    expect(guessFit("https://shop.example/p/123", "Tee", "female")).toBe("women");
  });

  it("has women's and men's picks for the everyday categories", () => {
    for (const c of ["tee", "jeans", "sweater", "shirt", "jacket"] as const) {
      const fits = new Set(alternativesFor(c).map((a) => a.fit));
      expect(fits.has("women") || fits.has("unisex"), `${c} women`).toBe(true);
      expect(fits.has("men") || fits.has("unisex"), `${c} men`).toBe(true);
    }
  });
});

describe("the swap looks like the piece", () => {
  it("shows only the broderie blouse for a broderie blouse", () => {
    const { picks, close } = swapsFor("shirt", 22, { fit: "women", name: "Shaped broderie blouse" });
    expect(close).toBe(true);
    expect(picks.map((p) => p.id)).toEqual(["people-tree-ariana"]);
  });

  it("admits when nothing is close, and offers one pick at most", () => {
    const { picks, close } = swapsFor("shirt", 22, { fit: "women", name: "Satin wrap top" });
    expect(close).toBe(false);
    expect(picks.length <= 1).toBe(true);
  });

  it("builds a search for the same style in a better fibre", () => {
    const url = similarSearchUrl("Shaped broderie blouse", "women", "cotton");
    expect(decodeURIComponent(url)).toContain("women's shaped broderie blouse organic cotton");
  });
});

describe("trousers", () => {
  const LINK = "https://www.ginatricot.com/fi/vaatteet/housut/collegehousut/cargo-stripe-trousers-332276700";

  it("reads the Gina Tricot cargo sweatpants as women's trousers", () => {
    expect(guessCategory("Cargo stripe trousers")).toBe("trousers");
    expect(guessCategoryFromUrl(LINK)).toBe("trousers");
    expect(guessFit(LINK, "Cargo stripe trousers")).toBe("women");
  });

  it("swaps them for women's cargo trousers and sweatpants, never tees", () => {
    const { picks, close } = swapsFor("trousers", 22, { fit: "women", name: "Cargo stripe trousers", url: LINK });
    expect(close).toBe(true);
    expect(picks.map((p) => p.id).sort()).toEqual(["armedangels-aaike", "armedangels-paraa"]);
  });

  it("reads the garment type from Finnish, Swedish and German links", () => {
    expect(guessCategoryFromUrl("https://shop.example/fi/naisten/mekot/x-123")).toBe("dress");
    expect(guessCategoryFromUrl("https://shop.example/sv/dam/byxor/x")).toBe("trousers");
    expect(guessCategoryFromUrl("https://shop.example/de/damen/blusen/x")).toBe("shirt");
    expect(guessCategoryFromUrl("https://shop.example/p/123")).toBeNull();
    expect(guessCategoryFromUrl("https://www.reserved.com/fi/fi/paljettiminimekko-027me-33x")).toBe("dress");
    expect(guessFit("https://www.reserved.com/fi/fi/paljettiminimekko-027me-33x")).toBe("women");
  });
});
