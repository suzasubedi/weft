import { useId, useState, type ChangeEvent, type DragEvent } from "react";
import { extractComposition } from "../lib/extractComposition";
import { rulesReadWell, withoutCertifications } from "../lib/typedLabel";
import type { Pass } from "../lib/ocr";
import { toLabelText } from "../ml/labelText";
import type { Reading } from "../ml/reader";
import { isPreview } from "./ProductLinkReader";
import { ModelReadout, type ModelResult } from "./ModelReadout";

interface Props {
  onRead: (composition: string) => void;
  /** Nothing usable was read: clear the previous piece so its grade doesn't linger. */
  onFail: () => void;
}

type Status =
  | { kind: "idle" }
  | { kind: "reading"; progress: number; step: string }
  | { kind: "error"; message: string }
  | { kind: "done" }
  | { kind: "unsure"; guess: string };

// Labels from the held-out test set: typefaces the model never saw in training.
const SAMPLES = [
  { file: "label-1.jpg", label: "Six languages" },
  { file: "label-2.jpg", label: "Shell and lining" },
  { file: "label-3.jpg", label: "Wool and bamboo" },
];

/** Below this confidence, a flagged reading is offered rather than filled in. */
const UNSURE = 0.5;

const STEP: Record<Pass, (straightened: boolean) => string> = {
  base: (straightened) => (straightened ? "Straightened the tilted photo. Reading the text" : "Reading the text"),
  flat: () => "Hard to read: trying a cleaned-up copy",
  inverted: () => "White text on a dark label: trying it with the colours swapped",
  turned: () => "Trying the label turned the other way",
};

export function PhotoReader({ onRead, onFail }: Props) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [result, setResult] = useState<ModelResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pasted, setPasted] = useState("");
  const inputId = useId();
  const statusId = useId();
  const pasteId = useId();

  /** Show a reading and fill in the form; fall back to the simple reader if the model found nothing. */
  function finish(reading: Reading, text: string, source: ModelResult["source"], version: string, ms: number,
                  passes: ModelResult["passes"] = [], skew = 0) {
    let composition = toLabelText(reading.sections);
    let usedFallback = false;
    if (!composition) {
      composition = extractComposition(text) ?? "";
      usedFallback = Boolean(composition);
    }
    setResult({ reading, text, source, usedFallback, version, ms, passes, skew });
    if (!composition) {
      onFail();
      setStatus({
        kind: "error",
        message:
          source === "photo"
            ? "Couldn't find fibres in that photo. Try a closer, flatter, well-lit shot, or type them in."
            : "Couldn't find fibres in that text.",
      });
      return;
    }
    // Flagged and unsure: don't overwrite the form with a guess. Offer it instead.
    if (!usedFallback && reading.needsReview && reading.confidence < UNSURE) {
      onFail();
      setStatus({ kind: "unsure", guess: composition });
      return;
    }
    onRead(composition);
    setStatus({ kind: "done" });
  }

  /** Run the trained model on pasted label text. */
  async function readText(text: string) {
    setStatus({ kind: "reading", progress: 1, step: "Reading the label" });
    // Tidy text the rules read fully goes straight in, exactly as "Type it" does (lib/typedLabel.ts).
    const tidy = withoutCertifications(text);
    if (rulesReadWell(tidy)) {
      setResult(null);
      onRead(tidy);
      setStatus({ kind: "done" });
      return;
    }
    const { loadReader } = await import("../ml/loadReader");
    const reader = await loadReader();
    const t0 = performance.now();
    const reading = reader.read(tidy);
    finish(reading, tidy, "text", reader.version, performance.now() - t0);
  }

  /**
   * OCR the photo and read it. If the model flags the reading, OCR a cleaned-up copy too
   * and keep whichever reading the model trusts more (ml/weft_ml/enhance.py measures this).
   */
  async function readPhoto(file: File | Blob | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus({ kind: "error", message: "That file isn't a photo. Choose a JPG, PNG or HEIC image." });
      return;
    }
    if (isPreview()) {
      setStatus({ kind: "error", message: "Photo reading loads its text reader from the deployed site. It doesn't run in this preview." });
      return;
    }
    setResult(null);
    setStatus({ kind: "reading", progress: 0, step: "Reading the text" });
    try {
      const [{ openLabelOcr }, { loadReader }] = await Promise.all([import("../lib/ocr"), import("../ml/loadReader")]);
      const readerReady = loadReader(); // download the model while OCR starts
      const ocr = await openLabelOcr(file);
      try {
        const reader = await readerReady;
        const tries: { prep: Pass; text: string; reading: Reading; ms: number }[] = [];
        for (const prep of ocr.passes) {
          const step = STEP[prep](ocr.straightened);
          setStatus({ kind: "reading", progress: 0, step });
          const text = await ocr.read(prep, (progress) => setStatus({ kind: "reading", progress, step }));
          const t0 = performance.now();
          const reading = reader.read(text);
          tries.push({ prep, text, reading, ms: performance.now() - t0 });
          if (!reading.needsReview) break;
        }
        const best = tries.reduce((a, b) =>
          Number(!b.reading.needsReview) > Number(!a.reading.needsReview) ||
          (b.reading.needsReview === a.reading.needsReview && b.reading.confidence > a.reading.confidence)
            ? b
            : a,
        );
        const passes = tries.map((t) => ({ prep: t.prep, confidence: t.reading.confidence, needsReview: t.reading.needsReview, chosen: t === best }));
        finish(best.reading, best.text, "photo", reader.version, best.ms, passes, ocr.straightened ? ocr.skew : 0);
      } finally {
        void ocr.close();
      }
    } catch {
      onFail();
      setStatus({ kind: "error", message: "Couldn't load the label reader. Check your connection and try again." });
    }
  }

  async function readSample(file: string) {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}samples/${file}`);
      await readPhoto(await res.blob());
    } catch {
      setStatus({ kind: "error", message: "Couldn't load the sample photo." });
    }
  }

  async function readPasted() {
    if (!pasted.trim()) return;
    setResult(null);
    try {
      await readText(pasted);
    } catch {
      onFail();
      setStatus({ kind: "error", message: "Couldn't load the label reader. Check your connection and try again." });
    }
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    readPhoto(file);
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    readPhoto(e.dataTransfer.files?.[0]);
  }

  const reading = status.kind === "reading";

  return (
    <div className="photo-reader">
      <input
        id={inputId}
        className="visually-hidden"
        type="file"
        accept="image/*"
        disabled={reading}
        aria-describedby={statusId}
        onChange={onChange}
      />
      <label
        htmlFor={inputId}
        className={`drop${dragging ? " is-dragging" : ""}${reading ? " is-busy" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <span className="drop-title">
          {reading ? `${status.step}… ${Math.round(status.progress * 100)}%` : "Photo of the care label, or a screenshot"}
        </span>
        <span className="drop-sub">{reading ? "Hold tight" : "On a shop's page? Screenshot the composition and add it here. Or drop an image."}</span>
        {reading && (
          <span className="drop-progress" aria-hidden="true">
            <span style={{ width: `${Math.round(status.progress * 100)}%` }} />
          </span>
        )}
      </label>

      <div className="samples">
        <span className="samples-title">No label to hand? Try one:</span>
        {SAMPLES.map((s) => (
          <button key={s.file} type="button" className="chip" disabled={reading} onClick={() => readSample(s.file)}>
            {s.label}
          </button>
        ))}
      </div>

      <p id={statusId} className={`hint${status.kind === "error" ? " is-error" : ""}`} aria-live="polite">
        {status.kind === "error"
          ? status.message
          : status.kind === "done"
            ? "Done. The composition is filled in below: fix anything the model got wrong."
            : status.kind === "unsure"
              ? "Couldn't read this label reliably, so nothing was filled in. Try a closer, sharper photo, or type what it says."
              : "Read on your device by a model trained for care labels. The photo isn't uploaded."}
      </p>
      {status.kind === "unsure" && (
        <p className="unsure-guess">
          Best guess: <strong>{status.guess}</strong>{" "}
          <button
            type="button"
            className="chip"
            onClick={() => {
              onRead(status.guess);
              setStatus({ kind: "done" });
            }}
          >
            Use it anyway
          </button>
        </p>
      )}

      {result && <ModelReadout result={result} />}

      <details className="paste-label">
        <summary>Or paste the label text, in any language</summary>
        <label htmlFor={pasteId} className="visually-hidden">
          Label text
        </label>
        <textarea
          id={pasteId}
          rows={4}
          value={pasted}
          spellCheck={false}
          placeholder={"BAUMWOLLE 95% COTTON\nELASTHAN 5% ELASTANE\nCOTON 95% / ÉLASTHANNE 5%"}
          onChange={(e) => setPasted(e.target.value)}
        />
        <button type="button" className="btn btn-ink" disabled={reading || !pasted.trim()} onClick={readPasted}>
          Read it
        </button>
      </details>
    </div>
  );
}
