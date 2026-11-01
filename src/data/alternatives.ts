/**
 * Hand-picked lower-impact alternatives, one or two per garment type.
 *
 * Rules for adding an item:
 *  - the composition is copied from the brand's (or retailer's) own product page,
 *  - the brand is rated "Good" or "Great" by Good On You, or has an equivalent independent rating,
 *  - the link goes to a real product page that was checked on `checked`.
 *
 * Items are scored with the same engine as the user's item, so a pick is only shown
 * when its fibre score beats the item being checked. Products sell out and links break:
 * re-check this list every few months.
 */

export type Category = "tee" | "jeans" | "sweater" | "hoodie" | "shirt" | "dress" | "jacket" | "activewear";

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "tee", label: "T-shirt or top" },
  { id: "jeans", label: "Jeans" },
  { id: "sweater", label: "Sweater or knit" },
  { id: "hoodie", label: "Hoodie or fleece" },
  { id: "shirt", label: "Shirt or blouse" },
  { id: "dress", label: "Dress or skirt" },
  { id: "jacket", label: "Jacket or coat" },
  { id: "activewear", label: "Leggings or sportswear" },
];

export interface Alternative {
  id: string;
  category: Category;
  name: string;
  brand: string;
  composition: string;
  url: string;
  /**
   * Product photo URL. Optional: when it's missing, the deployed site looks it up
   * from the product page through /api/product, and shows a fabric swatch meanwhile.
   */
  image?: string;
  /** Who rates the brand, and how. Shown next to the pick. */
  rating: { label: string; by: string; url: string };
  note?: string;
  checked: string;
}

const goy = (label: string, slug: string) => ({
  label,
  by: "Good On You",
  url: `https://directory.goodonyou.eco/brand/${slug}`,
});

const PURE_WASTE_RATING = {
  label: "6/7 for environment",
  by: "Dobre Zakupy",
  url: "https://dobrezakupy.ekonsument.pl/en/marka/671/pure_waste",
};

export const ALTERNATIVES: Alternative[] = [
  {
    id: "pure-waste-tee",
    category: "tee",
    name: "Standard SJ190 T-Shirt",
    brand: "Pure Waste",
    composition: "60% recycled cotton, 40% recycled polyester",
    url: "https://purewaste.com/product/mens-t-shirt/",
    rating: PURE_WASTE_RATING,
    note: "Finnish brand making everything from recycled fibres.",
    checked: "Oct 2026",
  },
  {
    id: "armedangels-jaames",
    category: "tee",
    name: "Jaames T-shirt",
    brand: "Armedangels",
    composition: "100% organic cotton",
    url: "https://armedangels.com/eu-en/produkte/jaames-black-70960",
    rating: goy("Great", "armedangels"),
    checked: "Oct 2026",
  },
  {
    id: "mud-regular-dunn",
    category: "jeans",
    name: "Regular Dunn, True Indigo",
    brand: "MUD Jeans",
    composition: "60% organic cotton, 40% recycled cotton",
    url: "https://www.projectcece.com/catalog/product/13066/regular-dunn-true-indigo",
    rating: goy("Great", "mud-jeans"),
    note: "Non-stretch denim. MUD also leases jeans and takes old ones back.",
    checked: "Oct 2026",
  },
  {
    id: "nudie-gritty-jackson",
    category: "jeans",
    name: "Gritty Jackson, Indigo Nights",
    brand: "Nudie Jeans",
    composition: "100% organic cotton",
    url: "https://nudiejeans.com/product/gritty-jackson-indigo-nights",
    rating: goy("Great", "nudie-jeans"),
    note: "Comes with free repairs for life at Nudie repair shops.",
    checked: "Oct 2026",
  },
  {
    id: "armedangels-kiaano",
    category: "sweater",
    name: "Kiaano Tweed Knit Sweater",
    brand: "Armedangels",
    composition: "65% organic cotton, 35% recycled wool",
    url: "https://www.armedangels.com/en-us/products/kiaano-tweed-knit-sweater-sandstone-tweed",
    rating: goy("Great", "armedangels"),
    checked: "Oct 2026",
  },
  {
    id: "pure-waste-hoodie",
    category: "hoodie",
    name: "Standard FB280 Hoodie",
    brand: "Pure Waste",
    composition: "60% recycled cotton, 40% recycled polyester",
    url: "https://purewaste.com/product/hoodie/",
    rating: PURE_WASTE_RATING,
    checked: "Oct 2026",
  },
  {
    id: "patagonia-better-sweater",
    category: "hoodie",
    name: "Men's Better Sweater Fleece Jacket",
    brand: "Patagonia",
    composition: "100% recycled polyester",
    url: "https://eu.patagonia.com/gb/en/product/mens-better-sweater-fleece-jacket/25528.html",
    rating: goy("Good", "patagonia"),
    checked: "Oct 2026",
  },
  {
    id: "armedangels-vaaleronimus",
    category: "shirt",
    name: "Vaaleronimus Lino Shirt",
    brand: "Armedangels",
    composition: "65% LENZING ECOVERO viscose, 35% linen",
    url: "https://www.armedangels.com/en-us/products/vaaleronimus-lino-shirt-tinted-navy",
    rating: goy("Great", "armedangels"),
    checked: "Oct 2026",
  },
  {
    id: "armedangels-sedisaa",
    category: "dress",
    name: "Sedisaa Woven Dress",
    brand: "Armedangels",
    composition: "73% lyocell, 27% LENZING ECOVERO viscose",
    url: "https://www.armedangels.com/en-wo/products/sedisaa-black",
    rating: goy("Great", "armedangels"),
    checked: "Oct 2026",
  },
  {
    id: "patagonia-torrentshell",
    category: "jacket",
    name: "Women's Torrentshell 3L Rain Jacket",
    brand: "Patagonia",
    composition: "100% recycled nylon",
    url: "https://eu.patagonia.com/gb/en/product/womens-torrentshell-3-layer-rain-jacket/85246.html",
    rating: goy("Good", "patagonia"),
    note: "Composition is for the outer fabric; the waterproof membrane is listed separately.",
    checked: "Oct 2026",
  },
  {
    id: "patagonia-maipo",
    category: "activewear",
    name: "Women's Maipo 7/8 Tights",
    brand: "Patagonia",
    composition: "81% recycled nylon, 19% elastane",
    url: "https://eu.patagonia.com/gb/en/product/womens-maipo-7-8-tights/24845.html",
    rating: goy("Good", "patagonia"),
    note: "Nylon made from recycled fishing nets.",
    checked: "Oct 2026",
  },
];
