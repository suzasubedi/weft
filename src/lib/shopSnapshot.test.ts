import { describe, expect, it } from "vitest";
import { bookmarkletHref, HASH_KEY, productFromSnapshot, snapshotFromHash, type ShopSnapshot } from "./shopSnapshot";

const hashOf = (snap: unknown) => `#${HASH_KEY}${encodeURIComponent(JSON.stringify(snap))}`;

describe("the Grade it in Weft bookmark", () => {
  it("is a javascript: link that opens Weft", () => {
    const href = bookmarkletHref("https://weft-five.vercel.app");
    expect(href.startsWith("javascript:")).toBe(true);
    const code = decodeURIComponent(href.slice("javascript:".length));
    expect(code).toContain("https://weft-five.vercel.app");
    expect(code).toContain("from-shop=");
    expect(typeof new Function(code)).toBe("function"); // parses as plain JavaScript
  });

  it("reads Zara's composition from the page's structured data", () => {
    const ld = JSON.stringify({
      "@type": "ProductGroup",
      name: "SEQUIN MINI DRESS",
      brand: { "@type": "Brand", name: "ZARA" },
      additionalProperty: [{ propertyID: "Composition", name: "OUTER SHELL", value: "100% polyester" }],
    });
    const info = productFromSnapshot({ v: 1, u: "https://www.zara.com/fi/en/sequin-mini-dress-p02731005.html", ld: [ld] });
    expect(info.brandId).toBe("zara");
    expect(info.composition).toMatch(/100% polyester/i);
    expect(info.category).toBe("dress");
  });

  it("reads the fibres from page text, and survives quotes and tags in the title", () => {
    const snap: ShopSnapshot = {
      v: 1,
      u: "https://www.reserved.com/fi/fi/paljettiminimekko-027me-33x",
      t: `Women's "party" <mini> dress`,
      i: "https://static.reserved.com/media/catalog/product/0/2/027ME-33X-001.jpg",
      b: "Reserved",
      x: "Koostumus Materials: 95% polyester, 5% elastane Hoito-ohjeet Pese 30 °C\n-30% kaikista mekoista",
    };
    const info = productFromSnapshot(snap);
    expect(info.name).toBe(`Women's "party" <mini> dress`);
    expect(info.composition).toMatch(/95% polyester/i);
    expect(info.composition).toMatch(/5% elastane/i);
    expect(info.image).toBe(snap.i);
    expect(info.category).toBe("dress");
    expect(info.fit).toBe("women");
  });

  it("reads the real Reserved dress the bookmark captured (Dec 2026)", () => {
    const info = productFromSnapshot({
      v: 1,
      u: "https://www.reserved.com/fi/fi/paljettiminimekko-027me-33x",
      t: "Paljettiminimekko VÄRI punainen - RESERVED - 027ME-33X",
      ld: ['{"@type":"Product","name":"Paljettiminimekko","brand":{"@type":"Brand","name":"Reserved"}}'],
      x: "Shell: 94% POLYESTERI, 6% ELASTAANI\nLining: 100% POLYESTERI",
    });
    expect(info.name).toBe("Paljettiminimekko");
    expect(info.brandName).toBe("Reserved");
    expect(info.category).toBe("dress");
    expect(info.fit).toBe("women");
    expect(info.composition).toBe("Shell: 94% POLYESTERI, 6% ELASTAANI\nLining: 100% POLYESTERI");
  });

  it("a script tag inside the structured data can't break out", () => {
    const ld = JSON.stringify({ "@type": "Product", name: "Tee </script><p>100% cotton</p>", material: "100% organic cotton" });
    const info = productFromSnapshot({ v: 1, u: "https://shop.example/tee", ld: [ld] });
    expect(info.composition).toMatch(/100% organic cotton/i);
  });

  it("reads a snapshot from the address, and ignores anything else", () => {
    const snap = { v: 1, u: "https://www2.hm.com/fi_fi/productpage.1234.html", x: "Cotton 100%" };
    expect(snapshotFromHash(hashOf(snap))?.u).toBe(snap.u);
    expect(snapshotFromHash("#check")).toBeNull();
    expect(snapshotFromHash(`#${HASH_KEY}not-json`)).toBeNull();
    expect(snapshotFromHash(hashOf({ ...snap, u: "javascript:alert(1)" }))).toBeNull();
    expect(snapshotFromHash(hashOf({ ...snap, v: 2 }))).toBeNull();
  });
});
