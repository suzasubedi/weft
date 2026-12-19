import { SITE } from "../site";
import { BROWSER, BY_QUALITY, CASCADE, REVIEW_FLAG, SYSTEMS, TEST_LABELS, TILT, UPPER_BOUND } from "../data/modelResults";

/** "The Label Reader": how the photo reader's model works and how well, for people curious about the ML. */

const REPO = "https://github.com/suzasubedi/weft/tree/main/ml";
const MODEL_CARD = "https://github.com/suzasubedi/weft/blob/main/ml/MODEL_CARD.md";

const STEPS = [
  {
    n: "01",
    name: "Read the photo",
    what: "Straightens a tilted photo, then reads it with Tesseract OCR on your device. If the reading looks doubtful, it reads a cleaned-up copy too.",
    example: "TI% POLYESTFR / POLIÉSTER\n29% C0TTON / BAUMWOLLE",
  },
  {
    n: "02",
    name: "Tag the words",
    what: "A trained tagger marks every percentage, fibre and garment part, using spelling, shape and neighbouring words.",
    example: "[TI%] [POLYESTFR] / [POLIÉSTER]\n[29%] [C0TTON] / [BAUMWOLLE]",
  },
  {
    n: "03",
    name: "Name the fibres",
    what: "A character n-gram model maps any spelling, typo or language to one of 25 fibres.",
    example: "POLYESTFR, POLIÉSTER → polyester\nC0TTON, BAUMWOLLE → cotton",
  },
  {
    n: "04",
    name: "Assemble and repair",
    what: "Pairs numbers with fibres, groups shell and lining, and fixes misreads using the translations and the 100% rule.",
    example: "TI% → 71%  (T looks like 7)\n71 + 29 = 100 ✓",
  },
  {
    n: "05",
    name: "Know when to ask",
    what: "Flags a reading for you to check when a part doesn't add up, the model is unsure, or a percentage had to be guessed.",
    example: "polyester 71%, cotton 29%\nconfident: no check needed",
  },
];

function ResultsBars() {
  const max = 100;
  return (
    <ul className="ml-bars" aria-label={`Exact match on ${TEST_LABELS} held-out test labels`}>
      {SYSTEMS.map((s) => (
        <li key={s.id} className={s.id === "cascade" ? "is-best" : s.id === "rules" ? "is-baseline" : undefined}>
          <span className="ml-bar-name">
            {s.name}
            <span>{s.note}</span>
          </span>
          <span className="ml-bar-track">
            <span className="ml-bar-fill" style={{ width: `${(s.exact / max) * 100}%` }} />
          </span>
          <span className="ml-bar-value">{s.exact.toFixed(1)}%</span>
        </li>
      ))}
    </ul>
  );
}

function QualityTable() {
  return (
    <table className="ml-table">
      <caption className="visually-hidden">Exact match by photo quality</caption>
      <thead>
        <tr>
          <th scope="col">Exact match</th>
          {BY_QUALITY.columns.map((c) => (
            <th scope="col" key={c.id}>
              {c.name}
              <span>n = {c.n}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {BY_QUALITY.rows.map((r) => (
          <tr key={r.name}>
            <th scope="row">{r.name}</th>
            {r.values.map((v, i) => (
              <td key={i}>
                <span className="ml-cell-bar" style={{ width: `${v}%` }} aria-hidden="true" />
                <span className="ml-cell-value">{v.toFixed(1)}%</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ModelStory() {
  return (
    <section className="section ml" id="model" aria-labelledby="model-heading">
      <div className="wrap">
        <div className="section-head">
          <h2 id="model-heading">The Label Reader</h2>
          <p className="section-deck">
            "Snap the label" runs a model trained to read care labels: faded print, ten languages, shell and lining. It
            runs on your device, so the photo never leaves it. Here's how it works, and how well.
          </p>
          <p className="byline">
            Model, data engine and evaluation by {SITE.author.name} ·{" "}
            <a href={REPO}>code and reports</a> · <a href={SITE.author.linkedin}>LinkedIn</a>
          </p>
        </div>

        <div className="story-stats">
          <div>
            <p className="story-stat">{SYSTEMS[1].exact.toFixed(0)}%</p>
            <p>
              of held-out labels read exactly right, vs <strong>{SYSTEMS[0].exact.toFixed(0)}%</strong> for hand-written rules.
            </p>
          </div>
          <div>
            <p className="story-stat">{CASCADE.after.toFixed(0)}%</p>
            <p>with the OCR cascade. Badly damaged photos: {CASCADE.hardBefore.toFixed(0)}% → {CASCADE.hardAfter.toFixed(0)}%.</p>
          </div>
          <div>
            <p className="story-stat">{REVIEW_FLAG.unflaggedExact}%</p>
            <p>
              right when it doesn't ask you to check. It flags {REVIEW_FLAG.caught} of its {REVIEW_FLAG.errors} mistakes.
            </p>
          </div>
          <div>
            <p className="story-stat">{BROWSER.sizeKb} KB</p>
            <p>model in your browser, about {BROWSER.msPerLabel} ms per label, identical to the Python on all {BROWSER.parityLabels} test labels.</p>
          </div>
        </div>

        <div className="story-block">
          <h3>From photo to composition</h3>
          <ol className="ml-steps">
            {STEPS.map((s) => (
              <li key={s.n}>
                <span className="ml-step-n" aria-hidden="true">
                  {s.n}
                </span>
                <h4>{s.name}</h4>
                <p>{s.what}</p>
                <pre className="ml-example">{s.example}</pre>
              </li>
            ))}
          </ol>
        </div>

        <div className="story-split">
          <div className="story-block">
            <h3>How well it reads</h3>
            <p className="story-legend">
              Exact match on {TEST_LABELS} held-out labels, in typefaces the model never saw in training
            </p>
            <ResultsBars />
            <p className="story-note">
              The cascade was measured on a fresh OCR run, where the single-pass reader scores {CASCADE.before}%. It needs{" "}
              {CASCADE.passes} OCR passes per photo on average.
            </p>
          </div>
          <div className="story-block">
            <h3>By photo quality</h3>
            <QualityTable />
            <p className="story-note">
              Clean and mildly damaged labels are nearly solved. Heavy damage is where OCR destroys the text, and where the
              work went next.
            </p>
          </div>
        </div>

        <div className="ml-findings">
          <article>
            <p className="ml-kicker">Finding</p>
            <h3>A bigger model wouldn't have helped</h3>
            <p>
              Before training a transformer, I checked the ceiling: given <em>perfect</em> tags, the reader gets{" "}
              {UPPER_BOUND.perfect}% of dev labels right, and the trained tagger already gets {UPPER_BOUND.trained}%. The
              errors happen earlier, when OCR destroys the text. So the next step was better OCR input instead: the cascade
              took the badly damaged photos from {CASCADE.hardBefore}% to {CASCADE.hardAfter}%.
            </p>
          </article>
          <article>
            <p className="ml-kicker">Finding</p>
            <h3>Knowing when it's wrong</h3>
            <p>
              The reader asks you to check {REVIEW_FLAG.flaggedPct.toFixed(0)}% of readings, almost all of them heavily
              damaged photos. The rest are right {REVIEW_FLAG.unflaggedExact}% of the time. Dev-set analysis showed that
              guessing "100%" when no percentage was readable caused most confident mistakes, so that now always asks.
            </p>
          </article>
          <article>
            <p className="ml-kicker">Finding</p>
            <h3>The first real photo was tilted</h3>
            <p>
              A label photographed at 45° came back as gibberish: OCR only reads level lines, and every synthetic photo had
              been level. On test labels rotated up to 40°, the reader got {TILT.before}% right. Measuring the tilt and
              straightening the photo first brought that to {TILT.after}%, with level photos unchanged.
            </p>
          </article>
          <article>
            <p className="ml-kicker">Limits</p>
            <h3>What it can't do yet</h3>
            <p>
              Every number here is on synthetic labels, generated, rendered as photos and really OCR'd, because no public
              dataset of care-label photos exists. Real labels have stitching, curves and glare, so treat these as an upper
              bound until the real-photo test set is in. Curved labels and steep perspective aren't corrected yet. Latin
              scripts only, and 25 known fibres.
            </p>
          </article>
        </div>

        <p className="story-source">
          Synthetic data engine, training, evaluation and the browser port:{" "}
          <a href={REPO} target="_blank" rel="noopener noreferrer">
            the ML code on GitHub
          </a>{" "}
          ·{" "}
          <a href={MODEL_CARD} target="_blank" rel="noopener noreferrer">
            model card
          </a>
          .
        </p>
      </div>
    </section>
  );
}
