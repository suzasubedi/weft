/**
 * Headline results of the label reader, copied from the evaluation reports in ml/reports/.
 * Held-out synthetic test set: 600 labels in typefaces never seen in training, read with Tesseract.
 * "Exact match" = every fibre found, every percentage within one point.
 */

export const TEST_LABELS = 600;

/** ml/reports/test-ocr.md and ocr-cascade-test.md */
export const SYSTEMS = [
  { id: "rules", name: "Rule-based reader", note: "what the site used before", exact: 47.5 },
  { id: "reader", name: "Trained reader", note: "full Python model", exact: 77.2 },
  { id: "web", name: "Trained reader, in your browser", note: "compressed to 300 KB", exact: 76.8 },
  { id: "cascade", name: "+ OCR cascade", note: "cleaned-up second pass when flagged", exact: 83.3 },
] as const;

/** Exact match by photo quality (test-ocr.md, ocr-cascade-test.md). */
export const BY_QUALITY = {
  columns: [
    { id: "clean", name: "Clean", n: 150 },
    { id: "mild", name: "Mild damage", n: 273 },
    { id: "hard", name: "Heavy damage", n: 177 },
  ],
  rows: [
    { name: "Rule-based reader", values: [65.3, 61.5, 10.7] },
    { name: "Trained reader", values: [96.7, 98.2, 28.2] },
    { name: "+ OCR cascade", values: [95.3, 98.2, 50.3] },
  ],
};

/** review-flag-test.md (browser model) */
export const REVIEW_FLAG = { flaggedPct: 27.0, unflaggedExact: 98.9, caught: 134, errors: 139 };

/** oracle-dev.md: the reader given perfect tags, on OCR text (dev split). */
export const UPPER_BOUND = { trained: 78.7, perfect: 79.0 };

/** ocr-cascade-test.md */
export const CASCADE = { before: 76.5, after: 83.3, passes: 1.27, hardBefore: 28.2, hardAfter: 50.3 };

/** export_web.py + web_parity.ts */
export const BROWSER = { sizeKb: 300, msPerLabel: 1, parityLabels: 900, featuresKept: 20766, featuresFull: 82948 };

/** tilt-test.md: labels rotated by up to ±40 degrees. */
export const TILT = { before: 24.7, after: 72.0, passes: 1.36, levelBefore: 83.3, levelAfter: 82.8 };
