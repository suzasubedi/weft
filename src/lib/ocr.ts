/**
 * Reads the text on a care-label photo in the browser with Tesseract.js.
 * Nothing is uploaded: the image never leaves the user's device.
 *
 * Tesseract is loaded only when someone actually picks a photo, so it adds nothing
 * to the initial page load. Its language data (~10 MB, cached after the first use)
 * is fetched from the Tesseract.js CDN.
 *
 * A photo can be read more than once, each time prepared differently (src/lib/enhance.ts):
 * the label reader decides whether a second, cleaned-up pass is worth it.
 */

import { LIGHT_TEXT, MIN_SKEW, downscale, estimateSkew, greyFromRgba, invert, lightText, perpendicular, rotate, variant, type Grey } from "./enhance";

/**
 * How a photo is prepared for one OCR pass. "base" and "flat" are the measured cascade; the
 * last two are fallbacks, tried only while the reading is still unsure:
 *  - "inverted": white text on a dark label, swapped to black on white;
 *  - "turned": straightened at the perpendicular angle, for long labels near 45° whose
 *    stitched edges fooled the tilt estimate (inverted too if the label is dark).
 */
export type Pass = "base" | "flat" | "inverted" | "turned";

export interface LabelOcr {
  /** Tilt of the text in degrees, measured before reading; 0 for a level photo. */
  skew: number;
  /** True when the photo was tilted enough to be straightened before reading. */
  straightened: boolean;
  /** White text on a dark label. */
  dark: boolean;
  /** The passes worth trying for this photo, in order. */
  passes: Pass[];
  read(prep: Pass, onProgress?: (fraction: number) => void): Promise<string>;
  close(): Promise<void>;
}

export async function openLabelOcr(file: Blob): Promise<LabelOcr> {
  const photo = await loadGrey(file);
  // Labels are often photographed at an angle, and OCR only reads level lines: straighten first.
  const skew = estimateSkew(photo);
  const straightened = Math.abs(skew) >= MIN_SKEW;
  const grey = straightened ? rotate(photo, skew) : photo;
  const dark = lightText(photo) > LIGHT_TEXT;
  const canTurn = straightened && Math.abs(skew) >= 30;
  const passes: Pass[] = ["base", "flat", ...(dark ? (["inverted"] as const) : []), ...(canTurn ? (["turned"] as const) : [])];
  const { createWorker } = await import("tesseract.js");
  let progress: ((fraction: number) => void) | undefined;
  const worker = await createWorker("eng", 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") progress?.(m.progress);
    },
  });
  return {
    skew,
    straightened,
    dark,
    passes,
    async read(prep, onProgress) {
      progress = onProgress;
      let image: Grey;
      if (prep === "inverted") image = variant("flat", invert(grey));
      else if (prep === "turned") {
        const turned = rotate(photo, perpendicular(skew));
        image = variant("flat", dark ? invert(turned) : turned);
      } else image = variant(prep, grey);
      const { data } = await worker.recognize(await toPng(image));
      return data.text;
    },
    async close() {
      await worker.terminate();
    },
  };
}

/** The photo in greyscale, shrunk so the longest side is at most 1800 px. */
async function loadGrey(file: Blob): Promise<Grey> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas isn't available");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return downscale(greyFromRgba(data, width, height));
}

function toPng(g: Grey): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = g.width;
  canvas.height = g.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas isn't available");
  const img = ctx.createImageData(g.width, g.height);
  for (let i = 0; i < g.data.length; i++) {
    const v = g.data[i];
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't encode the image"))), "image/png"),
  );
}
