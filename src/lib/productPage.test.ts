import { describe, expect, it } from "vitest";
import { absoluteImage, brandFromUrl, htmlToText, parseProductPage } from "./productPage";

const jsonLd = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

describe("brandFromUrl", () => {
  it("maps store domains to brands", () => {
    expect(brandFromUrl("https://www.zara.com/fi/en/basic-tee-p0123.html")).toBe("zara");
    expect(brandFromUrl("https://www2.hm.com/en_gb/productpage.123.html")).toBe("hm");
    expect(brandFromUrl("https://www.adidas.fi/some-shoe")).toBe("adidas");
    expect(brandFromUrl("https://eu.patagonia.com/gb/en/product/x.html")).toBe("patagonia");
  });

  it("doesn't match look-alike domains", () => {
    expect(brandFromUrl("https://notzara.com/item")).toBeUndefined();
    expect(brandFromUrl("not a url")).toBeUndefined();
  });
});

describe("parseProductPage", () => {
  it("reads schema.org Product data", () => {
    const html = `<html><head>${jsonLd({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Relaxed Linen Shirt",
      brand: { "@type": "Brand", name: "Mango" },
      material: "55% linen, 45% cotton",
    })}</head><body></body></html>`;
    const info = parseProductPage(html, "https://shop.mango.com/fi/en/p/men/shirts/123");
    expect(info).toMatchObject({
      name: "Relaxed Linen Shirt",
      brandName: "Mango",
      brandId: "mango",
      composition: "55% linen, 45% cotton",
      compositionSource: "structured-data",
      category: "shirt",
    });
  });

  it("finds a Product inside @graph", () => {
    const html = jsonLd({ "@graph": [{ "@type": "WebPage" }, { "@type": "Product", name: "Tee", material: "Cotton" }] });
    const info = parseProductPage(html, "https://example.com/tee");
    expect(info.composition).toBe("100% cotton");
    expect(info.category).toBe("tee");
  });

  it("falls back to visible page text", () => {
    const html = `<title>Wool Coat | Example Store</title>
      <div class="details"><h3>Composition</h3><p>Outer: 70% wool, 30% polyamide</p><p>Lining: 100% viscose</p></div>`;
    const info = parseProductPage(html, "https://example.com/coat");
    expect(info.composition).toBe("Outer: 70% wool, 30% polyamide\nLining: 100% viscose");
    expect(info.compositionSource).toBe("page-text");
    expect(info.category).toBe("jacket");
  });

  it("falls back to data embedded in scripts", () => {
    const html = `<meta property="og:title" content="Slim Jeans" />
      <script>window.__STATE__ = {"composition":"98\\u0025 cotton 2\\u0025 elastane"}</script>`;
    const info = parseProductPage(html, "https://www.levi.com/x");
    expect(info).toMatchObject({ name: "Slim Jeans", brandId: "levis", composition: "98% cotton 2% elastane" });
    expect(info.compositionSource).toBe("page-data");
  });

  it("returns what it found when there's no composition", () => {
    const info = parseProductPage("<title>Gift card</title>", "https://example.com/gift");
    expect(info.name).toBe("Gift card");
    expect(info.composition).toBeUndefined();
  });

  it("survives broken JSON-LD", () => {
    const html = `<script type="application/ld+json">{not json</script><p>100% organic cotton</p>`;
    expect(parseProductPage(html, "https://example.com").composition).toBe("100% organic cotton");
  });
});

describe("product images", () => {
  it("reads the image from schema.org data, including ImageObjects and lists", () => {
    const one = jsonLd({ "@type": "Product", name: "Tee", image: "https://cdn.example.com/tee.jpg" });
    const list = jsonLd({ "@type": "Product", name: "Tee", image: [{ "@type": "ImageObject", url: "/img/a.jpg" }] });
    expect(parseProductPage(one, "https://shop.example.com/p/1").image).toBe("https://cdn.example.com/tee.jpg");
    expect(parseProductPage(list, "https://shop.example.com/p/1").image).toBe("https://shop.example.com/img/a.jpg");
  });

  it("falls back to the og:image tag", () => {
    const html = `<meta property="og:image" content="//images.example.com/coat.jpg?w=800" /><title>Coat</title>`;
    expect(parseProductPage(html, "https://example.com/coat").image).toBe("https://images.example.com/coat.jpg?w=800");
  });

  it("leaves image out when there isn't one", () => {
    expect(parseProductPage("<title>Coat</title>", "https://example.com/coat").image).toBeUndefined();
  });

  it("refuses non-web image URLs", () => {
    expect(absoluteImage("javascript:alert(1)", "https://example.com")).toBeUndefined();
    expect(absoluteImage("data:image/png;base64,xx", "https://example.com")).toBeUndefined();
  });
});

describe("htmlToText", () => {
  it("drops scripts and styles and decodes entities", () => {
    const text = htmlToText("<style>p{}</style><p>60&#37; cotton&nbsp;&amp; more</p><script>x=1</script>");
    expect(text.trim()).toBe("60% cotton & more");
  });
});

describe("real store page shapes", () => {
  // Trimmed from zara.com (December 2026): composition as a ProductGroup property, per garment part.
  const zara = (props: string) => `<html><head><title>WIDE-SLEEVE KNIT JUMPER - Caramel | ZARA India</title>
    <script type="application/ld+json">{"@context":"https://schema.org/","@type":"ProductGroup","name":"WIDE-SLEEVE KNIT JUMPER",
    "brand":{"@type":"Brand","name":"ZARA"},"description":"Model height: 177 cm\\n\\nHigh-neck jumper with wide sleeves.",
    "additionalProperty":[${props}],"hasVariant":[]}</script></head><body><h1>WIDE-SLEEVE KNIT JUMPER</h1></body></html>`;

  it("reads Zara's composition property", () => {
    const html = zara('{"@type":"PropertyValue","propertyID":"Composition","name":"OUTER SHELL","value":"66% polyester, 26% acrylic, 8% wool"}');
    const info = parseProductPage(html, "https://www.zara.com/in/en/wide-sleeve-knit-jumper-p02756149.html");
    expect(info.brandId).toBe("zara");
    expect(info.compositionSource).toBe("structured-data");
    expect(info.composition).toMatch(/66% polyester, 26% acrylic, 8% wool/i);
  });

  it("keeps shell and lining apart", () => {
    const html = zara(
      '{"propertyID":"Composition","name":"OUTER SHELL","value":"100% wool"},{"propertyID":"Composition","name":"LINING","value":"100% viscose"}',
    );
    const info = parseProductPage(html, "https://www.zara.com/in/en/coat-p1.html");
    expect(info.composition).toBe("Shell: 100% wool. Lining: 100% viscose");
  });

  it("reads Cotton On's composition tab", () => {
    // Trimmed from cottonon.com (December 2026): no JSON-LD; composition in the page, among "50% off" banners.
    const html = `<html><head><title>Everyday Smooth Scoop Halter | Cotton On AU</title>
      <meta property="og:image" content="https://cottonon.com/on/demandware.static/2061861-02-2.jpg"></head><body>
      <a>Graphic tees buy one, get one 50% off</a><h1>Everyday Smooth Scoop Halter</h1>
      <div class="product-tab-label">Composition </div> <div class="product-tab-value"> Main: 92% Cotton, 8% Elastane. </div>
      <a>Get 15% off</a></body></html>`;
    const info = parseProductPage(html, "https://cottonon.com/AU/everyday-smooth-scoop-halter/2061861-02.html");
    expect(info.compositionSource).toBe("page-text");
    expect(info.composition).toMatch(/92% cotton, 8% elastane/i);
    expect(info.image).toBe("https://cottonon.com/on/demandware.static/2061861-02-2.jpg");
  });
});

describe("server import chain", () => {
  // Vercel runs api/product.ts as plain ES modules, so every relative import it reaches needs ".js".
  it("uses file extensions on every relative import", async () => {
    const { readFileSync } = await import("node:fs");
    const files = ["api/product.ts", "server/readProduct.ts", "src/lib/productPage.ts", "src/lib/extractComposition.ts",
      "src/lib/parseComposition.ts", "src/lib/alternatives.ts", "src/lib/score.ts", "src/data/alternatives.ts",
      "src/data/brands.ts", "src/data/materials.ts"];
    const bad = files.flatMap((f) =>
      [...readFileSync(new URL(`../../${f}`, import.meta.url), "utf8").matchAll(/from\s+"(\.{1,2}\/[^"]+)"/g)]
        .map((m) => m[1]).filter((spec) => !spec.endsWith(".js")).map((spec) => `${f}: ${spec}`));
    expect(bad).toEqual([]);
  });
});
