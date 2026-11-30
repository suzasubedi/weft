/**
 * The exported classifiers (ml/weft_ml/export_web.py): a token tagger and two character
 * n-gram normalisers, all multinomial logistic regressions with int8 weights.
 */

import { chars } from "./text";

interface LinearBlock {
  classes: string[];
  weights: string; // base64 int8, row-major: one row per feature, one column per class
  scale: number;
  intercept: number[];
}

export interface ModelFile {
  format: "weft-label-reader";
  version: string;
  repair: boolean;
  tagger: LinearBlock & { features: string[] };
  fibres: LinearBlock & { ngrams: string[]; ngramRange: [number, number]; idf: number[] };
  parts: LinearBlock & { ngrams: string[]; ngramRange: [number, number]; idf: number[] };
}

function decodeInt8(b64: string): Int8Array {
  const bin = atob(b64);
  const out = new Int8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = (bin.charCodeAt(i) << 24) >> 24;
  return out;
}

function softmax(z: number[]): number[] {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  let t = 0;
  for (const v of e) t += v;
  return e.map((v) => v / t);
}

class Linear {
  readonly classes: string[];
  private readonly w: Int8Array;
  private readonly scale: number;
  private readonly intercept: number[];

  constructor(block: LinearBlock) {
    this.classes = block.classes;
    this.w = decodeInt8(block.weights);
    this.scale = block.scale;
    this.intercept = block.intercept;
  }

  /** Class probabilities for a sparse input of [row, value] pairs. */
  proba(active: [number, number][]): number[] {
    const k = this.classes.length;
    const z = [...this.intercept];
    for (const [row, value] of active) {
      for (let c = 0; c < k; c++) z[c] += this.w[row * k + c] * this.scale * value;
    }
    return softmax(z);
  }
}

export interface Prediction {
  label: string;
  p: number;
}

function argmax(p: number[], classes: string[]): Prediction {
  let k = 0;
  for (let i = 1; i < p.length; i++) if (p[i] > p[k]) k = i;
  return { label: classes[k], p: p[k] };
}

export class Tagger {
  private readonly index: Map<string, number>;
  private readonly linear: Linear;

  constructor(block: ModelFile["tagger"]) {
    this.index = new Map(block.features.map((f, i) => [f, i]));
    this.linear = new Linear(block);
  }

  predict(features: Map<string, number>): Prediction {
    const active: [number, number][] = [];
    for (const [name, value] of features) {
      const row = this.index.get(name);
      if (value !== 0 && row !== undefined) active.push([row, value]);
    }
    return argmax(this.linear.proba(active), this.linear.classes);
  }
}

/** scikit-learn's TfidfVectorizer(analyzer="char_wb", lowercase, sublinear_tf, norm="l2"). */
export class Normaliser {
  private readonly index: Map<string, number>;
  private readonly idf: number[];
  private readonly lo: number;
  private readonly hi: number;
  private readonly linear: Linear;

  constructor(block: ModelFile["fibres"]) {
    this.index = new Map(block.ngrams.map((g, i) => [g, i]));
    this.idf = block.idf;
    [this.lo, this.hi] = block.ngramRange;
    this.linear = new Linear(block);
  }

  ngrams(text: string): string[] {
    const out: string[] = [];
    const words = text.toLowerCase().replace(/\s\s+/gu, " ").split(/\s+/u).filter(Boolean);
    for (const word of words) {
      const w = chars(` ${word} `);
      for (let n = this.lo; n <= this.hi; n++) {
        let off = 0;
        out.push(w.slice(off, off + n).join(""));
        while (off + n < w.length) {
          off++;
          out.push(w.slice(off, off + n).join(""));
        }
        if (off === 0) break;
      }
    }
    return out;
  }

  predict(text: string): Prediction {
    const counts = new Map<number, number>();
    for (const g of this.ngrams(text)) {
      const i = this.index.get(g);
      if (i !== undefined) counts.set(i, (counts.get(i) ?? 0) + 1);
    }
    const vec: [number, number][] = [...counts].map(([i, c]) => [i, (1 + Math.log(c)) * this.idf[i]]);
    let sq = 0;
    for (const [, v] of vec) sq += v * v;
    const norm = Math.sqrt(sq);
    const active: [number, number][] = norm > 0 ? vec.map(([i, v]) => [i, v / norm]) : [];
    return argmax(this.linear.proba(active), this.linear.classes);
  }
}
