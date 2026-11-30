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
}

const TAG_LABEL: Record<Entity["label"], string> = { PCT: "percentage", FIBRE: "fibre", PART: "garment part" };

/** The text with every entity the tagger found marked up. */
function Highlighted({ text, entities }: { text: string; entities: Entity[] }) {
  const parts: (string | Entity)[] = [];
  let at = 0;
  for (const e of [...entities].sort((a, b) => a.start - b.start)) {
    const end = e.end ?? e.start + e.text.length;
    if (e.start < at) continue;
    if (e.start > at) parts.push(text.slice(at, e.start));
    parts.push(e);
    at = end;
  }
  if (at < text.length) parts.push(text.slice(at));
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
