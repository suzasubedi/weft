import type { Category } from "../data/alternatives";
import type { FibreKind, Material } from "../data/materials";

/**
 * Picks how a fabric swatch should look when there's no product photo:
 * a weave pattern from the dominant fibre, and a colour that stays the same
 * for the same item so the page doesn't flicker between renders.
 */

export type Weave = "jersey" | "twill" | "plain" | "knit" | "satin" | "drape" | "fleece";

export interface SwatchColour {
  bg: string;
  fg: string;
}

export const SWATCH_COLOURS: readonly SwatchColour[] = [
  { bg: "#f2c12e", fg: "#1a1a1a" }, // saffron
  { bg: "#2f4bd8", fg: "#f4f1ff" }, // cobalt
  { bg: "#e4572e", fg: "#1a0d08" }, // tomato
  { bg: "#9fb8a0", fg: "#14211a" }, // sage
  { bg: "#c9b6e4", fg: "#1c1430" }, // lilac
  { bg: "#1b1b1b", fg: "#f2f2f2" }, // black
  { bg: "#e9e4dc", fg: "#232323" }, // undyed
  { bg: "#f08fb0", fg: "#2a0d18" }, // rose
];

const DENIM: SwatchColour = { bg: "#2c4a7c", fg: "#c9d6ee" };

export function weaveFor(material: Material | undefined, category?: Category | ""): Weave {
  if (category === "jeans") return "twill";
  if (category === "hoodie" && material?.kind === "synthetic") return "fleece";
  if (category === "sweater") return "knit";
  if (!material) return "jersey";
  const byId: Record<string, Weave> = {
    linen: "plain",
    "organic-linen": "plain",
    hemp: "plain",
    "organic-hemp": "plain",
    ramie: "plain",
    wool: "knit",
    "recycled-wool": "knit",
    cashmere: "knit",
    acrylic: "knit",
    silk: "satin",
    cupro: "satin",
    polyurethane: "satin",
  };
  if (byId[material.id]) return byId[material.id];
  const byKind: Record<FibreKind, Weave> = {
    plant: "jersey",
    cellulosic: "drape",
    synthetic: "satin",
    animal: "knit",
  };
  return byKind[material.kind];
}

function hashOf(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return hash;
}

export function colourFor(key: string, category?: Category | ""): SwatchColour {
  if (category === "jeans") return DENIM;
  return SWATCH_COLOURS[hashOf(key) % SWATCH_COLOURS.length];
}

/** Paper-like studio backdrops, chosen so they never match the garment colour. */
const BACKDROPS = ["#f3efe6", "#ffd21f", "#dfe7f0", "#f6d9cf", "#e3ecd9", "#ece4f5"];

export function backdropFor(key: string, garment: SwatchColour): string {
  const start = (hashOf(key) >>> 3) % BACKDROPS.length;
  for (let i = 0; i < BACKDROPS.length; i++) {
    const candidate = BACKDROPS[(start + i) % BACKDROPS.length];
    if (candidate.toLowerCase() !== garment.bg.toLowerCase() && !(garment.bg === "#f2c12e" && candidate === "#ffd21f")) {
      return candidate;
    }
  }
  return BACKDROPS[0];
}
