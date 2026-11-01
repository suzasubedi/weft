import { MATERIALS } from "../data/materials";

/** A scrolling band of fibre scores, best to worst. Pauses for reduced motion. */
export function Ticker() {
  const items = [...MATERIALS].sort((a, b) => b.score - a.score);
  const run = (hidden: boolean) => (
    <ul className="ticker-run" aria-hidden={hidden || undefined}>
      {items.map((m) => (
        <li key={m.id}>
          <span className="ticker-name">{m.name}</span>
          <span className="ticker-score">{m.score}</span>
          <span className="ticker-star" aria-hidden="true">
            ✶
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="ticker" role="region" aria-label="Fibre scores out of 100, best to worst">
      <div className="ticker-track">
        {run(false)}
        {run(true)}
      </div>
    </div>
  );
}
