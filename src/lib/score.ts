import { transparencyPercent, type Brand } from "../data/brands.js";
import type { FibreShare } from "./parseComposition.js";

/** How much each part counts in the combined score. Documented on the Methodology page. */
export const WEIGHTS = { material: 0.7, brand: 0.3 } as const;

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
  const total =
    brandScore === null
      ? materialScore
      : clamp(round(materialScore * WEIGHTS.material + brandScore * WEIGHTS.brand));

  // "Drag" = how far below the midpoint a fibre scores, times how much of the garment it is.
  const drag = (f: FibreShare) => (50 - f.material.score) * f.percent;
  const biggestConcern =
    fibres
      .filter((f) => f.percent >= 10 && f.material.score < 50)
      .sort((a, b) => drag(b) - drag(a))[0] ?? null;

  return {
    materialScore,
    brandScore,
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
