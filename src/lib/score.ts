import { BRANDS, transparencyPercent, type Brand } from "../data/brands.js";
import type { FibreShare } from "./parseComposition.js";

/**
 * The brand nudges the fibre score; it can't outweigh it. Each point of supply-chain
 * transparency above or below the average indexed brand moves the score by BRAND_RATE,
 * capped at ±BRAND_CAP. Transparency measures how much a brand discloses, not how well it
 * behaves, so it is kept small. Documented on the Methodology page.
 */
export const BRAND_RATE = 0.3;
export const BRAND_CAP = 7;

/** Average transparency of the brands in the index, the point where a brand adds nothing. */
export const AVERAGE_TRANSPARENCY =
  Math.round((BRANDS.reduce((sum, b) => sum + transparencyPercent(b), 0) / BRANDS.length) * 10) / 10;

/** Points a brand adds (+) or takes off (−). */
export function brandNudge(transparency: number): number {
  return Math.max(-BRAND_CAP, Math.min(BRAND_CAP, Math.round(BRAND_RATE * (transparency - AVERAGE_TRANSPARENCY))));
}

/** Points taken off when a garment mixes synthetic and non-synthetic fibres. */
export const BLEND_PENALTY = 5;
/** A fibre has to make up at least this share before it counts as part of a blend. */
export const BLEND_THRESHOLD = 5;

export type Grade = "A" | "B" | "C" | "D" | "E";

export const GRADE_BANDS: { grade: Grade; min: number; label: string }[] = [
  { grade: "A", min: 80, label: "Low impact" },
  { grade: "B", min: 65, label: "Better than most" },
  { grade: "C", min: 50, label: "Mixed" },
  { grade: "D", min: 35, label: "High impact" },
  { grade: "E", min: 0, label: "Very high impact" },
];

export function gradeFor(score: number): Grade {
  return GRADE_BANDS.find((band) => score >= band.min)!.grade;
}

export interface ScoreResult {
  /** Weighted fibre score after any blend penalty, 0–100. */
  materialScore: number;
  /** Brand transparency, 0–100, or null when no brand is picked. */
  brandScore: number | null;
  /** Points the brand added or took off (0 without a brand). */
  brandNudge: number;
  /** The headline number. */
  total: number;
  grade: Grade;
  blendPenalty: number;
  /** Share of the garment made from synthetic (plastic) fibres. */
  syntheticShare: number;
  /** The largest fibre (at least 10%) that pulls the score down most, if any. */
  biggestConcern: FibreShare | null;
}

export function scoreItem(fibres: FibreShare[], brand?: Brand | null): ScoreResult | null {
  if (fibres.length === 0) return null;

  const weighted = fibres.reduce((sum, f) => sum + f.material.score * f.percent, 0) / 100;

  const syntheticShare = sum(fibres.filter((f) => f.material.kind === "synthetic").map((f) => f.percent));
  const nonSyntheticShare = 100 - syntheticShare;
  const isBlend = syntheticShare >= BLEND_THRESHOLD && nonSyntheticShare >= BLEND_THRESHOLD;
  const blendPenalty = isBlend ? BLEND_PENALTY : 0;

  const materialScore = clamp(round(weighted - blendPenalty));
  const brandScore = brand ? transparencyPercent(brand) : null;
  const nudge = brandScore === null ? 0 : brandNudge(brandScore);
  const total = clamp(materialScore + nudge);

  // "Drag" = how far below the midpoint a fibre scores, times how much of the garment it is.
  const drag = (f: FibreShare) => (50 - f.material.score) * f.percent;
  const biggestConcern =
    fibres
      .filter((f) => f.percent >= 10 && f.material.score < 50)
      .sort((a, b) => drag(b) - drag(a))[0] ?? null;

  return {
    materialScore,
    brandScore,
    brandNudge: nudge,
    total,
    grade: gradeFor(total),
    blendPenalty,
    syntheticShare: round(syntheticShare),
    biggestConcern,
  };
}

function sum(values: number[]) {
  return values.reduce((a, b) => a + b, 0);
}
function round(n: number) {
  return Math.round(n);
}
function clamp(n: number) {
  return Math.max(0, Math.min(100, n));
}
