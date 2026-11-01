import { BLEND_PENALTY, BLEND_THRESHOLD, GRADE_BANDS, WEIGHTS } from "../lib/score";

export function Methodology() {
  return (
    <section className="section method" id="method" aria-labelledby="method-heading">
      <div className="wrap method-grid">
        <div className="method-quote">
          <h2 id="method-heading">How the grade is cut</h2>
          <blockquote>
            <p>The label is the one honest page in fashion. We read it closely.</p>
          </blockquote>
        </div>

        <div className="method-text">
          <h3>The fibres</h3>
          <p>
            Each fibre scores 0 to 100 from its class in the MADE-BY Environmental Benchmark for Fibres, which compares
            greenhouse gas emissions, toxicity, energy, water and land use from Class A (lowest impact) to Class E.
            Fibres it doesn't cover are marked as estimates. The fibre score is the average, weighted by percentage.
          </p>
          <h3>The blend</h3>
          <p>
            When synthetic and non-synthetic fibres are mixed (each at least {BLEND_THRESHOLD}%), {BLEND_PENALTY} points
            come off. Blends are very hard to recycle.
          </p>
          <h3>The brand</h3>
          <p>
            Pick a brand and its Fashion Transparency Index score is mixed in: {WEIGHTS.material * 100}% fibres,{" "}
            {WEIGHTS.brand * 100}% transparency. Fibres count for more because they're what you can see and choose.
          </p>
          <h3>The grades</h3>
          <ul className="grade-key">
            {GRADE_BANDS.map((b, i) => (
              <li key={b.grade}>
                <span className={`grade-chip grade-${b.grade}`}>{b.grade}</span>
                <span>
                  {i === 0 ? `${b.min} and above` : `${b.min} to ${GRADE_BANDS[i - 1].min - 1}`}, {b.label.toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
          <h3>What it can't see</h3>
          <p>
            How long you wear something matters more than almost anything else, and no label shows it. Dyes, finishing,
            transport and conditions in a specific factory aren't included either. Treat a grade as a quick comparison,
            not a verdict on you.
          </p>
        </div>
      </div>
    </section>
  );
}
