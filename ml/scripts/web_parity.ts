/**
 * Check the browser reader (src/ml) against the Python reference on every dev and test label.
 *
 *   python -m weft_ml.export_web --parity data/synthetic/parity-all.json
 *   npx tsx ml/scripts/web_parity.ts ml/data/synthetic/parity-all.json
 */
import { readFileSync } from "node:fs";
import { compare, type ParityCase } from "../../src/ml/parity";
import { LabelReader } from "../../src/ml/reader";

const file = process.argv[2] ?? "ml/data/synthetic/parity-all.json";
const cases: ParityCase[] = JSON.parse(readFileSync(file, "utf8"));
const reader = new LabelReader(JSON.parse(readFileSync("public/models/label-reader.json", "utf8")));

const t0 = performance.now();
let bad = 0;
for (const c of cases) {
  const diffs = compare(reader, c);
  if (diffs.length) {
    bad++;
    if (bad <= 5) console.log(c.id, diffs.slice(0, 3));
  }
}
const ms = (performance.now() - t0) / cases.length;
console.log(`${cases.length - bad}/${cases.length} identical to Python; ${ms.toFixed(1)} ms per label`);
process.exitCode = bad ? 1 : 0;
