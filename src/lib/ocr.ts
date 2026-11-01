/**
 * Reads the text on a care-label photo in the browser with Tesseract.js.
 * Nothing is uploaded: the image never leaves the user's device.
 *
 * Tesseract is loaded only when someone actually picks a photo, so it adds nothing
 * to the initial page load. Its language data (~10 MB, cached after the first use)
 * is fetched from the Tesseract.js CDN.
 */

const MAX_SIDE = 1800;

export async function readLabelPhoto(file: File, onProgress?: (fraction: number) => void): Promise<string> {
  const image = await prepareImage(file);
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress?.(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

/**
 * Downscale big phone photos (faster, and OCR works best around 300 dpi) and boost
 * contrast in greyscale, which helps with faded print on shiny label fabric.
 */
async function prepareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const pixels = ctx.getImageData(0, 0, width, height);
  const d = pixels.data;
  let min = 255;
  let max = 0;
  for (let i = 0; i < d.length; i += 4) {
    const grey = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = grey;
    if (grey < min) min = grey;
    if (grey > max) max = grey;
  }
  const range = Math.max(1, max - min);
  for (let i = 0; i < d.length; i += 4) {
    const stretched = ((d[i] - min) / range) * 255;
    d[i] = d[i + 1] = d[i + 2] = stretched;
  }
  ctx.putImageData(pixels, 0, 0);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), "image/png"));
}
