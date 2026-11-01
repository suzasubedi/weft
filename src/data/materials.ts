/**
 * Fibre impact scores (0–100, higher is better).
 *
 * Starting point: the MADE-BY Environmental Benchmark for Fibres, which ranks fibres
 * from Class A (lowest impact) to Class E on greenhouse gas emissions, human toxicity,
 * eco-toxicity, energy, water and land use. Fibres the benchmark leaves "Unclassified"
 * get an estimated score and are flagged in the UI.
 *
 * Within a class, scores are adjusted by this project's own judgement, documented in `note`:
 * e.g. recycled synthetics are Class A but still shed microplastics, so they sit below
 * recycled natural fibres. Every number lives here so the method is easy to audit or change.
 */

export type BenchmarkClass = "A" | "B" | "C" | "D" | "E" | "Unclassified";
export type FibreKind = "plant" | "cellulosic" | "synthetic" | "animal";

export interface Material {
  id: string;
  name: string;
  /** Words that identify the fibre on a label. Matched as whole words, longest first. */
  aliases: string[];
  score: number;
  benchmarkClass: BenchmarkClass;
  kind: FibreKind;
  note: string;
}

export const MATERIALS: Material[] = [
  // Class A
  {
    id: "organic-linen",
    name: "Organic linen",
    aliases: ["organic linen", "organic flax"],
    score: 92,
    benchmarkClass: "A",
    kind: "plant",
    note: "Rain-fed flax grown without synthetic pesticides. Biodegradable.",
  },
  {
    id: "organic-hemp",
    name: "Organic hemp",
    aliases: ["organic hemp"],
    score: 92,
    benchmarkClass: "A",
    kind: "plant",
    note: "Fast-growing, needs little water and no synthetic pesticides.",
  },
  {
    id: "recycled-cotton",
    name: "Recycled cotton",
    aliases: ["recycled cotton"],
    score: 88,
    benchmarkClass: "A",
    kind: "plant",
    note: "Avoids the water and pesticides of growing new cotton.",
  },
  {
    id: "recycled-wool",
    name: "Recycled wool",
    aliases: ["recycled wool", "reclaimed wool"],
    score: 88,
    benchmarkClass: "A",
    kind: "animal",
    note: "Avoids land use and methane emissions from new sheep farming.",
  },
  {
    id: "recycled-polyester",
    name: "Recycled polyester",
    aliases: ["recycled polyester", "rpet", "recycled pet", "repreve"],
    score: 78,
    benchmarkClass: "A",
    kind: "synthetic",
    note: "Lower energy than virgin polyester, but still sheds microplastics when washed.",
  },
  {
    id: "recycled-nylon",
    name: "Recycled nylon",
    aliases: ["recycled nylon", "recycled polyamide", "econyl"],
    score: 78,
    benchmarkClass: "A",
    kind: "synthetic",
    note: "Often made from old fishing nets and carpets. Still sheds microplastics.",
  },
  // Class B
  {
    id: "lyocell",
    name: "Lyocell (Tencel)",
    aliases: ["lyocell", "tencel"],
    score: 76,
    benchmarkClass: "B",
    kind: "cellulosic",
    note: "Wood pulp processed in a closed loop that recovers almost all of its solvent.",
  },
  {
    id: "organic-cotton",
    name: "Organic cotton",
    aliases: ["organic cotton"],
    score: 74,
    benchmarkClass: "B",
    kind: "plant",
    note: "No synthetic pesticides or fertilisers; much lower water use when rain-fed.",
  },
  // Class C
  {
    id: "linen",
    name: "Linen",
    aliases: ["linen", "flax"],
    score: 60,
    benchmarkClass: "C",
    kind: "plant",
    note: "Naturally low-input crop, but conventional farming can still use agrochemicals.",
  },
  {
    id: "hemp",
    name: "Hemp",
    aliases: ["hemp"],
    score: 60,
    benchmarkClass: "C",
    kind: "plant",
    note: "Hardy crop; processing into soft fabric can be chemical-intensive.",
  },
  {
    id: "ramie",
    name: "Ramie",
    aliases: ["ramie"],
    score: 56,
    benchmarkClass: "C",
    kind: "plant",
    note: "Plant fibre that needs chemical degumming before spinning.",
  },
  {
    id: "ecovero",
    name: "Ecovero viscose",
    aliases: ["lenzing ecovero", "ecovero viscose", "ecovero"],
    score: 45,
    benchmarkClass: "Unclassified",
    kind: "cellulosic",
    note: "Not in the benchmark. A viscose made from certified wood with lower emissions and water use than generic viscose.",
  },
  // Class D
  {
    id: "modal",
    name: "Modal",
    aliases: ["modal"],
    score: 40,
    benchmarkClass: "D",
    kind: "cellulosic",
    note: "A refined viscose. Better controlled than generic viscose, same chemical process.",
  },
  {
    id: "polyester",
    name: "Polyester",
    aliases: ["polyester", "pes"],
    score: 30,
    benchmarkClass: "D",
    kind: "synthetic",
    note: "Made from oil. Sheds microplastics and does not biodegrade.",
  },
  {
    id: "acrylic",
    name: "Acrylic",
    aliases: ["acrylic", "polyacrylic"],
    score: 24,
    benchmarkClass: "D",
    kind: "synthetic",
    note: "Energy-intensive, sheds heavily, and is rarely recycled.",
  },
  // Class E
  {
    id: "wool",
    name: "Wool",
    aliases: ["wool", "merino", "lambswool"],
    score: 24,
    benchmarkClass: "E",
    kind: "animal",
    note: "High land use and methane emissions per kilo, though durable and biodegradable.",
  },
  {
    id: "cotton",
    name: "Cotton",
    aliases: ["cotton"],
    score: 22,
    benchmarkClass: "E",
    kind: "plant",
    note: "One of the most water- and pesticide-intensive crops when grown conventionally.",
  },
  {
    id: "viscose",
    name: "Viscose / rayon",
    aliases: ["viscose", "rayon"],
    score: 20,
    benchmarkClass: "E",
    kind: "cellulosic",
    note: "Uses toxic carbon disulphide; linked to deforestation when pulp is unverified.",
  },
  {
    id: "bamboo-viscose",
    name: "Bamboo viscose",
    aliases: ["bamboo"],
    score: 18,
    benchmarkClass: "E",
    kind: "cellulosic",
    note: "Bamboo grows easily, but turning it into fabric is the same viscose process.",
  },
  {
    id: "cupro",
    name: "Cupro",
    aliases: ["cupro", "cuprammonium"],
    score: 18,
    benchmarkClass: "E",
    kind: "cellulosic",
    note: "Made from cotton waste but with a copper- and ammonia-heavy process.",
  },
  {
    id: "nylon",
    name: "Nylon / polyamide",
    aliases: ["nylon", "polyamide"],
    score: 16,
    benchmarkClass: "E",
    kind: "synthetic",
    note: "Oil-based and energy-intensive; production releases nitrous oxide.",
  },
  // Unclassified (estimates)
  {
    id: "silk",
    name: "Silk",
    aliases: ["silk"],
    score: 34,
    benchmarkClass: "Unclassified",
    kind: "animal",
    note: "Not in the benchmark. Energy-intensive to rear and process.",
  },
  {
    id: "cashmere",
    name: "Cashmere",
    aliases: ["cashmere"],
    score: 22,
    benchmarkClass: "Unclassified",
    kind: "animal",
    note: "Not in the benchmark. Goat grazing is linked to grassland degradation.",
  },
  {
    id: "elastane",
    name: "Elastane",
    aliases: ["elastane", "spandex", "lycra"],
    score: 20,
    benchmarkClass: "Unclassified",
    kind: "synthetic",
    note: "Not in the benchmark. Oil-based, and even small amounts make recycling harder.",
  },
  {
    id: "polyurethane",
    name: "Polyurethane",
    aliases: ["polyurethane", "pu"],
    score: 16,
    benchmarkClass: "Unclassified",
    kind: "synthetic",
    note: "Not in the benchmark. Used for faux leather and coatings; not recyclable.",
  },
];

export const MATERIAL_BY_ID: Record<string, Material> = Object.fromEntries(
  MATERIALS.map((m) => [m.id, m]),
);
