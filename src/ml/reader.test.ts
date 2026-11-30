import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compare, type ParityCase } from "./parity";
import { LabelReader, assemble, parsePct, type Entity } from "./reader";
import { tokenize } from "./text";
import { shape } from "./features";
import { toLabelText } from "./labelText";

const model = JSON.parse(readFileSync(new URL("../../public/models/label-reader.json", import.meta.url), "utf8"));
const reader = new LabelReader(model);
const cases: ParityCase[] = JSON.parse(readFileSync(new URL("./fixtures/parity.json", import.meta.url), "utf8"));

describe("browser label reader", () => {
  it("gives the same answers as the Python reference", () => {
    const failures = cases
      .map((c) => ({ id: c.id, diffs: compare(reader, c) }))
      .filter((f) => f.diffs.length);
    expect(failures).toEqual([]);
  });

  it("reads a multilingual label with a lining", () => {
    const r = reader.read("SHELL / EXTÉRIEUR\n70% WOOL / LAINE\n30% POLYESTER\nLINING / DOUBLURE\n100% VISCOSE");
    expect(r.sections).toEqual([
      { part: "shell", fibres: [{ id: "wool", pct: 70 }, { id: "polyester", pct: 30 }] },
      { part: "lining", fibres: [{ id: "viscose", pct: 100 }] },
    ]);
    expect(r.needsReview).toBe(false);
  });

  it("flags an empty reading for review", () => {
    expect(reader.read("MADE IN PORTUGAL").needsReview).toBe(true);
  });
});

describe("text helpers match Python", () => {
  it("tokenises percentages and names", () => {
    expect(tokenize("97,5 % cotton, 2.5% elastane / élasthanne").map((t) => t.text)).toEqual([
      "97,5 %", "cotton", "2.5%", "elastane", "élasthanne",
    ]);
  });

  it("describes word shapes", () => {
    expect(shape("C0TTON")).toBe("XdX");
    expect(shape("Baumwolle")).toBe("Xx");
    expect(shape("65%")).toBe("d%");
  });

  it.each([["60%", 60], ["6O%", 60], ["97,5 %", 97.5], ["659", 65], ["65 95", 65], ["TI%", 71], ["abc", null]])(
    "parses %s",
    (text: string, value: number | null) => expect(parsePct(text)).toBe(value),
  );
});

describe("assembler", () => {
  const e = (label: Entity["label"], value: string | number, line: number, start: number): Entity => ({
    label, value, text: String(value), line, start, confidence: 0.9,
  });

  it("outvotes a misread percentage using the translations", () => {
    const { sections } = assemble([
      e("PCT", 99, 0, 0), e("FIBRE", "cotton", 0, 1), e("PCT", 99, 1, 2), e("FIBRE", "cotton", 1, 3),
      e("PCT", 49, 2, 4), e("FIBRE", "elastane", 2, 5), e("PCT", 1, 3, 6), e("FIBRE", "elastane", 3, 7),
    ]);
    expect(sections[0].fibres).toEqual([{ id: "cotton", pct: 99 }, { id: "elastane", pct: 1 }]);
  });

  it("lists a part once even when its first fibre had no percentage", () => {
    const { sections } = assemble([e("FIBRE", "wool", 0, 0), e("PCT", 30, 1, 1), e("FIBRE", "polyester", 1, 2)]);
    expect(sections.map((s) => s.part)).toEqual(["main"]);
    expect(sections[0].fibres).toEqual([{ id: "wool", pct: 70 }, { id: "polyester", pct: 30 }]);
  });
});

describe("label text for the form", () => {
  it("writes parts the composition parser understands", () => {
    expect(
      toLabelText([
        { part: "shell", fibres: [{ id: "wool", pct: 70 }, { id: "polyester", pct: 30 }] },
        { part: "lining", fibres: [{ id: "viscose", pct: 100 }] },
      ]),
    ).toBe("Shell: 70% wool, 30% polyester. Lining: 100% viscose");
  });
});

describe("every fibre the reader can name", () => {
  it("round-trips through the website's composition parser", async () => {
    const { parseComposition } = await import("../lib/parseComposition");
    for (const id of model.fibres.classes as string[]) {
      const parsed = parseComposition(toLabelText([{ part: "main", fibres: [{ id, pct: 100 }] }]));
      expect(parsed.fibres.map((f) => f.material.id), id).toEqual([id]);
    }
  });
});
