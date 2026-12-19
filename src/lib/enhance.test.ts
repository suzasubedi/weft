import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIGHT_TEXT, base, boxBlur, downscale, estimateSkew, flatten, greyFromRgba, invert, lightText, median3, percentile, perpendicular, rotate, stretch, variant, type Grey } from "./enhance";

// Made by ml/weft_ml/enhance.py (parity_fixture) from a crop of a damaged test label.
const fx = JSON.parse(readFileSync(new URL("./fixtures/enhance.json", import.meta.url), "utf8"));
const g: Grey = greyFromRgba(fx.rgb, fx.width, fx.height, 3);

const maxDiff = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return a.length === b.length ? m : Infinity;
};

describe("image clean-up matches the Python", () => {
  it("greyscale", () => expect(maxDiff(g.data, fx.grey)).toBe(0));
  it("median filter", () => expect(maxDiff(median3(g).data, fx.median3)).toBe(0));
  it("box blur", () => expect(maxDiff(boxBlur(g, 2).data, fx.boxBlur2)).toBeLessThan(1e-5));
  it("background flattening", () => expect(maxDiff(flatten(g, 15).data, fx.flatten15)).toBeLessThan(1e-5));
  it("contrast stretch", () => expect(maxDiff(stretch(g).data.map(Math.floor), fx.stretch)).toBe(0));
  it("the site's usual preparation", () => expect(maxDiff(base(g).data.map(Math.floor), fx.base)).toBe(0));
  it("the cleaned-up variant", () => expect(maxDiff(variant("flat", g).data, fx.flat)).toBe(0));
  it("downscaling", () => {
    const big = new Float64Array(fx.downscale.width * fx.downscale.height);
    for (let y = 0; y < fx.downscale.height; y++)
      for (let x = 0; x < fx.downscale.width; x++) big[y * fx.downscale.width + x] = g.data[Math.floor(y / 3) * g.width + Math.floor(x / 3)];
    const out = downscale({ width: fx.downscale.width, height: fx.downscale.height, data: big }, fx.downscale.maxSide);
    expect(out.width).toBe(fx.downscale.outWidth);
    expect(maxDiff(out.data, fx.downscale.out)).toBeLessThan(1e-5);
  });
});

describe("straightening tilted photos matches the Python", () => {
  const t = fx.tilted;
  const tg: Grey = { width: t.width, height: t.height, data: Float64Array.from(t.grey) };

  it("finds the same tilt", () => expect(estimateSkew(tg)).toBe(t.skew));
  it("tells dark-on-light from light-on-dark like the Python", () => {
    expect(lightText(tg)).toBe(fx.lightText);
    expect(lightText(invert(tg))).toBe(fx.lightTextInverted);
    expect(lightText(tg) < LIGHT_TEXT && lightText(invert(tg)) > LIGHT_TEXT).toBe(true);
  });
  it("offers the perpendicular angle for a near-diagonal label", () => {
    expect(perpendicular(45)).toBe(-45);
    expect(perpendicular(-30)).toBe(60);
  });
  it("percentile", () => expect(Math.abs(percentile(tg.data, 90) - t.p90)).toBeLessThan(1e-9));
  it("rotates the same way", () => {
    const r = rotate(tg, t.skew);
    expect(r.width).toBe(t.rotatedWidth);
    expect(maxDiff(r.data, t.rotated)).toBeLessThan(1e-3);
  });
  it("leaves a level photo alone", () => expect(rotate(tg, 0)).toBe(tg));
});
