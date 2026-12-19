import type { Pass } from "../lib/ocr";
import { useId } from "react";
import type { Entity, Reading } from "../ml/reader";
import { explainNote, reviewReasons } from "../ml/explain";

export interface ModelResult {
  reading: Reading;
  /** The text the model read: OCR output for a photo, or what was pasted. */
  text: string;
  source: "photo" | "text";
  /** True when the model found nothing and the simple rule-based reader filled in. */
  usedFallback: boolean;
  version: string;
  ms: number;
  /** Photo only: each OCR pass the cascade ran, and which reading was kept. */
  passes?: { prep: Pass; confidence: number; needsReview: boolean; chosen: boolean }[];
  /** Photo only: degrees the photo was rotated to level the text (0 if it was level). */
  skew?: number;
}

const sureness = (c: number) => (c > 0 ? `${Math.round(c * 100)}% sure` : "found nothing");

const TAG_LABEL: Record<Entity["label"], string> = { PCT: "percentage", FIBRE: "fibre", PART: "garment part" };

/**
 * Care labels repeat each line in other languages after a slash ("29% COTTON / BAUMWOLLE").
 * Returns the [start, end) ranges of those translations so the readout can hide them.
 * The model still reads the whole label; this only tidies what's shown.
 */
export function translationRanges(text: string): [number, number][] {
  const ranges: [number, number][] = [];
  let lineStart = 0;
  for (const line of text.split("\n")) {
    const slash = line.indexOf("/");
    if (slash > 0 && line.slice(0, slash).trim()) {
      let from = slash;
      while (from > 0 && line[from - 1] === " ") from--;
      ranges.push([lineStart + from, lineStart + line.length]);
    }
    lineStart += line.length + 1;
  }
  return ranges;
}

/** The text with every entity the tagger found marked up, translations left out. */
function Highlighted({ text, entities }: { text: string; entities: Entity[] }) {
  const hidden = translationRanges(text);
  const isHidden = (i: number) => hidden.some(([a, b]) => i >= a && i < b);
  /** Plain text between two positions, minus any hidden translations. */
  const visible = (from: number, to: number) => {
    let out = "";
    for (let i = from; i < to; i++) if (!isHidden(i)) out += text[i];
    return out;
  };

  const parts: (string | Entity)[] = [];
  let at = 0;
  for (const e of [...entities].sort((a, b) => a.start - b.start)) {
    const end = e.end ?? e.start + e.text.length;
    if (e.start < at || isHidden(e.start)) continue;
    if (e.start > at) parts.push(visible(at, e.start));
    parts.push(e);
    at = end;
  }
  if (at < text.length) parts.push(visible(at, text.length));
  return (
    <pre className="readout-text">
      {parts.map((p, i) =>
        typeof p === "string" ? (
          p
        ) : (
          <mark key={i} className={`tag tag-${p.label.toLowerCase()}`} title={`${TAG_LABEL[p.label]}: ${p.value} (${Math.round(p.confidence * 100)}% sure)`}>
            {p.text}
          </mark>
        ),
      )}
    </pre>
  );
}

const PASS_NAME: Record<Pass, (straightened: boolean) => string> = {
  base: (straightened) => (straightened ? "straightened" : "as taken"),
  flat: () => "as a cleaned-up copy with the shading evened out",
  inverted: () => "with the colours swapped, since the text is white on a dark label",
  turned: () => "turned the other way, in case the label's edges had fooled the straightening",
};

const PASS_SHORT: Record<Pass, string> = { base: "first", flat: "cleaned-up", inverted: "colour-swapped", turned: "turned" };

export function ModelReadout({ result }: { result: ModelResult }) {
  const { reading } = result;
  const reasons = result.usedFallback ? [] : reviewReasons(reading);
  const pct = Math.round(reading.confidence * 100);
  const detailsId = useId();

  return (
    <section className={`readout${reasons.length ? " needs-review" : ""}`} aria-label="What the label model read">
      <header className="readout-head">
        <p className="readout-kicker">Weft label model v{result.version}</p>
        {result.usedFallback ? (
          <p className="readout-verdict">The model found nothing, so the simple reader filled this in. Please check it.</p>
        ) : reasons.length ? (
          <p className="readout-verdict">
            <strong>Check this one:</strong> {reasons.join("; ")}.
          </p>
        ) : (
          <p className="readout-verdict">Read with confidence. Still worth a glance below.</p>
        )}
      </header>

      {!result.usedFallback && (
        <div className="readout-meter" role="img" aria-label={`Confidence ${pct}%`}>
          <span className="readout-meter-label">Confidence</span>
          <span className="readout-meter-bar">
            <span style={{ width: `${pct}%` }} />
          </span>
          <span className="readout-meter-value">{pct}%</span>
        </div>
      )}

      {result.skew ? (
        <p className="readout-passes">
          The label was photographed at an angle of about {Math.abs(Math.round(result.skew))}°, so it was straightened
          before reading.
        </p>
      ) : null}

      {result.passes && result.passes.length > 1 && (
        <p className="readout-passes">
          Hard photo, so it read it {result.passes.length === 2 ? "twice" : `${result.passes.length} ways`}:{" "}
          {result.passes
            .map((p) => `${PASS_NAME[p.prep](Boolean(result.skew))} (${sureness(p.confidence)})`)
            .join(", ")}
          . It kept the {PASS_SHORT[result.passes.find((p) => p.chosen)?.prep ?? "base"]} reading.
        </p>
      )}

      {reading.notes.length > 0 && (
        <ul className="readout-notes">
          {reading.notes.map((n) => (
            <li key={n}>{explainNote(n)}</li>
          ))}
        </ul>
      )}

      <details className="readout-details">
        <summary aria-controls={detailsId}>
          What the model saw {result.source === "photo" ? "(text from the photo)" : ""}
        </summary>
        <div id={detailsId}>
          <p className="readout-legend">
            <mark className="tag tag-pct">percentage</mark> <mark className="tag tag-fibre">fibre</mark>{" "}
            <mark className="tag tag-part">garment part</mark>
            <span>
              {" "}
              · {reading.entities.length} things tagged in {result.ms < 1 ? "<1" : Math.round(result.ms)} ms, on your device
            </span>
          </p>
          <Highlighted text={result.text} entities={reading.entities} />
        </div>
      </details>
    </section>
  );
}
