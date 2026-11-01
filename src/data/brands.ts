/**
 * Brand data.
 *
 * Transparency: Fashion Transparency Index 2023 by Fashion Revolution, the most recent
 * full edition covering both human-rights and environmental disclosure (the 2024 and 2025
 * editions were climate-only specials). Brands are scored out of 250 points.
 * Data licence: CC BY-NC 4.0 — fine for a non-commercial portfolio with attribution.
 * Per-brand scores were read from the Business & Human Rights Resource Centre company pages.
 *
 * Good On You: their overall rating label, shown for context and linked to their directory.
 * It is NOT used in the score, because ratings change often and the data belongs to them.
 * Only labels confirmed from Good On You's own pages are filled in; others link out.
 *
 * Note that transparency measures disclosure, not good practice: a brand can disclose a lot
 * about a harmful business model. That is why it only carries 30% of the combined score.
 */

export type GoodOnYouLabel = "Great" | "Good" | "It's a start" | "Not good enough" | "We avoid";

export interface Brand {
  id: string;
  name: string;
  owner?: string;
  /** Fashion Transparency Index 2023 points, out of 250. */
  fti2023: number;
  ftiSource: string;
  goodOnYou?: { label: GoodOnYouLabel; ratedOn: string };
  goodOnYouUrl: string;
}

export const FTI_MAX_POINTS = 250;

const bhrrc = (slug: string) => `https://www.business-humanrights.org/en/companies/${slug}/`;
const goy = (slug: string) => `https://directory.goodonyou.eco/brand/${slug}`;

export const BRANDS: Brand[] = [
  {
    id: "hm",
    name: "H&M",
    owner: "H&M Group",
    fti2023: 177.8,
    ftiSource: bhrrc("hennes-mauritz-hm"),
    goodOnYou: { label: "Not good enough", ratedOn: "2025" },
    goodOnYouUrl: goy("hm"),
  },
  {
    id: "levis",
    name: "Levi's",
    owner: "Levi Strauss & Co.",
    fti2023: 151,
    ftiSource: bhrrc("levi-strauss"),
    goodOnYouUrl: goy("levis"),
  },
  {
    id: "adidas",
    name: "Adidas",
    fti2023: 140,
    ftiSource: bhrrc("adidas"),
    goodOnYou: { label: "Not good enough", ratedOn: "2025" },
    goodOnYouUrl: goy("adidas"),
  },
  {
    id: "nike",
    name: "Nike",
    fti2023: 124.8,
    ftiSource: bhrrc("nike"),
    goodOnYouUrl: goy("nike"),
  },
  {
    id: "zara",
    name: "Zara",
    owner: "Inditex (group-level score)",
    fti2023: 124.5,
    ftiSource: bhrrc("bershka-inditex"),
    goodOnYou: { label: "It's a start", ratedOn: "Dec 2024" },
    goodOnYouUrl: goy("zara"),
  },
  {
    id: "uniqlo",
    name: "Uniqlo",
    owner: "Fast Retailing",
    fti2023: 124.5,
    ftiSource: bhrrc("uniqlo-part-of-fast-retailing"),
    goodOnYou: { label: "It's a start", ratedOn: "2025" },
    goodOnYouUrl: goy("uniqlo"),
  },
  {
    id: "mango",
    name: "Mango",
    fti2023: 122,
    ftiSource: bhrrc("mango"),
    goodOnYouUrl: goy("mango"),
  },
  {
    id: "gap",
    name: "Gap",
    owner: "Gap Inc.",
    fti2023: 120.3,
    ftiSource: "https://business-humanrights.org/en/gap",
    goodOnYouUrl: goy("gap"),
  },
  {
    id: "patagonia",
    name: "Patagonia",
    fti2023: 99.5,
    ftiSource: bhrrc("patagonia"),
    goodOnYou: { label: "Good", ratedOn: "Mar 2023" },
    goodOnYouUrl: goy("patagonia"),
  },
  {
    id: "primark",
    name: "Primark",
    owner: "Associated British Foods",
    fti2023: 99.3,
    ftiSource: bhrrc("primark-part-of-associated-british-foods"),
    goodOnYouUrl: goy("primark"),
  },
  {
    id: "shein",
    name: "Shein",
    fti2023: 16.5,
    ftiSource: bhrrc("shein"),
    goodOnYou: { label: "We avoid", ratedOn: "Feb 2025" },
    goodOnYouUrl: goy("shein"),
  },
];

export const BRAND_BY_ID: Record<string, Brand> = Object.fromEntries(BRANDS.map((b) => [b.id, b]));

/** Transparency as a 0–100 percentage of the 250 available points. */
export function transparencyPercent(brand: Brand): number {
  return Math.round((brand.fti2023 / FTI_MAX_POINTS) * 1000) / 10;
}
