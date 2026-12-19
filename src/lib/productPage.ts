import { BRANDS } from "../data/brands.js";
import type { Category, Fit } from "../data/alternatives.js";
import { guessCategory, guessCategoryFromUrl, guessFit } from "./alternatives.js";
import { extractComposition } from "./extractComposition.js";
import { matchMaterial } from "./parseComposition.js";
import { stemWords } from "./styleWords.js";

export interface ProductInfo {
  url: string;
  name?: string;
  brandName?: string;
  /** Absolute URL of the main product photo, when the page names one. */
  image?: string;
  /** Set when the brand is one of the brands in brands.ts. */
  brandId?: string;
  composition?: string;
  /** Where the composition was found, so the UI can say how sure it is. */
  compositionSource?: "structured-data" | "page-text" | "page-data";
  category?: Category;
  /** Who it's cut for, when the link, name or page says so. */
  fit?: Fit;
}

/** Hostname fragments for the brands we have transparency data for. */
const BRAND_HOSTS: Record<string, string> = {
  "zara.com": "zara",
  "hm.com": "hm",
  "uniqlo.com": "uniqlo",
  "shein.com": "shein",
  "nike.com": "nike",
  "adidas.": "adidas",
  "patagonia.com": "patagonia",
  "levi.com": "levis",
  "levis.com": "levis",
  "mango.com": "mango",
  "gap.com": "gap",
  "gap.eu": "gap",
  "primark.com": "primark",
};

export function brandFromUrl(url: string): string | undefined {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return undefined;
  }
  for (const [fragment, id] of Object.entries(BRAND_HOSTS)) {
    if (fragment.endsWith(".") ? host.includes(`${fragment}`) : host === fragment || host.endsWith(`.${fragment}`)) {
      return id;
    }
  }
  return undefined;
}

function brandFromName(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const n = name.trim().toLowerCase().replace(/[^a-z&]/g, "");
  return BRANDS.find((b) => b.name.toLowerCase().replace(/[^a-z&]/g, "") === n)?.id;
}

/** Parse a product page's HTML into the bits Fabric Check needs. Pure, so it's easy to test. */
export function parseProductPage(html: string, url: string): ProductInfo {
  const product = findJsonLdProduct(html);
  const name = cleanText(asString(product?.name) ?? metaContent(html, "og:title") ?? titleTag(html));
  const brandName = cleanText(brandOf(product?.brand) ?? metaContent(html, "og:site_name"));
  const brandId = brandFromUrl(url) ?? brandFromName(brandName);

  const image = absoluteImage(imageOf(product?.image) ?? metaContent(html, "og:image") ?? metaContent(html, "twitter:image"), url);
  const info: ProductInfo = { url, name, brandName, brandId, ...(image ? { image } : {}) };
  const category = (name ? guessCategory(name) ?? guessCategory(stemWords(name)) : null) ?? guessCategoryFromUrl(url);
  if (category) info.category = category;
  const fit = guessFit(url, `${name ?? ""} ${name ? stemWords(name) : ""}`, statedGender(product));
  if (fit) info.fit = fit;

  // 1. Structured data: a "Composition" property (Zara and others list it per garment part),
  //    schema.org Product.material, then the description.
  const fromProperties = compositionFromProperties(product);
  if (fromProperties) return { ...info, composition: fromProperties, compositionSource: "structured-data" };
  const material = product?.material;
  const materialText = Array.isArray(material) ? material.map(asString).filter(Boolean).join(", ") : asString(material);
  const fromStructured =
    (materialText && (extractComposition(materialText) ?? bareMaterial(materialText))) ||
    extractComposition(asString(product?.description) ?? "");
  if (fromStructured) return { ...info, composition: fromStructured, compositionSource: "structured-data" };

  // 2. Visible page text.
  const fromText = extractComposition(htmlToText(html));
  if (fromText) return { ...info, composition: fromText, compositionSource: "page-text" };

  // 3. Data embedded in scripts (many stores render product details from JSON).
  const fromData = extractComposition(scriptText(html));
  if (fromData) return { ...info, composition: fromData, compositionSource: "page-data" };

  return info;
}

// --- helpers ---------------------------------------------------------------

const PART_NAMES: [RegExp, string][] = [
  [/^(outer\s*)?shell$|^outer$|^main$|^body$|^exterior$/i, "Shell"],
  [/^lining$/i, "Lining"],
  [/^(padding|filling|wadding)$/i, "Filling"],
];

/**
 * schema.org additionalProperty entries like
 * { propertyID: "Composition", name: "OUTER SHELL", value: "66% polyester, 26% acrylic, 8% wool" },
 * on the product or its first variant. Several parts become "Shell: …. Lining: …".
 */
function compositionFromProperties(product: JsonNode | undefined): string | null {
  if (!product) return null;
  const variants = Array.isArray(product.hasVariant) ? (product.hasVariant as JsonNode[]) : [];
  for (const node of [product, ...variants.slice(0, 1)]) {
    const props = Array.isArray(node.additionalProperty) ? (node.additionalProperty as JsonNode[]) : [];
    const parts = props
      .filter((p) => /composition|material/i.test(`${asStringField(p.propertyID) ?? ""} ${asStringField(p.name) ?? ""}`))
      .map((p) => ({ name: asStringField(p.name)?.trim() ?? "", value: asStringField(p.value)?.trim() ?? "" }))
      .filter((p) => extractComposition(p.value));
    if (parts.length === 0) continue;
    if (parts.length === 1) return extractComposition(parts[0].value);
    return parts
      .map(({ name, value }) => {
        const label = PART_NAMES.find(([re]) => re.test(name))?.[1] ?? (name ? name[0].toUpperCase() + name.slice(1).toLowerCase() : "");
        return label ? `${label}: ${value}` : value;
      })
      .join(". ");
  }
  return null;
}

type JsonNode = Record<string, unknown>;

function findJsonLdProduct(html: string): JsonNode | undefined {
  const blocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, body] of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(body.trim());
    } catch {
      continue;
    }
    const found = walk(data).find((node) => {
      const type = node["@type"];
      const types = Array.isArray(type) ? type : [type];
      return types.some((t) => t === "Product" || t === "ProductGroup");
    });
    if (found) return found;
  }
  return undefined;
}

/** schema.org lets a product name its audience, e.g. audience.suggestedGender "female". */
function statedGender(product: JsonNode | undefined): string {
  if (!product) return "";
  const audience = product.audience as JsonNode | undefined;
  return [asString(audience?.suggestedGender), asString(product.gender), asString(audience?.audienceType)]
    .filter(Boolean)
    .join(" ");
}

function walk(value: unknown): JsonNode[] {
  if (Array.isArray(value)) return value.flatMap(walk);
  if (value && typeof value === "object") {
    const node = value as JsonNode;
    return [node, ...walk(node["@graph"])];
  }
  return [];
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as JsonNode).name === "string") {
    return (value as JsonNode).name as string;
  }
  return undefined;
}

/** schema.org image can be a string, an ImageObject, or a list of either. */
function imageOf(value: unknown): string | undefined {
  if (Array.isArray(value)) return imageOf(value[0]);
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const node = value as JsonNode;
    return asStringField(node.contentUrl) ?? asStringField(node.url);
  }
  return undefined;
}

function asStringField(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** Resolve relative and protocol-relative image URLs; only keep http(s). */
export function absoluteImage(src: string | undefined, pageUrl: string): string | undefined {
  if (!src?.trim()) return undefined;
  try {
    const resolved = new URL(src.trim(), pageUrl);
    return resolved.protocol === "https:" || resolved.protocol === "http:" ? resolved.toString() : undefined;
  } catch {
    return undefined;
  }
}

function brandOf(value: unknown): string | undefined {
  if (Array.isArray(value)) return brandOf(value[0]);
  return asString(value);
}

/** A material field like "Cotton" with no percentage means the whole item. */
function bareMaterial(text: string): string | null {
  if (/\d/.test(text)) return null;
  const material = matchMaterial(text);
  return material && text.split(/[,/&]| and /).length === 1 ? `100% ${text.trim().toLowerCase()}` : null;
}

function metaContent(html: string, property: string): string | undefined {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${property}["']`,
    "i",
  );
  const m = html.match(re);
  return m ? decodeEntities(m[1] ?? m[2]) : undefined;
}

function titleTag(html: string): string | undefined {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeEntities(m[1]) : undefined;
}

function cleanText(text: string | undefined): string | undefined {
  const t = text?.replace(/\s+/g, " ").trim();
  return t || undefined;
}

export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|dd|dt|tr|h[1-6]|section)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  );
}

function scriptText(html: string): string {
  const bodies = [...html.matchAll(/<script\b(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  return bodies
    .join("\n")
    .replace(/\\u0025/gi, "%")
    .replace(/\\u002f/gi, "/")
    .replace(/\\n|\\r/g, "\n")
    .replace(/[{}[\]"]/g, "\n");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&percnt;/g, "%")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}
