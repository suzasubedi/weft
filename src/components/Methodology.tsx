import { AVERAGE_TRANSPARENCY, BLEND_PENALTY, BLEND_THRESHOLD, BRAND_CAP, BRAND_RATE, GRADE_BANDS } from "../lib/score";
import { PART_WEIGHTS } from "../lib/parseComposition";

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
            Pick a brand and its Fashion Transparency Index score nudges the grade: each point above or below the average
            indexed brand ({AVERAGE_TRANSPARENCY}%) adds or takes off {BRAND_RATE} points, at most {BRAND_CAP}. So a brand can
            move a grade a little but never outweigh the fibres.
          </p>
          <p>
            The index measures how much a brand discloses about its supply chain, not how well it behaves. Big brands
            publish a lot, so Zara scores above Patagonia here, which says more about disclosure than about practice.
            That's why it's only a nudge.
          </p>
          <h3>Garments with several parts</h3>
          <p>
            The main fabric counts most. {PART_WEIGHTS.map((p) => `A ${p.name} counts ${p.weight * 100}%`).join(", ")} as
            much, so a recycled lining can't lift a coat made of high-impact wool.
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
