/**
 * Hand-picked lower-impact alternatives, one or two per garment type.
 *
 * Rules for adding an item:
 *  - the composition is copied from the brand's (or retailer's) own product page,
 *  - the brand is rated "Good" or "Great" by Good On You, or has an equivalent independent rating,
 *  - the link goes to a real product page that was checked on `checked`,
 *  - `fit` says who it's cut for, so a women's blouse never gets a men's shirt as its swap.
 *
 * Items are scored with the same engine as the user's item, so a pick is only shown
 * when its fibre score beats the item being checked. Products sell out and links break:
 * re-check this list every few months.
 */

export type Category = "tee" | "jeans" | "trousers" | "sweater" | "hoodie" | "shirt" | "dress" | "jacket" | "activewear";

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "tee", label: "T-shirt or top" },
  { id: "jeans", label: "Jeans" },
  { id: "trousers", label: "Trousers or sweatpants" },
  { id: "sweater", label: "Sweater or knit" },
  { id: "hoodie", label: "Hoodie or fleece" },
  { id: "shirt", label: "Shirt or blouse" },
  { id: "dress", label: "Dress or skirt" },
  { id: "jacket", label: "Jacket or coat" },
  { id: "activewear", label: "Leggings or sportswear" },
];

/** Who a piece is cut for. "unisex" picks are offered to everyone. */
export type Fit = "women" | "men" | "unisex";

export interface Alternative {
  id: string;
  category: Category;
  fit: Fit;
  /** Style words used to match the piece being checked, e.g. "blouse", "broderie". */
  tags?: string[];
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
    fit: "men",
    tags: ["tee", "t-shirt", "crew neck"],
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
    fit: "men",
    tags: ["tee", "t-shirt"],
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
    fit: "men",
    tags: ["straight", "regular"],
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
    fit: "men",
    tags: ["regular", "straight"],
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
    fit: "men",
    tags: ["knit", "sweater", "jumper"],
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
    fit: "unisex",
    tags: ["hoodie", "sweatshirt"],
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
    fit: "men",
    tags: ["fleece", "zip"],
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
    fit: "men",
    tags: ["shirt", "button", "linen"],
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
    fit: "women",
    tags: ["dress", "woven"],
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
    fit: "women",
    tags: ["rain", "jacket", "shell"],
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
    fit: "women",
    tags: ["leggings", "tights"],
    name: "Women's Maipo 7/8 Tights",
    brand: "Patagonia",
    composition: "81% recycled nylon, 19% elastane",
    url: "https://eu.patagonia.com/gb/en/product/womens-maipo-7-8-tights/24845.html",
    rating: goy("Good", "patagonia"),
    note: "Nylon made from recycled fishing nets.",
    checked: "Oct 2026",
  },

  // Women's picks, added Dec 2026 so women's pieces get women's swaps.
  {
    id: "people-tree-ariana",
    category: "shirt",
    fit: "women",
    tags: ["blouse", "top", "broderie", "embroidered", "eyelet", "puff sleeve", "collar"],
    name: "Ariana Broderie Top",
    brand: "People Tree",
    composition: "100% organic cotton",
    url: "https://www.projectcece.com/catalog/product/6889755/top-ariana-broiderie/",
    rating: goy("Great", "people-tree"),
    note: "Broderie anglaise blouse with puffed sleeves. Fair Trade, made by People Tree's producer groups.",
    checked: "Dec 2026",
  },
  {
    id: "armedangels-aurelaa",
    category: "shirt",
    fit: "women",
    tags: ["blouse", "shirt", "collar", "button", "long sleeve"],
    name: "Aurelaa Blouse",
    brand: "Armedangels",
    composition: "100% organic cotton",
    url: "https://armedangels.com/eu-en/women/produkte/aurelaa-airflow-119178",
    rating: goy("Great", "armedangels"),
    checked: "Dec 2026",
  },
  {
    id: "armedangels-idaara",
    category: "tee",
    fit: "women",
    tags: ["tee", "t-shirt", "top", "crew neck"],
    name: "Idaara T-shirt",
    brand: "Armedangels",
    composition: "100% organic cotton",
    url: "https://armedangels.com/at-en/women/produkte/idaara-black-20606",
    rating: goy("Great", "armedangels"),
    checked: "Dec 2026",
  },
  {
    id: "patagonia-p6-womens",
    category: "tee",
    fit: "women",
    tags: ["tee", "t-shirt", "top", "logo"],
    name: "Women's P-6 Logo Responsibili-Tee",
    brand: "Patagonia",
    composition: "50% recycled cotton, 50% recycled polyester",
    url: "https://www.patagonia.com/product/37567.html",
    rating: goy("Good", "patagonia"),
    checked: "Dec 2026",
  },
  {
    id: "mud-cropped-mimi",
    category: "jeans",
    fit: "women",
    tags: ["mom", "straight", "high waist", "cropped"],
    name: "Cropped Mimi, Sun Stone",
    brand: "MUD Jeans",
    composition: "60% organic cotton, 40% recycled cotton",
    url: "https://mudjeans.eu/products/cropped-mimi-sun-stone",
    rating: goy("Great", "mud-jeans"),
    note: "Non-stretch denim, 40% of it from old jeans.",
    checked: "Dec 2026",
  },
  {
    id: "armedangels-mejaa",
    category: "sweater",
    fit: "women",
    tags: ["knit", "sweater", "jumper", "cropped", "fitted"],
    name: "Mejaa Knit Sweater",
    brand: "Armedangels",
    composition: "55% organic wool, 45% organic cotton",
    url: "https://www.armedangels.com/de-en/sale/produkte/mejaa-steel-melange-112034",
    rating: goy("Great", "armedangels"),
    checked: "Dec 2026",
  },
  {
    id: "patagonia-torrentshell-mens",
    category: "jacket",
    fit: "men",
    tags: ["rain", "jacket", "shell"],
    name: "Men's Torrentshell 3L Rain Jacket",
    brand: "Patagonia",
    composition: "100% recycled nylon",
    url: "https://eu.patagonia.com/gb/en/product/mens-torrentshell-3-layer-rain-jacket/85241.html",
    rating: goy("Good", "patagonia"),
    note: "Composition is for the outer fabric; the waterproof membrane is listed separately.",
    checked: "Dec 2026",
  },
  {
    id: "armedangels-paraa",
    category: "trousers",
    fit: "women",
    tags: ["cargo", "trousers", "pants", "relaxed", "pockets"],
    name: "Paraa Cargo Pants",
    brand: "Armedangels",
    composition: "100% organic cotton",
    url: "https://armedangels.com/at-en/sale/produkte/paraa-black-68411",
    rating: goy("Great", "armedangels"),
    note: "Relaxed cargo trousers with side pockets.",
    checked: "Dec 2026",
  },
  {
    id: "armedangels-aaike",
    category: "trousers",
    fit: "women",
    tags: ["sweatpants", "joggers", "trousers", "pants", "college", "track"],
    name: "Aaike Heavyweight Sweatpants",
    brand: "Armedangels",
    composition: "50% organic cotton, 50% recycled cotton",
    url: "https://www.armedangels.com/ch-en/women/produkte/aaike-iconic-capsule-black-86469",
    rating: goy("Great", "armedangels"),
    checked: "Dec 2026",
  },
  {
    id: "armedangels-aathan",
    category: "trousers",
    fit: "men",
    tags: ["chino", "trousers", "pants"],
    name: "Aathan Chino Pants",
    brand: "Armedangels",
    composition: "98% organic cotton, 2% elastane",
    url: "https://armedangels.com/be-en/men/produkte/aathan-black-99475",
    rating: goy("Great", "armedangels"),
    checked: "Dec 2026",
  },
];
