import { describe, expect, it } from "vitest";

import {
  aggregateAnalyses,
  calculateAnalysis,
  calculateScenarios,
  maxPurchasePrice,
  sensitivityMatrix,
} from "@/calculations/finance";
import {
  analysisInputSchema,
  assumptionsSchema,
  defaultAssumptions,
} from "@/features/analyses/schema";
import { blankAnalysisInput, demoAnalysis } from "@/lib/demo-data";
import type { AnalysisInput } from "@/types/analysis";

const demo = demoAnalysis.input;

function zeroInput(overrides: Partial<AnalysisInput> = {}): AnalysisInput {
  return {
    ...blankAnalysisInput,
    contingencyPercent: 0,
    brokeragePercent: 0,
    months: 0,
    ...overrides,
  };
}

describe("composição financeira", () => {
  it("calcula aquisição, reforma, carregamento, venda, lucro e capital da demonstração", () => {
    expect(calculateAnalysis(demo)).toMatchObject({
      acquisition: 222_700,
      renovation: 33_000,
      contingency: 3_000,
      holding: 5_400,
      brokerage: 19_200,
      saleCosts: 20_700,
      investment: 261_100,
      profit: 38_200,
      capitalRequired: 281_800,
      breakEven: 279_361.7,
    });
  });

  it("calcula ROI sobre capital necessário e margem sobre revenda, com denominadores distintos", () => {
    const result = calculateAnalysis(demo);
    expect(result.roi).toBeCloseTo((38_200 / 281_800) * 100, 10);
    expect(result.margin).toBeCloseTo((38_200 / 320_000) * 100, 10);
    expect(result.annualizedRoi).toBeCloseTo(((1 + 38_200 / 281_800) ** 2 - 1) * 100, 10);
  });

  it("considera mobiliário, outros custos e tributos informados integralmente", () => {
    const result = calculateAnalysis({
      ...demo,
      acquisitionOther: 100,
      furniture: 200,
      renovationOther: 300,
      holdingOtherMonthly: 400,
      saleTaxes: 500,
    });
    expect(result.acquisition).toBe(222_800);
    expect(result.renovation).toBe(33_500);
    expect(result.holding).toBe(7_800);
    expect(result.saleCosts).toBe(21_200);
    expect(result.profit).toBe(34_700);
  });

  it("calcula a corretagem exclusivamente sobre o preço de revenda", () => {
    const input = zeroInput({ purchasePrice: 40_000, resalePrice: 100_000, brokeragePercent: 6.5 });
    expect(calculateAnalysis(input).brokerage).toBe(6_500);
    expect(calculateAnalysis({ ...input, purchasePrice: 80_000 }).brokerage).toBe(6_500);
  });

  it("evita resíduos binários nos totais monetários e arredonda custos a centavos", () => {
    const result = calculateAnalysis(
      zeroInput({
        purchasePrice: 0.1,
        itbi: 0.2,
        renovation: 0.1,
        contingencyPercent: 15,
        resalePrice: 1.05,
        brokeragePercent: 10,
      }),
    );
    expect(result.acquisition).toBe(0.3);
    expect(result.contingency).toBe(0.02);
    expect(result.brokerage).toBe(0.11);
    expect(result.investment).toBe(0.42);
    expect(result.profit).toBe(0.52);
  });

  it("não trata preço anunciado como custo de aquisição", () => {
    expect(calculateAnalysis({ ...demo, askingPrice: 990_000 })).toEqual(calculateAnalysis(demo));
  });
});

describe("break-even e preço máximo de compra", () => {
  it("inclui corretagem percentual e despesas fixas na solução de break-even", () => {
    const input = zeroInput({
      purchasePrice: 200_000,
      renovation: 20_000,
      saleOther: 2_000,
      saleTaxes: 6_000,
      brokeragePercent: 5,
      resalePrice: 300_000,
    });
    const result = calculateAnalysis(input);
    expect(result.breakEven).toBe(240_000);
    expect(calculateAnalysis({ ...input, resalePrice: result.breakEven! }).profit).toBe(0);
  });

  it("calcula o menor preço em centavos que cobre os custos arredondados", () => {
    const breakEven = calculateAnalysis(demo).breakEven!;
    const atBreakEven = calculateAnalysis({ ...demo, resalePrice: breakEven });
    expect(atBreakEven.profit).toBeGreaterThanOrEqual(0);
    expect(atBreakEven.profit).toBe(0);
    expect(calculateAnalysis({ ...demo, resalePrice: breakEven - 0.01 }).profit).toBeLessThan(0);
  });

  it("retorna investimento mais despesas fixas quando não há corretagem", () => {
    expect(calculateAnalysis({ ...demo, brokeragePercent: 0 }).breakEven).toBe(262_600);
  });

  it("não divide por zero quando a corretagem é de 100%", () => {
    expect(calculateAnalysis({ ...demo, brokeragePercent: 100 }).breakEven).toBeNull();
  });

  it("resolve algebricamente o preço máximo para ROI de 20%", () => {
    const maximum = maxPurchasePrice(demo, 20);
    expect(maximum).toBe(199_866.66);
    expect(calculateAnalysis({ ...demo, purchasePrice: maximum! }).roi).toBeGreaterThanOrEqual(20);
    expect(calculateAnalysis({ ...demo, purchasePrice: maximum! + 0.01 }).roi).toBeLessThan(20);
  });

  it.each([0, 5, 10, 20, 50, 100])(
    "preserva o ROI desejado de %s%% ao substituir a compra",
    (target) => {
      const maximum = maxPurchasePrice(demo, target);
      expect(maximum).not.toBeNull();
      const result = calculateAnalysis({ ...demo, purchasePrice: maximum! });
      expect(result.roi!).toBeGreaterThanOrEqual(target);
      expect(result.roi!).toBeLessThan(target + 0.0001);
    },
  );

  it("considera corretagem, tributos, aquisição e carregamento na compra máxima", () => {
    const input = zeroInput({
      purchasePrice: 10_000,
      itbi: 2_000,
      registry: 1_000,
      advisory: 500,
      acquisitionOther: 500,
      renovation: 20_000,
      contingencyPercent: 10,
      furniture: 1_000,
      renovationOther: 1_000,
      months: 4,
      condoMonthly: 500,
      resalePrice: 200_000,
      brokeragePercent: 5,
      saleOther: 1_000,
      saleTaxes: 3_000,
    });
    // 200000 / 1.2 - (10000 + 1000 + 3000) - (4000 + 24000 + 2000)
    expect(maxPurchasePrice(input, 20)).toBe(122_666.66);
    expect(calculateAnalysis({ ...input, purchasePrice: 122_666.66 }).roi).toBeGreaterThanOrEqual(
      20,
    );
  });

  it("retorna null quando nenhum preço não negativo consegue atingir o alvo", () => {
    expect(maxPurchasePrice({ ...demo, resalePrice: 20_000 }, 20)).toBeNull();
  });

  it("aceita compra zero quando há investimento em outros custos e o alvo é viável", () => {
    expect(maxPurchasePrice(zeroInput({ renovation: 100, resalePrice: 120 }), 20)).toBe(0);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])("recusa ROI alvo inválido: %s", (target) => {
    expect(maxPurchasePrice(demo, target)).toBeNull();
  });

  it("não apresenta compra máxima baseada em investimento zero", () => {
    expect(maxPurchasePrice(zeroInput(), 20)).toBeNull();
  });

  it("não sugere investimento zero quando o preço viável é inferior a um centavo", () => {
    expect(maxPurchasePrice(zeroInput({ resalePrice: 0.01 }), 100)).toBeNull();
  });
});

describe("cenários e sensibilidade", () => {
  it("aplica as premissas padrão sem modificar os dados de entrada", () => {
    const snapshot = structuredClone(demo);
    const scenarios = calculateScenarios(demo, defaultAssumptions);
    expect(scenarios.map((scenario) => scenario.key)).toEqual([
      "conservative",
      "base",
      "optimistic",
    ]);
    expect(scenarios[0].input).toMatchObject({
      resalePrice: 304_000,
      renovation: 34_500,
      months: 8,
    });
    expect(scenarios[0].result).toMatchObject({
      investment: 267_850,
      contingency: 3_450,
      profit: 16_410,
    });
    expect(scenarios[1].result).toEqual(calculateAnalysis(demo));
    expect(scenarios[2].input).toMatchObject({
      resalePrice: 336_000,
      renovation: 28_500,
      months: 5,
    });
    expect(scenarios[2].result).toMatchObject({
      investment: 258_550,
      contingency: 2_850,
      profit: 55_790,
    });
    expect(demo).toEqual(snapshot);
  });

  it("respeita premissas editáveis, recalculando reserva e corretagem", () => {
    const scenarios = calculateScenarios(demo, {
      conservative: { resalePercent: -10, renovationPercent: 20, monthsDelta: 3 },
      optimistic: { resalePercent: 8, renovationPercent: -10, monthsDelta: -2 },
    });
    expect(scenarios[0].input).toMatchObject({
      resalePrice: 288_000,
      renovation: 36_000,
      months: 9,
    });
    expect(scenarios[0].result.contingency).toBe(3_600);
    expect(scenarios[0].result.brokerage).toBe(17_280);
    expect(scenarios[2].input).toMatchObject({
      resalePrice: 345_600,
      renovation: 27_000,
      months: 4,
    });
  });

  it("mantém os custos fixos constantes ao variar a reforma base", () => {
    const scenarios = calculateScenarios(
      { ...demo, furniture: 5_000, renovationOther: 1_000 },
      defaultAssumptions,
    );
    expect(scenarios[0].result.renovation).toBe(43_950);
    expect(scenarios[2].result.renovation).toBe(37_350);
  });

  it("limita o prazo dos cenários a um mês, preservando o cenário base", () => {
    const scenarios = calculateScenarios({ ...demo, months: 0 }, defaultAssumptions);
    expect(scenarios[0].input.months).toBe(2);
    expect(scenarios[1].input.months).toBe(0);
    expect(scenarios[1].result.annualizedRoi).toBeNull();
    expect(scenarios[2].input.months).toBe(1);
  });

  it("gera uma matriz de 15 resultados com linha e coluna base coerentes", () => {
    const matrix = sensitivityMatrix(demo);
    expect(matrix).toHaveLength(15);
    expect(matrix[0]).toMatchObject({
      renovationPercent: 0,
      resalePercent: -10,
      result: { profit: 8_120 },
    });
    expect(matrix[2].result).toEqual(calculateAnalysis(demo));
    expect(matrix[14]).toMatchObject({
      renovationPercent: 20,
      resalePercent: 10,
      result: { profit: 61_680 },
    });
  });

  it("preserva prazo zero na matriz em vez de alterar o carregamento", () => {
    expect(sensitivityMatrix({ ...demo, months: 0 })[2].result.holding).toBe(0);
  });

  it("recusa premissas que gerariam valores negativos ou prazo fracionário", () => {
    expect(() =>
      calculateScenarios(demo, {
        ...defaultAssumptions,
        conservative: { resalePercent: -101, renovationPercent: 0, monthsDelta: 0 },
      }),
    ).toThrow(RangeError);
    expect(() =>
      calculateScenarios(demo, {
        ...defaultAssumptions,
        optimistic: { resalePercent: 0, renovationPercent: 0, monthsDelta: 1.5 },
      }),
    ).toThrow(RangeError);
  });
});

describe("valores de fronteira", () => {
  it("retorna resultados definidos para campos zerados sem NaN ou Infinity", () => {
    const result = calculateAnalysis(zeroInput());
    expect(result).toMatchObject({
      investment: 0,
      profit: 0,
      roi: null,
      margin: null,
      annualizedRoi: null,
      breakEven: 0,
      capitalRequired: 0,
    });
    expect(Object.values(result).every((value) => value === null || Number.isFinite(value))).toBe(
      true,
    );
  });

  it("preserva prejuízos e ROI negativo sem classificar a oportunidade", () => {
    const result = calculateAnalysis(
      zeroInput({ purchasePrice: 100, resalePrice: 80, months: 12 }),
    );
    expect(result.profit).toBe(-20);
    expect(result.roi).toBe(-20);
    expect(result.margin).toBe(-25);
    expect(result.annualizedRoi).toBe(-20);
  });

  it("retorna null para margem com revenda zero e aceita ROI de -100%", () => {
    const result = calculateAnalysis(zeroInput({ purchasePrice: 100, months: 6 }));
    expect(result.margin).toBeNull();
    expect(result.roi).toBe(-100);
    expect(result.annualizedRoi).toBe(-100);
  });

  it("inclui tributos no capital e mantém o limite de perda em -100%", () => {
    const result = calculateAnalysis(zeroInput({ purchasePrice: 100, saleTaxes: 10, months: 6 }));
    expect(result.profit).toBe(-110);
    expect(result.capitalRequired).toBe(110);
    expect(result.roi).toBe(-100);
    expect(result.annualizedRoi).toBe(-100);
  });

  it("não anualiza prazo zero", () => {
    const result = calculateAnalysis({ ...demo, months: 0 });
    expect(result.holding).toBe(0);
    expect(result.annualizedRoi).toBeNull();
    expect(result.roi).not.toBeNull();
  });

  it.each(["purchasePrice", "renovation", "months", "saleTaxes", "brokeragePercent"] as const)(
    "rejeita valor negativo em %s",
    (field) => {
      expect(() => calculateAnalysis({ ...demo, [field]: -1 })).toThrow(RangeError);
    },
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "rejeita valor não finito: %s",
    (value) => {
      expect(() => calculateAnalysis({ ...demo, resalePrice: value })).toThrow(RangeError);
    },
  );

  it("rejeita prazo fracionário e percentuais acima do limite", () => {
    expect(() => calculateAnalysis({ ...demo, months: 1.5 })).toThrow(RangeError);
    expect(() => calculateAnalysis({ ...demo, brokeragePercent: 101 })).toThrow(RangeError);
    expect(() => calculateAnalysis({ ...demo, contingencyPercent: 101 })).toThrow(RangeError);
  });
});

describe("agregação e validação", () => {
  it("trata dashboard vazio", () => {
    expect(aggregateAnalyses([])).toEqual({
      count: 0,
      capital: 0,
      profit: 0,
      averageRoi: null,
      averageMargin: null,
      averageMonths: null,
    });
  });

  it("agrega capital conservador, lucro e média aritmética dos ROIs válidos", () => {
    const second = {
      ...demoAnalysis,
      id: "second",
      input: zeroInput({ purchasePrice: 100, resalePrice: 120 }),
    };
    const zero = { ...demoAnalysis, id: "zero", input: zeroInput() };
    const aggregate = aggregateAnalyses([demoAnalysis, second, zero]);
    expect(aggregate.count).toBe(3);
    expect(aggregate.capital).toBe(281_900);
    expect(aggregate.profit).toBe(38_220);
    expect(aggregate.averageRoi).toBeCloseTo(((38_200 / 281_800) * 100 + 20) / 2, 10);
    expect(aggregate.averageMonths).toBe(2);
    expect(aggregate.averageMargin).not.toBeNull();
  });

  it("valida a demonstração e as premissas padrão", () => {
    expect(analysisInputSchema.safeParse(demo).success).toBe(true);
    expect(assumptionsSchema.safeParse(defaultAssumptions).success).toBe(true);
    expect(demoAnalysis.isDemo).toBe(true);
  });

  it("exige dados identificadores e prazo positivo no formulário", () => {
    expect(analysisInputSchema.safeParse(blankAnalysisInput).success).toBe(false);
    expect(analysisInputSchema.safeParse({ ...demo, months: 0 }).success).toBe(false);
    expect(analysisInputSchema.safeParse({ ...demo, name: " " }).success).toBe(false);
  });

  it("rejeita valores negativos e não finitos também na validação do formulário", () => {
    expect(analysisInputSchema.safeParse({ ...demo, saleTaxes: -1 }).success).toBe(false);
    expect(analysisInputSchema.safeParse({ ...demo, purchasePrice: Number.NaN }).success).toBe(
      false,
    );
    expect(
      assumptionsSchema.safeParse({
        ...defaultAssumptions,
        conservative: { resalePercent: -200, renovationPercent: 0, monthsDelta: 0 },
      }).success,
    ).toBe(false);
  });

  it("exige centavos inteiros nos valores monetários do formulário", () => {
    expect(analysisInputSchema.safeParse({ ...demo, purchasePrice: 0.001 }).success).toBe(false);
    expect(analysisInputSchema.safeParse({ ...demo, resalePrice: 0.001 }).success).toBe(false);
    expect(analysisInputSchema.safeParse({ ...demo, saleOther: 0.005 }).success).toBe(false);
    expect(analysisInputSchema.safeParse({ ...demo, saleOther: 123.45 }).success).toBe(true);
    expect(
      analysisInputSchema.safeParse({ ...demo, purchasePrice: 999_999_999_999.99 }).success,
    ).toBe(true);
  });
});
