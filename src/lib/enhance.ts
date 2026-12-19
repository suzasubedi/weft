/**
 * Image clean-up for hard-to-read label photos, mirroring ml/weft_ml/enhance.py step by step
 * (tested against it in enhance.test.ts).
 *
 * Images are greyscale Float64Arrays, row by row, values 0-255.
 */

export interface Grey {
  width: number;
  height: number;
  data: Float64Array;
}

/** ITU-R 601 luma, rounded. `rgba` is canvas ImageData.data (4 bytes per pixel). */
export function greyFromRgba(rgba: ArrayLike<number>, width: number, height: number, channels = 4): Grey {
  const data = new Float64Array(width * height);
  for (let i = 0; i < data.length; i++) {
    const j = i * channels;
    data[i] = Math.round(0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]);
  }
  return { width, height, data };
}

/** Shrink so the longest side is at most maxSide, averaging blocks of pixels. */
export function downscale(g: Grey, maxSide = 1800): Grey {
  const f = Math.ceil(Math.max(g.width, g.height) / maxSide);
  if (f <= 1) return g;
  const w = Math.floor(g.width / f);
  const h = Math.floor(g.height / f);
  const data = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += g.data[(y * f + dy) * g.width + x * f + dx];
      data[y * w + x] = s / (f * f);
    }
  }
  return { width: w, height: h, data };
}

const clampIdx = (v: number, n: number) => (v < 0 ? 0 : v >= n ? n - 1 : v);

/** 3x3 median filter, edges repeated. */
export function median3(g: Grey): Grey {
  const { width: w, height: h } = g;
  const out = new Float64Array(w * h);
  const win = new Float64Array(9);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = clampIdx(y + dy, h) * w;
        for (let dx = -1; dx <= 1; dx++) win[k++] = g.data[yy + clampIdx(x + dx, w)];
      }
      win.sort();
      out[y * w + x] = win[4];
    }
  }
  return { width: w, height: h, data: out };
}

/** Mean over a (2r+1) square, edges repeated, separable with running sums like the Python. */
export function boxBlur(g: Grey, r: number): Grey {
  const along = (src: Float64Array, n: number, count: number, stride: number, step: number): Float64Array => {
    // n samples per line, `count` lines; sample i of line l is at l*stride + i*step.
    const out = new Float64Array(src.length);
    const c = new Float64Array(n + 2 * r + 1);
    for (let l = 0; l < count; l++) {
      const base = l * stride;
      let acc = 0;
      c[0] = 0;
      for (let i = 0; i < n + 2 * r; i++) {
        acc += src[base + clampIdx(i - r, n) * step];
        c[i + 1] = acc;
      }
      for (let i = 0; i < n; i++) out[base + i * step] = (c[i + 2 * r + 1] - c[i]) / (2 * r + 1);
    }
    return out;
  };
  const { width: w, height: h } = g;
  const vertical = along(g.data, h, w, 1, w); // columns first (axis 0), as in the Python
  return { width: w, height: h, data: along(vertical, w, h, w, 1) };
}

export function background(g: Grey, r: number): Grey {
  for (let i = 0; i < 3; i++) g = boxBlur(g, r);
  return g;
}

/** Divide out uneven lighting so the fabric becomes a flat light grey. */
export function flatten(g: Grey, r: number): Grey {
  const bg = background(g, r).data;
  const data = new Float64Array(g.data.length);
  for (let i = 0; i < data.length; i++) data[i] = Math.min(255, Math.max(0, (g.data[i] / Math.max(bg[i], 1)) * 200));
  return { ...g, data };
}

/** Contrast stretch ignoring the darkest and lightest 1% of pixels. */
export function stretch(g: Grey, cutoff = 0.01): Grey {
  const hist = new Float64Array(256);
  for (const v of g.data) hist[Math.floor(v)]++;
  const cut = cutoff * g.data.length;
  let lo = 0;
  for (let acc = 0; lo < 256; lo++) if ((acc += hist[lo]) > cut) break;
  let hi = 255;
  for (let acc = 0; hi >= 0; hi--) if ((acc += hist[hi]) > cut) break;
  if (hi <= lo) return g;
  const data = new Float64Array(g.data.length);
  for (let i = 0; i < data.length; i++) data[i] = Math.min(255, Math.max(0, (g.data[i] - lo) * (255 / (hi - lo))));
  return { ...g, data };
}

/** What the site always did: min-max contrast stretch. */
export function base(g: Grey): Grey {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of g.data) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const range = Math.max(1, hi - lo);
  return { ...g, data: g.data.map((v) => ((v - lo) / range) * 255) };
}

/** numpy's default (linear) percentile. */
export function percentile(data: ArrayLike<number>, q: number): number {
  const v = Float64Array.from(data).sort();
  const pos = ((v.length - 1) * q) / 100;
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, v.length - 1);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}

/** Photos tilted less than this (degrees) count as level. Chosen on the dev split. */
export const MIN_SKEW = 3;

/**
 * Angle (degrees) of the text lines: the rotation at which the darkest pixels line up into
 * the sharpest rows (projection profile). 0 for a level photo. Mirrors estimate_skew in Python.
 */
export function estimateSkew(g: Grey, maxAngle = 60): number {
  const f = stretch(flatten(median3(downscale(g, 400)), 8));
  const t = percentile(f.data, 12);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < f.height; y++) {
    for (let x = 0; x < f.width; x++) {
      if (f.data[y * f.width + x] < t) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  if (xs.length < 50) return 0;
  // Means summed in index order, as numpy does for these sizes (pairwise sums agree to well
  // below the 1-degree steps).
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const mx = mean(xs);
  const my = mean(ys);
  const cx = xs.map((v) => v - mx);
  const cy = ys.map((v) => v - my);
  let bestA = 0;
  let bestS = -1;
  const proj = new Float64Array(cx.length);
  for (let a = -maxAngle; a <= maxAngle; a++) {
    const r = (a * Math.PI) / 180;
    const sin = Math.sin(r);
    const cos = Math.cos(r);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < cx.length; i++) {
      const v = cx[i] * sin + cy[i] * cos;
      proj[i] = v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const bins = Math.floor(hi - lo) + 1;
    const counts = new Float64Array(bins);
    for (let i = 0; i < proj.length; i++) counts[Math.min(bins - 1, Math.floor(proj[i] - lo))]++;
    let score = 0;
    for (const c of counts) score += c * c;
    if (score > bestS) {
      bestA = a;
      bestS = score;
    }
  }
  return bestA;
}

/** Rotate so lines at `angle` become level. Bilinear; the canvas grows; corners take the photo's light background. */
export function rotate(g: Grey, angle: number): Grey {
  if (angle === 0) return g;
  const r = (angle * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const { width: w, height: h } = g;
  const w2 = Math.ceil(Math.abs(w * c) + Math.abs(h * s));
  const h2 = Math.ceil(Math.abs(w * s) + Math.abs(h * c));
  const fill = percentile(g.data, 90);
  const at = (yi: number, xi: number) => (xi >= 0 && xi < w && yi >= 0 && yi < h ? g.data[yi * w + xi] : fill);
  const out = new Float64Array(w2 * h2);
  for (let yy = 0; yy < h2; yy++) {
    const yo = yy - (h2 - 1) / 2;
    for (let xx = 0; xx < w2; xx++) {
      const xo = xx - (w2 - 1) / 2;
      const sx = xo * c + yo * s + (w - 1) / 2;
      const sy = -xo * s + yo * c + (h - 1) / 2;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const top = at(y0, x0) * (1 - fx) + at(y0, x0 + 1) * fx;
      const bot = at(y0 + 1, x0) * (1 - fx) + at(y0 + 1, x0 + 1) * fx;
      out[yy * w2 + xx] = top * (1 - fy) + bot * fy;
    }
  }
  return { width: w2, height: h2, data: out };
}

/**
 * How much more the strong detail is light-on-dark than dark-on-light (Python: light_text).
 * Above LIGHT_TEXT the label is printed in white on a dark fabric, common on black garments.
 */
export function lightText(g: Grey): number {
  const small = median3(downscale(g, 400));
  const bg = background(small, 8).data;
  const res = Array.from(small.data, (v, i) => v - bg[i]);
  const t = percentile(res.map(Math.abs), 95);
  let light = 0;
  let dark = 0;
  for (const r of res) {
    if (r > t) light++;
    else if (r < -t) dark++;
  }
  return light / Math.max(1, dark);
}

export const LIGHT_TEXT = 1;

/** The photo with light and dark swapped, so white-on-black text reads as black-on-white. */
export function invert(g: Grey): Grey {
  return { ...g, data: g.data.map((v) => 255 - v) };
}

/**
 * The other candidate angle (Python: perpendicular). A long, narrow label's stitched edges run
 * at right angles to its text, and near 45° the two look equally strong to estimateSkew.
 */
export function perpendicular(skew: number): number {
  return skew > 0 ? skew - 90 : skew + 90;
}

export type Variant = "base" | "flat";

/**
 * The cascade chosen on the dev split (ml/reports/tilt-dev.md): measure the tilt first; if the
 * photo is tilted, straighten it before reading. Then read it as base, and if that reading is
 * flagged, as flat too, keeping the better one.
 */
export const CASCADE: Variant[] = ["base", "flat"];

/** A prepared image for OCR, from an already greyscaled and downscaled photo. */
export function variant(name: Variant, g: Grey): Grey {
  const out = name === "base" ? base(g) : stretch(flatten(median3(g), 15));
  return { ...out, data: out.data.map((v) => Math.min(255, Math.max(0, Math.floor(v)))) };
}
