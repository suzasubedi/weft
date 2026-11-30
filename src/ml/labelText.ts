import { MATERIALS } from "../data/materials";
import type { Section } from "./reader";

const NAME = new Map(MATERIALS.map((m) => [m.id, m.aliases[0] ?? m.name.toLowerCase()]));
const PART: Record<string, string> = { shell: "Shell", lining: "Lining", filling: "Filling", trim: "Trim" };

const fmt = (pct: number) => String(Math.round(pct * 10) / 10);

/** Write a reading back as label text the form shows and the composition parser reads. */
export function toLabelText(sections: Section[]): string {
  const named = sections.length > 1 || sections.some((s) => s.part !== "main");
  return sections
    .map((s) => {
      const fibres = s.fibres.map((f) => `${fmt(f.pct)}% ${NAME.get(f.id) ?? f.id}`).join(", ");
      return named && PART[s.part] ? `${PART[s.part]}: ${fibres}` : fibres;
    })
    .join(". ");
}
