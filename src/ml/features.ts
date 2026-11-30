/** Token features for the tagger, identical to ml/weft_ml/models/features.py. */

import { chars, isDigit, isLower, isUpper, type Token } from "./text";

export function shape(text: string): string {
  const out: string[] = [];
  for (const ch of text) {
    const c = isUpper(ch) ? "X" : isLower(ch) ? "x" : isDigit(ch) ? "d" : ch;
    if (out.length === 0 || out[out.length - 1] !== c) out.push(c);
  }
  return out.join("").slice(0, 8);
}

const PCT_SHAPE = /^[0-9OoIlSTZ]{1,3}([.,][0-9Oo])?%?$/;

export function looksLikePct(text: string): boolean {
  const t = text.replaceAll(" ", "");
  return (PCT_SHAPE.test(t) && chars(t).some(isDigit)) || t.endsWith("%");
}

const head = (s: string, n: number) => chars(s).slice(0, n).join("");
const tail = (s: string, n: number) => chars(s).slice(-n).join("");

/** Feature map for token i. Insertion order matches Python's dict, so sums match exactly. */
export function tokenFeatures(tokens: Token[], i: number, lines: Token[][]): Map<string, number> {
  const tok = tokens[i];
  const t = tok.text;
  const low = t.toLowerCase();
  const tc = chars(t);
  const f = new Map<string, number>([
    ["bias", 1],
    [`w=${low}`, 1],
    [`shape=${shape(t)}`, 1],
    [`p3=${head(low, 3)}`, 1],
    [`s3=${tail(low, 3)}`, 1],
    [`s2=${tail(low, 2)}`, 1],
    [`len=${Math.min(tc.length, 12)}`, 1],
    ["has_digit", tc.some(isDigit) ? 1 : 0],
    ["has_pct", t.includes("%") ? 1 : 0],
    ["pct_like", looksLikePct(t) ? 1 : 0],
    ["is_upper", isUpper(t) ? 1 : 0],
    ["is_title", isUpper(head(t, 1)) && isLower(tc.slice(1).join("")) ? 1 : 0],
    ["has_tm", t.includes("™") || t.includes("®") ? 1 : 0],
    ["digit_ratio", tc.filter(isDigit).length / tc.length],
  ]);
  const padded = chars(`<${low}>`);
  for (const n of [3, 4]) {
    for (let k = 0; k < padded.length - n + 1; k++) f.set(`c${n}=${padded.slice(k, k + n).join("")}`, 1);
  }

  const line = lines[tok.line];
  const pos = line.indexOf(tok);
  f.set("line_first", pos === 0 ? 1 : 0);
  f.set("line_last", pos === line.length - 1 ? 1 : 0);
  f.set("line_has_pct", line.some((x) => looksLikePct(x.text)) ? 1 : 0);
  f.set(`line_len=${Math.min(line.length, 8)}`, 1);

  for (const off of [-2, -1, 1, 2]) {
    const j = i + off;
    if (j >= 0 && j < tokens.length && tokens[j].line === tok.line) {
      const nt = tokens[j].text;
      const nlow = nt.toLowerCase();
      f.set(`${off}:w=${nlow}`, 1);
      f.set(`${off}:shape=${shape(nt)}`, 1);
      f.set(`${off}:pct_like`, looksLikePct(nt) ? 1 : 0);
      f.set(`${off}:s3=${tail(nlow, 3)}`, 1);
    } else {
      f.set(`${off}:none`, 1);
    }
  }
  return f;
}

export function sentenceFeatures(tokens: Token[]): Map<string, number>[] {
  const lines: Token[][] = [];
  for (const t of tokens) (lines[t.line] ??= []).push(t);
  return tokens.map((_, i) => tokenFeatures(tokens, i, lines));
}
