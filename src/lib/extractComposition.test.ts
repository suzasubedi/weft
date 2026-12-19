import { describe, expect, it } from "vitest";
import { extractComposition, fixOcrDigits } from "./extractComposition";

describe("fixOcrDigits", () => {
  it("fixes letters misread as digits in front of a percent sign", () => {
    expect(fixOcrDigits("1OO% COTTON")).toBe("100% COTTON");
    expect(fixOcrDigits("S0% wool l0 %")).toBe("50% wool 10 %");
  });

  it("leaves ordinary words alone", () => {
    expect(fixOcrDigits("SOFT COTTON")).toBe("SOFT COTTON");
  });
});

describe("extractComposition", () => {
  it("picks the English lines out of a multilingual care label", () => {
    const ocr = `MADE IN PORTUGAL
RN 12345  CA 67890
60% COTTON
60% COTON
60% ALGODÓN
40% POLYESTER
40% POLYESTER
40% POLIÉSTER
MACHINE WASH 30°`;
    expect(extractComposition(ocr)).toBe("60% COTTON\n40% POLYESTER");
  });

  it("trims other languages from a single line", () => {
    expect(extractComposition("95% cotton / coton / algodón 5% elastane / élasthanne")).toBe("95% cotton 5% elastane");
  });

  it("keeps multi-part labels", () => {
    const text = "SHELL: 100% POLYAMIDE\nLINING: 100% POLYESTER\nSIZE M";
    expect(extractComposition(text)).toBe("SHELL: 100% POLYAMIDE\nLINING: 100% POLYESTER");
  });

  it("copes with OCR mistakes in the numbers", () => {
    expect(extractComposition("1OO% LINEN")).toBe("100% LINEN");
  });

  it("ignores percentages that aren't about fibres", () => {
    expect(extractComposition("Up to 30% off\nFree returns")).toBeNull();
  });

  it("returns null when there is nothing to find", () => {
    expect(extractComposition("WASH AT 30\nDO NOT TUMBLE DRY")).toBeNull();
  });
});

describe("shop page text", () => {
  it("drops the heading in front of the fibres but keeps part names", () => {
    expect(extractComposition("Koostumus ja hoito Materiaali: 95% polyesteri, 5% elastaani")).toBe("95% polyesteri, 5% elastaani");
    expect(extractComposition("Shell: 100% wool")).toBe("Shell: 100% wool");
  });
});

describe("fibres next to prices", () => {
  it("leaves sale tags out", () => {
    expect(extractComposition("39,99 € -30% Materiaali: 95% polyesteri, 5% elastaani")).toBe("95% polyesteri, 5% elastaani");
  });
});
