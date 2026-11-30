/**
 * Exports the website's fibre list and scoring constants to JSON for the Python ML code,
 * so the site and the models always agree on fibre ids, scores and grade bands.
 *
 *   npx tsx ml/scripts/export_site_data.ts
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { MATERIALS } from "../../src/data/materials";
import { BLEND_PENALTY, BLEND_THRESHOLD, GRADE_BANDS } from "../../src/lib/score";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "weft_ml", "resources", "site_data.json");

const data = {
  generatedFrom: "src/data/materials.ts and src/lib/score.ts",
  materials: MATERIALS.map(({ id, name, aliases, score, benchmarkClass, kind }) => ({
    id,
    name,
    aliases,
    score,
    benchmarkClass,
    kind,
  })),
  scoring: {
    blendPenalty: BLEND_PENALTY,
    blendThreshold: BLEND_THRESHOLD,
    gradeBands: GRADE_BANDS.map(({ grade, min }) => ({ grade, min })),
  },
};

writeFileSync(out, JSON.stringify(data, null, 2) + "\n");
console.log(`Wrote ${data.materials.length} materials to ${out}`);
