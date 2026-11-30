/**
 * Baseline 1: the rule-based label reader that ships on the website today.
 *
 * Reads JSONL from stdin ({"id": ..., "text": ...} per line) and writes JSONL predictions
 * ({"id": ..., "fibres": [{"id": "cotton", "pct": 60}, ...]}) to stdout, running exactly the
 * same code as the site: extractComposition() then parseComposition().
 *
 *   npx tsx ml/scripts/rules_baseline.ts < input.jsonl > predictions.jsonl
 */
import { createInterface } from "node:readline";
import { extractComposition } from "../../src/lib/extractComposition";
import { parseComposition } from "../../src/lib/parseComposition";

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });

for await (const line of lines) {
  if (!line.trim()) continue;
  const { id, text } = JSON.parse(line) as { id: string; text: string };
  // The photo flow on the site: pull composition lines out of OCR text, then parse them.
  const extracted = extractComposition(text);
  const parsed = extracted ? parseComposition(extracted) : { fibres: [] };
  const fibres = parsed.fibres.map((f) => ({ id: f.material.id, pct: f.percent }));
  process.stdout.write(JSON.stringify({ id, fibres }) + "\n");
}
