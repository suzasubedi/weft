import { LabelReader } from "./reader";

let pending: Promise<LabelReader> | null = null;

/** Fetch the model (about 300 KB compressed) the first time it's needed, then reuse it. */
export function loadReader(): Promise<LabelReader> {
  pending ??= fetch(`${import.meta.env.BASE_URL}models/label-reader.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`model download failed (${res.status})`);
      return res.json();
    })
    .then((model) => new LabelReader(model))
    .catch((err) => {
      pending = null;
      throw err;
    });
  return pending;
}
