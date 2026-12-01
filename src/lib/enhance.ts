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

export type Variant = "base" | "flat";

/** The cascade chosen on the dev split (ml/reports/ocr-cascade-dev.md): try base, then flat. */
export const CASCADE: Variant[] = ["base", "flat"];

/** A prepared image for OCR, from an already greyscaled and downscaled photo. */
export function variant(name: Variant, g: Grey): Grey {
  const out = name === "base" ? base(g) : stretch(flatten(median3(g), 15));
  return { ...out, data: out.data.map((v) => Math.min(255, Math.max(0, Math.floor(v)))) };
}
