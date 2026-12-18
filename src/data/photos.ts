/**
 * Real photos for the cover and the fibre cards, all from Unsplash under the
 * Unsplash License (free to use, no permission needed). Credits are shown in
 * the footer anyway. Images load from Unsplash's image CDN at the size needed.
 */
export interface Photo {
  /** The part after "photo-" in the images.unsplash.com URL. */
  id: string;
  /** Unsplash username of the photographer. */
  by: string;
  alt: string;
}

export const COVER_PHOTO: Photo = {
  id: "1779912217721-a3cc453ae9d6",
  by: "davidbvnjo",
  alt: "A model with a platinum crop in a black satin look, in profile",
};

const P = {
  tees: { id: "1523381294911-8d3cead13475", by: "henmankk", alt: "Green cotton T-shirts on wooden hangers" },
  folded: { id: "1640747669771-b82a6e40f534", by: "moonstariousproject", alt: "A stack of folded cotton clothes" },
  denim: { id: "1631112230741-446762ee05ac", by: "dylanhendricks", alt: "Close-up of blue denim twill" },
  linenWhite: { id: "1713881587420-113c1c43e28a", by: "tonnnyj", alt: "A white linen shirt on a hanger" },
  linenGrey: { id: "1693443688057-85f57b872a3c", by: "tonnnyj", alt: "A grey linen shirt on a hanger" },
  coarse: { id: "1783331399037-a3bbab2530ea", by: "awesome", alt: "Close-up of a coarse natural weave" },
  knit: { id: "1602706294170-1fed8eecd9f9", by: "olhakozachenko", alt: "Folded wool knits" },
  sweaters: { id: "1641642231157-0849081598a2", by: "allthestories", alt: "Soft sweaters stacked on a chair" },
  cable: { id: "1643015862949-5c8d15a4242e", by: "rutaurban", alt: "A pile of cable-knit sweaters" },
  silk: { id: "1606259458027-54d2a728b6ab", by: "susan_wilkinson", alt: "Draped ivory silk" },
  satin: { id: "1619043599439-9b750b7b2623", by: "susan_wilkinson", alt: "Soft folds of blush satin" },
  ivory: { id: "1619043518800-7f14be467dca", by: "susan_wilkinson", alt: "Soft folds of ivory satin" },
  navy: { id: "1706192049174-e5a72dd5c8b6", by: "lensyfoxography", alt: "Folds of navy synthetic fabric" },
  puffer: { id: "1706765779494-2705542ebe74", by: "cgxlmedia", alt: "A puffer jacket in a shop window" },
  stretch: { id: "1595909315417-2edd382a56dc", by: "ecees", alt: "A stretch sports bra laid flat with trainers" },
  leather: { id: "1727518154538-59e7dc479f8f", by: "anevans", alt: "A black faux-leather jacket" },
} satisfies Record<string, Photo>;

/**
 * One photo per fibre id in data/materials.ts. Related fibres share a photo.
 * Fibre photos show only fabric and clothes, never people.
 */
export const FIBRE_PHOTOS: Record<string, Photo> = {
  cotton: P.tees,
  "organic-cotton": P.folded,
  "recycled-cotton": P.denim,
  linen: P.linenWhite,
  "organic-linen": P.linenGrey,
  ramie: P.linenGrey,
  hemp: P.coarse,
  "organic-hemp": P.coarse,
  wool: P.knit,
  "recycled-wool": P.knit,
  cashmere: P.sweaters,
  acrylic: P.cable,
  silk: P.silk,
  viscose: P.satin,
  "bamboo-viscose": P.satin,
  ecovero: P.satin,
  modal: P.satin,
  cupro: P.satin,
  lyocell: P.ivory,
  polyester: P.navy,
  "recycled-polyester": P.navy,
  nylon: P.puffer,
  "recycled-nylon": P.puffer,
  elastane: P.stretch,
  polyurethane: P.leather,
};

/** Every distinct photo used, for the credits line. */
export const ALL_PHOTOS: Photo[] = [COVER_PHOTO, ...Object.values(P)];

export function photoUrl(photo: Photo, width: number, height?: number): string {
  const size = height ? `&h=${height}&fit=crop` : "";
  return `https://images.unsplash.com/photo-${photo.id}?w=${width}${size}&q=75&auto=format`;
}

export function photoFor(materialId: string | undefined): Photo | undefined {
  return materialId ? FIBRE_PHOTOS[materialId] : undefined;
}
