/**
 * Builds public/catalog.json: real products from well-rated brands, for "The swap".
 *
 *   npm run catalog
 *
 * For each brand it reads the shop's public Shopify feed (/products.json), keeps
 * clothing with a readable fibre composition, and scores it with the same engine
 * as the site. Shops that don't put the composition in the feed get their product
 * pages read too (politely: one request at a time per shop, with a pause).
 * It also writes reports/catalog.md, a summary of what was collected.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { CATALOG_BRANDS, curatedItems, toCatalogItem, type Catalog, type CatalogItem, type ShopifyProduct, type SkipReason } from "../src/lib/catalog.js";
import { CATEGORIES } from "../src/data/alternatives.js";
import { parseProductPage } from "../src/lib/productPage.js";

const UA = "Mozilla/5.0 (compatible; WeftCatalog/1.0; portfolio project; reads public product feeds)";
const PAGE_SIZE = 250;
const MAX_FEED_PAGES = 12;
const MAX_PAGE_READS = 400; // product pages read per shop when the feed lacks compositions
const PAUSE_MS = 350;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, accept: string): Promise<Response | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: accept }, signal: AbortSignal.timeout(20_000) });
      if (res.status === 429) {
        await sleep(3000 * (attempt + 1));
        continue;
      }
      return res;
    } catch {
      await sleep(1000 * (attempt + 1));
    }
  }
  return null;
}

async function readFeed(domain: string): Promise<ShopifyProduct[] | string> {
  const all: ShopifyProduct[] = [];
  for (let page = 1; page <= MAX_FEED_PAGES; page++) {
    const res = await get(`https://${domain}/products.json?limit=${PAGE_SIZE}&page=${page}`, "application/json");
    if (!res) return all.length ? all : "no answer";
    if (!res.ok) return all.length ? all : `HTTP ${res.status}`;
    const body = (await res.json().catch(() => null)) as { products?: ShopifyProduct[] } | null;
    if (!body?.products) return all.length ? all : "not a Shopify feed";
    all.push(...body.products);
    if (body.products.length < PAGE_SIZE) break;
    await sleep(PAUSE_MS);
  }
  return all;
}

async function compositionFromPage(url: string): Promise<string | null> {
  const res = await get(url, "text/html");
  if (!res?.ok) return null;
  const html = await res.text();
  return parseProductPage(html, url).composition ?? null;
}

interface BrandReport {
  name: string;
  status: string;
  products: number;
  kept: number;
  pagesRead: number;
  skipped: Partial<Record<SkipReason, number>>;
}

async function buildBrand(index: number): Promise<{ items: CatalogItem[]; report: BrandReport }> {
  const brand = CATALOG_BRANDS[index];
  const report: BrandReport = { name: brand.name, status: "ok", products: 0, kept: 0, pagesRead: 0, skipped: {} };
  const feed = await readFeed(brand.domain);
  if (typeof feed === "string") {
    report.status = feed;
    console.log(`✗ ${brand.name}: ${feed}`);
    return { items: [], report };
  }
  report.products = feed.length;

  const items: CatalogItem[] = [];
  const seen = new Set<string>();
  for (const product of feed) {
    let out = toCatalogItem(index, brand, product);
    if ("skip" in out && out.needsPage && report.pagesRead < MAX_PAGE_READS) {
      report.pagesRead++;
      const fromPage = await compositionFromPage(`https://${brand.domain}/products/${product.handle}`);
      out = toCatalogItem(index, brand, product, fromPage);
      await sleep(PAUSE_MS);
    }
    if ("skip" in out) {
      report.skipped[out.skip] = (report.skipped[out.skip] ?? 0) + 1;
      continue;
    }
    // Shops often list each colour as its own product; keep one per title and composition.
    const key = `${out.item.n.toLowerCase().replace(/\s*[-–|].*$/, "")}|${out.item.m}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(out.item);
  }
  report.kept = items.length;
  console.log(`✓ ${brand.name}: ${items.length} kept of ${feed.length} (${report.pagesRead} pages read)`);
  return { items, report };
}

async function main() {
  console.log(`Reading ${CATALOG_BRANDS.length} shops…`);
  // Shops in parallel, each one at a polite pace.
  const results = await Promise.all(CATALOG_BRANDS.map((_, i) => buildBrand(i)));
  const curated = curatedItems(CATALOG_BRANDS.length);
  const items = [...results.flatMap((r) => r.items), ...curated.items];
  const catalog: Catalog = {
    built: new Date().toISOString().slice(0, 10),
    brands: [...CATALOG_BRANDS, ...curated.brands],
    items,
  };

  mkdirSync("public", { recursive: true });
  writeFileSync("public/catalog.json", JSON.stringify(catalog));
  mkdirSync("reports", { recursive: true });
  writeFileSync("reports/catalog.md", summary(catalog, results.map((r) => r.report)));
  console.log(`\nWrote public/catalog.json: ${items.length} products from ${results.filter((r) => r.items.length).length} brands.`);
  console.log("Summary in reports/catalog.md.");
}

function summary(catalog: Catalog, reports: BrandReport[]): string {
  const lines = [
    "# Swap catalogue",
    "",
    `Built ${catalog.built} by \`npm run catalog\` from each brand's public product feed.`,
    "",
    "| Brand | Feed | Products | Kept | Pages read | Skipped (why) |",
    "|---|---|---:|---:|---:|---|",
    ...reports.map(
      (r) =>
        `| ${r.name} | ${r.status} | ${r.products} | ${r.kept} | ${r.pagesRead} | ${Object.entries(r.skipped)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ")} |`,
    ),
    "",
    "## Products by garment type and fit",
    "",
    "| Type | Women | Men | Unisex | Median fibre score |",
    "|---|---:|---:|---:|---:|",
  ];
  for (const c of CATEGORIES) {
    const of = catalog.items.filter((i) => i.c === c.id);
    const count = (f: string) => of.filter((i) => i.f === f).length;
    const scores = of.map((i) => i.s).sort((a, b) => a - b);
    const median = scores.length ? scores[Math.floor(scores.length / 2)] : "–";
    lines.push(`| ${c.label} | ${count("women")} | ${count("men")} | ${count("unisex")} | ${median} |`);
  }
  return `${lines.join("\n")}\n`;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
