/**
 * The trained care-label reader, running in the browser.
 *
 * A port of ml/weft_ml/models/reader.py: tag tokens, normalise fibre and part names, then
 * assemble a composition and repair OCR mistakes. Tested to give the same answers as the
 * Python reference (src/ml/reader.test.ts).
 */

import { sentenceFeatures } from "./features";
import { Normaliser, Tagger, type ModelFile } from "./model";
import { fmtG, pyRound, spansFromTags, tokenize } from "./text";

export interface Entity {
  label: "PCT" | "FIBRE" | "PART";
  value: string | number;
  text: string;
  line: number;
  /** Position in the text (UTF-16 offsets), for highlighting what was read. */
  start: number;
  end?: number;
  confidence: number;
}

export interface Section {
  part: string;
  fibres: { id: string; pct: number }[];
}

export interface Reading {
  sections: Section[];
  composition: Record<string, number>;
  /** Lowest confidence among the fibres and percentages it relied on (0-1). */
  confidence: number;
  /** True when the reading should be checked: nothing found, a part not adding up to 100%, or low confidence. */
  needsReview: boolean;
  entities: Entity[];
  notes: string[];
}

// ---------------------------------------------------------------- percentages

const OCR_DIGITS: Record<string, string> = {
  O: "0", o: "0", Q: "0", D: "0", I: "1", l: "1", "|": "1", i: "1", S: "5", B: "8", T: "7", Z: "2", z: "2",
};

/** Read '60%', '97,5 %', '6O%', 'TI%' or '65 95' (a '%' misread as '95'). */
export function parsePct(text: string): number | null {
  const trimmed = text.trim();
  const first = trimmed ? trimmed.split(/\s+/u)[0] : "";
  const cleaned = Array.from(first, (ch) => OCR_DIGITS[ch] ?? ch).join("").replaceAll(",", ".");
  const m = /^[0-9]{1,3}(?:\.[0-9]+)?/.exec(cleaned);
  if (!m) return null;
  let value = Number(m[0]);
  // A '%' misread as a trailing '9' or '6' turns "65%" into "659": drop the extra digit.
  if (value > 100 && m[0].split(".")[0].length === 3) value = Number(m[0].slice(0, 2));
  return value > 0 && value <= 100 ? value : null;
}

// ---------------------------------------------------------------- reader

export class LabelReader {
  readonly version: string;
  private readonly tagger: Tagger;
  private readonly fibres: Normaliser;
  private readonly parts: Normaliser;
  private readonly repair: boolean;

  constructor(model: ModelFile) {
    if (model.format !== "weft-label-reader") throw new Error("Not a Weft label reader model");
    this.version = model.version;
    this.tagger = new Tagger(model.tagger);
    this.fibres = new Normaliser(model.fibres);
    this.parts = new Normaliser(model.parts);
    this.repair = model.repair;
  }

  entities(text: string): Entity[] {
    const tokens = tokenize(text);
    if (tokens.length === 0) return [];
    const preds = sentenceFeatures(tokens).map((f) => this.tagger.predict(f));
    const tags = preds.map((p) => p.label);
    const confs = preds.map((p) => p.p);
    // Repair invalid BIO sequences: an I- tag with nothing to continue becomes a B- tag.
    for (let i = 0; i < tags.length; i++) {
      const t = tags[i];
      if (t.startsWith("I-") && (i === 0 || tags[i - 1].slice(2) !== t.slice(2) || tokens[i - 1].line !== tokens[i].line)) {
        tags[i] = "B-" + t.slice(2);
      }
    }
    const out: Entity[] = [];
    for (const [label, a, b] of spansFromTags(tokens, tags)) {
      const s = tokens[a].start;
      const spanText = text.slice(s, tokens[b - 1].end);
      let conf = Math.min(...confs.slice(a, b));
      let value: string | number;
      if (label === "PCT") {
        const v = parsePct(spanText);
        if (v === null) continue;
        value = v;
      } else {
        const p = (label === "FIBRE" ? this.fibres : this.parts).predict(spanText);
        value = p.label;
        conf *= p.p;
      }
      const end = tokens[b - 1].end;
      out.push({ label: label as Entity["label"], value, text: spanText, line: tokens[a].line, start: s, end, confidence: conf });
    }
    return out;
  }

  read(text: string): Reading {
    const ents = this.entities(text);
    const { sections, notes } = assemble(ents, this.repair);
    const composition = aggregate(sections);
    const confs = ents.filter((e) => e.label !== "PART").map((e) => e.confidence);
    const confidence = confs.length ? Math.min(...confs) : 0;
    const sumsOk = sections.every((s) => Math.abs(s.fibres.reduce((t, f) => t + f.pct, 0) - 100) <= 1);
    // "100% implied" is a guess: real labels print 100%, so a missing one usually means OCR lost it.
    const guessed = notes.some((n) => n.startsWith("no percentage found"));
    const needsReview = Object.keys(composition).length === 0 || !sumsOk || confidence < 0.5 || guessed;
    return { sections, composition, confidence: pyRound(confidence, 3), needsReview, entities: ents, notes };
  }
}

/** Flatten parts into one composition summing to 100, like the website and ml/weft_ml/schema.py. */
export function aggregate(sections: Section[]): Record<string, number> {
  const totals = new Map<string, number>();
  for (const s of sections) for (const f of s.fibres) totals.set(f.id, (totals.get(f.id) ?? 0) + f.pct);
  let grand = 0;
  for (const v of totals.values()) grand += v;
  if (grand <= 0) return {};
  return Object.fromEntries([...totals].map(([id, v]) => [id, pyRound((v / grand) * 100, 1)]));
}

// ---------------------------------------------------------------- assembler

/** Values sorted by how often they occur, ties in first-seen order (Python's Counter.most_common). */
function mostCommon<T>(items: T[]): [T, number][] {
  const counts = new Map<T, number>();
  for (const x of items) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

const sumValues = (m: Map<string, number>) => {
  let t = 0;
  for (const v of m.values()) t += v;
  return t;
};

/** Pair percentages with fibres and group them into garment parts. */
export function assemble(entities: Entity[], repair = true): { sections: Section[]; notes: string[] } {
  const notes: string[] = [];
  const observed = new Map<string, Map<string, number[]>>();
  const unpaired = new Map<string, string[]>();
  const order: string[] = [];
  let current = "main";
  let pending: number | null = null;

  const byLine = new Map<number, Entity[]>();
  for (const e of [...entities].sort((a, b) => a.start - b.start)) {
    if (!byLine.has(e.line)) byLine.set(e.line, []);
    byLine.get(e.line)!.push(e);
  }

  const add = (part: string, fid: string, pct: number) => {
    if (!order.includes(part)) order.push(part);
    if (!observed.has(part)) observed.set(part, new Map());
    const m = observed.get(part)!;
    if (!m.has(fid)) m.set(fid, []);
    m.get(fid)!.push(pct);
  };
  const lone = (part: string, fid: string) => {
    if (!order.includes(part)) order.push(part);
    if (!unpaired.has(part)) unpaired.set(part, []);
    const list = unpaired.get(part)!;
    if (!list.includes(fid)) list.push(fid);
  };

  for (const lineNo of [...byLine.keys()].sort((a, b) => a - b)) {
    const ents = byLine.get(lineNo)!;
    const parts = ents.filter((e) => e.label === "PART").map((e) => e.value as string);
    if (parts.length) current = mostCommon(parts)[0][0];
    const rest = ents.filter((e) => e.label !== "PART");
    if (rest.length === 0) continue;
    if (rest[0].label === "PCT" || (pending !== null && rest[0].label === "FIBRE")) {
      let pct: number | null = pending;
      for (const e of rest) {
        if (e.label === "PCT") pct = e.value as number;
        else if (pct !== null) add(current, e.value as string, pct);
        else lone(current, e.value as string);
      }
      const last = rest[rest.length - 1];
      pending = last.label === "PCT" && rest.length === 1 ? (last.value as number) : null;
    } else {
      let fibre: string | null = null;
      for (const e of rest) {
        if (e.label === "FIBRE") {
          if (fibre !== null) lone(current, fibre);
          fibre = e.value as string;
        } else if (fibre !== null) {
          add(current, fibre, e.value as number);
          fibre = null;
        }
      }
      if (fibre !== null) lone(current, fibre);
      pending = null;
    }
  }

  // A single fibre with no percentage anywhere ("100% implied").
  if (observed.size === 0) {
    const fibres = [...new Set(entities.filter((e) => e.label === "FIBRE").map((e) => e.value as string))];
    if (fibres.length === 1) {
      notes.push("no percentage found; read as 100%");
      return { sections: [{ part: "main", fibres: [{ id: fibres[0], pct: 100 }] }], notes };
    }
    return { sections: [], notes };
  }

  const sections: Section[] = [];
  for (const part of order) {
    const votes = observed.get(part) ?? new Map<string, number[]>();
    let chosen: Map<string, number>;
    if (repair) {
      chosen = votes.size ? repairVotes(votes, notes, part) : new Map();
      // A fibre whose percentage OCR lost takes whatever is left of 100%.
      const missing = (unpaired.get(part) ?? []).filter((f) => !chosen.has(f));
      const left = 100 - sumValues(chosen);
      if (missing.length === 1 && left >= 0.5) {
        chosen.set(missing[0], pyRound(left, 1));
        notes.push(`${part}: ${missing[0]} had no readable percentage; inferred ${fmtG(left)}% from the total`);
      }
    } else {
      chosen = new Map([...votes].map(([fid, pcts]) => [fid, pcts[0]]));
    }
    if (chosen.size === 0) continue;
    const fibres = [...chosen].sort((a, b) => b[1] - a[1]).map(([id, pct]) => ({ id, pct }));
    sections.push({ part, fibres });
  }
  return { sections, notes };
}

/** Choose one percentage per fibre: prefer values most languages agree on, and combinations
 * that add up to 100. Falls back to the majority vote. */
function repairVotes(votes: Map<string, number[]>, notes: string[], part: string): Map<string, number> {
  const fids = [...votes.keys()];
  const candidates = new Map(fids.map((f) => [f, mostCommon(votes.get(f)!).slice(0, 3).map(([v]) => v)]));
  const majority = new Map(fids.map((f) => [f, candidates.get(f)![0]]));
  if (Math.abs(sumValues(majority) - 100) <= 0.5 || candidates.size > 6) return majority;

  const count = (f: string, v: number) => votes.get(f)!.filter((x) => x === v).length;
  let best: number[] | null = null;
  let bestVotes = -1;
  const combo: number[] = [];
  const walk = (i: number) => {
    if (i === fids.length) {
      let sum = 0;
      for (const v of combo) sum += v;
      if (Math.abs(sum - 100) <= 0.5) {
        let support = 0;
        fids.forEach((f, k) => (support += count(f, combo[k])));
        if (support > bestVotes) {
          best = [...combo];
          bestVotes = support;
        }
      }
      return;
    }
    for (const v of candidates.get(fids[i])!) {
      combo.push(v);
      walk(i + 1);
      combo.pop();
    }
  };
  walk(0);
  if (best !== null) {
    const chosen = best as number[];
    if (fids.some((f, k) => majority.get(f) !== chosen[k])) {
      notes.push(`${part}: adjusted percentages so they add up to 100`);
      return new Map(fids.map((f, k) => [f, chosen[k]]));
    }
  }

  const agreement = (f: string) => count(f, majority.get(f)!) / votes.get(f)!.length;
  if (candidates.size > 1) {
    // One fibre's readings disagree and the rest agree: infer it from the total.
    let shaky = fids[0];
    for (const f of fids) if (agreement(f) < agreement(shaky)) shaky = f;
    let others = 0;
    for (const [f, v] of majority) if (f !== shaky) others += v;
    if (agreement(shaky) < 1 && fids.every((f) => f === shaky || agreement(f) === 1) && 100 - others > 0 && 100 - others < 100) {
      notes.push(`${part}: ${shaky} was read inconsistently; inferred ${fmtG(100 - others)}% from the total`);
      const out = new Map(majority);
      out.set(shaky, pyRound(100 - others, 1));
      return out;
    }
    // Drop a fibre that only appears once and breaks the sum (often a stray misread token).
    for (const fid of [...fids].sort((a, b) => votes.get(a)!.length - votes.get(b)!.length)) {
      const rest = new Map([...majority].filter(([f]) => f !== fid));
      if (votes.get(fid)!.length === 1 && Math.abs(sumValues(rest) - 100) <= 0.5) {
        notes.push(`${part}: dropped an unsupported reading of ${fid}`);
        return rest;
      }
    }
  }
  return majority;
}
