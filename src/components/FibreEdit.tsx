import { MATERIALS } from "../data/materials";
import { gradeFor } from "../lib/score";
import { colourFor, weaveFor } from "../lib/swatch";
import { Swatch } from "./Swatch";

interface Props {
  onTry: (composition: string) => void;
}

/** Every fibre as a swatch card, best to worst. Clicking one grades a 100% piece of it. */
export function FibreEdit({ onTry }: Props) {
  const fibres = [...MATERIALS].sort((a, b) => b.score - a.score);
  return (
    <section className="section fibre-edit" id="fibres" aria-labelledby="fibres-heading">
      <div className="wrap">
        <div className="section-head">
          <h2 id="fibres-heading">The Fibre Edit</h2>
          <p className="section-deck">
            Twenty-five fibres, from the cleanest to the dirtiest. Tap one to grade a piece made entirely of it.
          </p>
        </div>
        <ul className="swatch-grid">
          {fibres.map((m) => {
            const grade = gradeFor(m.score);
            return (
              <li key={m.id}>
                <button
                  type="button"
                  className="swatch-card"
                  onClick={() => onTry(`100% ${m.aliases[0]}`)}
                  aria-label={`${m.name}, score ${m.score}, grade ${grade}. Grade a piece made of it`}
                >
                  <Swatch className="swatch-art" weave={weaveFor(m)} colour={colourFor(m.id)} />
                  <span className="swatch-score">{m.score}</span>
                  <span className="swatch-label">
                    <span className="swatch-name">{m.name}</span>
                    <span className="swatch-class">
                      {m.benchmarkClass === "Unclassified" ? "Estimate" : `Class ${m.benchmarkClass}`}
                    </span>
                  </span>
                  <span className={`grade-chip grade-${grade}`} aria-hidden="true">
                    {grade}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
