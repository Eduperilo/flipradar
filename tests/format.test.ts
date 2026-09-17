import { describe, expect, it } from "vitest";
import { formatCurrency, formatPercent } from "@/lib/format";
const text = (value: string) => value.replaceAll("\u00a0", " ");
describe("formatação financeira contextual", () => {
  it.each([
    [-0.01, "-R$ 0,01"],
    [0.01, "R$ 0,01"],
    [38200, "R$ 38.200"],
    [38200.01, "R$ 38.200,01"],
    [-0, "R$ 0"],
  ] as const)("preserva valor %s sem zero negativo", (value, expected) => {
    expect(text(formatCurrency(value))).toBe(expected);
  });
  it("permite precisão explícita para equilíbrio e compra máxima", () => {
    expect(text(formatCurrency(100, true))).toBe("R$ 100,00");
    expect(text(formatCurrency(199866.66, true))).toBe("R$ 199.866,66");
  });
  it.each([1e170, 9999999999999900, -0.000003, 0.000005])(
    "limita extensão do percentual %s sem ocultar seu sinal",
    (value) => {
      const formatted = formatPercent(value);
      expect(formatted.length).toBeLessThan(20);
      expect(formatted).toContain("E");
      expect(formatted.startsWith("-")).toBe(value < 0);
    },
  );
  it("preserva porcentagens usuais e valores indefinidos", () => {
    expect(formatPercent(13.555713)).toBe("13,6%");
    expect(formatPercent(-0)).toBe("0,0%");
    expect(formatPercent(null)).toBe("Não definido");
    expect(formatPercent(Infinity)).toBe("Não definido");
  });
});
