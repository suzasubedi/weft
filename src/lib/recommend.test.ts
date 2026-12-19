import { describe, expect, it } from "vitest";
import { CATALOG_BRANDS, curatedItems, toCatalogItem, usefulTags, type Catalog, type ShopifyProduct } from "./catalog";
import { Recommender, linkWords } from "./recommend";
import { linkStemWords, styleTokens } from "./styleWords";

const KOWTOW = CATALOG_BRANDS.findIndex((b) => b.name === "Kowtow");
const MUD = CATALOG_BRANDS.findIndex((b) => b.name === "MUD Jeans");

function product(over: Partial<ShopifyProduct>): ShopifyProduct {
  return {
    title: "Thing",
    handle: "thing",
    body_html: "",
    product_type: "",
    tags: [],
    options: [],
    images: [{ src: "//cdn.shopify.com/s/files/1/x.jpg?v=1" }],
    variants: [{ available: true }],
    ...over,
  };
}

describe("turning a shop feed into catalogue items", () => {
  it("keeps clothing with a readable composition and scores it", () => {
    const out = toCatalogItem(
      KOWTOW,
      CATALOG_BRANDS[KOWTOW],
      product({
        title: "Broderie Blouse - Ecru",
        handle: "broderie-blouse-ecru",
        product_type: "Tops",
        body_html: "<p>A blouse with eyelet detail.</p><p>100% organic cotton</p>",
        options: [{ name: "Colour", values: ["Ecru"] }],
      }),
    );
    expect("item" in out).toBe(true);
    if (!("item" in out)) return;
    expect(out.item.c).toBe("shirt");
    expect(out.item.f).toBe("women"); // Kowtow's default
    expect(out.item.m).toBe("100% organic cotton");
    expect(out.item.s > 60).toBe(true);
    expect(out.item.u).toBe("https://kowtowclothing.com/products/broderie-blouse-ecru");
    expect(out.item.i).toBe("https://cdn.shopify.com/s/files/1/x.jpg?v=1&width=600");
    expect(out.item.k).toEqual(["cream"]);
  });

  it("reads who it's for from tags, and asks for the page when the feed has no composition", () => {
    const p = product({ title: "Carry Mid Straight", product_type: "Pants", tags: ["collection:Jeans", "collection:Women", "filter_fit:Straight"] });
    const first = toCatalogItem(MUD, CATALOG_BRANDS[MUD], p);
    expect(first).toEqual({ skip: "no composition", needsPage: true });
    const second = toCatalogItem(MUD, CATALOG_BRANDS[MUD], p, "60% organic cotton, 40% recycled cotton");
    expect("item" in second && second.item.f).toBe("women");
    expect("item" in second && second.item.c).toBe("jeans");
  });

  it("skips accessories, sold-out items and compositions it can't read", () => {
    const brand = CATALOG_BRANDS[KOWTOW];
    expect(toCatalogItem(0, brand, product({ title: "Canvas Tote Bag", body_html: "100% organic cotton" }))).toEqual({ skip: "not clothing" });
    expect(toCatalogItem(0, brand, product({ title: "Linen Shirt", body_html: "100% linen", variants: [{ available: false }] }))).toEqual({ skip: "sold out" });
    expect(toCatalogItem(0, brand, product({ title: "Linen Shirt", body_html: "100% unobtainium" })).hasOwnProperty("skip")).toBe(true);
  });

  it("keeps descriptive tags and drops shop bookkeeping", () => {
    expect(usefulTags(["collection:Women", "filter_fit:Straight", "YOTPO_x", "rrp:13995", "NON-SALE", "stretch", "Season SS25"])).toEqual([
      "women",
      "straight",
      "stretch",
    ]);
  });
});

describe("style words", () => {
  it("splits the compound words shops put in links", () => {
    expect(linkStemWords("https://www.reserved.com/fi/fi/paljettiminimekko-027me-33x").split(" ").sort()).toEqual(["dress", "mini", "sequin"]);
    expect(linkStemWords("https://www.zalando.de/strickkleid-abc.html")).toBe("knit dress");
  });

  it("folds synonyms, link words and plurals together", () => {
    expect(styleTokens("Eyelet Blouses")).toEqual(["broderie", "blouse"]);
    expect(styleTokens(linkWords("https://www.ginatricot.com/fi/vaatteet/housut/collegehousut/cargo-stripe-trousers-332276700"))).toEqual([
      "trouser",
      "sweatpant",
      "cargo",
      "stripe",
      "trouser",
    ]);
    expect(styleTokens("Wide-Leg Organic Cotton T-Shirt")).toEqual(["wide", "tee"]);
  });
});

describe("the recommender", () => {
  const curated = curatedItems(CATALOG_BRANDS.length);
  const extra = [
    { title: "Broderie Anglaise Blouse", type: "Tops", body: "100% organic cotton", brand: KOWTOW },
    { title: "Poplin Shirt", type: "Tops", body: "100% organic cotton", brand: KOWTOW },
    { title: "Cargo Sweatpants", type: "Pants", body: "100% organic cotton", brand: CATALOG_BRANDS.findIndex((b) => b.name === "Girlfriend Collective") },
    { title: "Wide Leg Trousers", type: "Pants", body: "100% organic cotton", brand: KOWTOW },
  ];
  const items = [
    ...extra.map((e) => {
      const out = toCatalogItem(e.brand, CATALOG_BRANDS[e.brand], product({ title: e.title, handle: e.title.toLowerCase().replace(/ /g, "-"), product_type: e.type, body_html: e.body }));
      if (!("item" in out)) throw new Error(`fixture ${e.title} was skipped`);
      return out.item;
    }),
    ...curated.items,
  ];
  const catalog: Catalog = { built: "test", brands: [...CATALOG_BRANDS, ...curated.brands], items };
  const rec = new Recommender(catalog);

  it("puts the broderie blouse first for a broderie blouse", () => {
    const { picks, close } = rec.recommend({
      category: "shirt",
      fit: "women",
      fibreScore: 22,
      name: "Shaped broderie blouse",
      url: "https://www.ginatricot.com/fi/vaatteet/puserotpaitapuserot/puserot/shaped-broderie-blouse-322181000",
    });
    expect(close).toBe(true);
    expect(picks[0].item.n).toBe("Broderie Anglaise Blouse");
    expect(picks[0].shared).toContain("broderie");
    for (const p of picks) expect(p.item.f === "women" || p.item.f === "unisex").toBe(true);
  });

  it("puts cargo sweatpants first for cargo sweatpants, and never offers men's picks", () => {
    const { picks } = rec.recommend({
      category: "trousers",
      fit: "women",
      fibreScore: 22,
      name: "Cargo stripe trousers",
      url: "https://www.ginatricot.com/fi/vaatteet/housut/collegehousut/cargo-stripe-trousers-332276700",
    });
    expect(picks[0].item.n).toBe("Cargo Sweatpants");
    expect(picks.every((p) => p.item.c === "trousers" && p.item.f !== "men")).toBe(true);
  });

  it("only offers pieces with clearly better fibres, graded C or better, at most two per brand", () => {
    const { picks } = rec.recommend({ category: "shirt", fit: "women", fibreScore: 22, name: "Linen shirt" });
    for (const p of picks) expect(p.gain >= 5 && p.item.s >= 50).toBe(true);
    const perBrand = new Map<number, number>();
    for (const p of picks) perBrand.set(p.item.b, (perBrand.get(p.item.b) ?? 0) + 1);
    expect([...perBrand.values()].every((n) => n <= 2)).toBe(true);
    expect(rec.recommend({ category: "shirt", fibreScore: 99 }).picks).toEqual([]);
  });

  it("still finds swaps from the link alone when the shop's page can't be read", () => {
    const { picks } = rec.recommend({
      category: "trousers",
      fit: "women",
      fibreScore: null,
      url: "https://www.ginatricot.com/fi/vaatteet/housut/collegehousut/cargo-stripe-trousers-332276700",
    });
    expect(picks.length > 0).toBe(true);
    expect(picks[0].item.n).toBe("Cargo Sweatpants");
    for (const p of picks) expect(p.item.s >= 65).toBe(true);
  });
});
