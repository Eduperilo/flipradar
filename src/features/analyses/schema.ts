import { z } from "zod";

import { PROPERTY_TYPES, type ScenarioAssumptions } from "@/types/analysis";

const money = z
  .number({ error: "Informe um valor numérico válido." })
  .finite("Informe um valor válido.")
  .min(0, "O valor não pode ser negativo.")
  .multipleOf(0.01, "Use no máximo duas casas decimais para valores em reais.")
  .max(1_000_000_000_000, "Informe um valor de até R$ 1 trilhão.");

const percentage = z
  .number({ error: "Informe um percentual válido." })
  .finite("Informe um percentual válido.")
  .min(0, "O percentual não pode ser negativo.")
  .max(100, "O percentual deve ser de até 100%.");

export const analysisInputSchema = z.object({
  name: z
    .string({ error: "Informe um nome válido." })
    .trim()
    .min(2, "Dê um nome à oportunidade.")
    .max(120, "Use até 120 caracteres."),
  city: z
    .string({ error: "Informe uma cidade válida." })
    .trim()
    .min(2, "Informe a cidade.")
    .max(100, "Use até 100 caracteres."),
  neighborhood: z
    .string({ error: "Informe um bairro válido." })
    .trim()
    .min(2, "Informe o bairro.")
    .max(100, "Use até 100 caracteres."),
  propertyType: z.enum(PROPERTY_TYPES, { error: "Selecione um tipo de imóvel válido." }),
  area: z
    .number({ error: "Informe uma área válida." })
    .finite("Informe uma área válida.")
    .positive("Informe uma área maior que zero.")
    .max(10_000_000, "A área máxima é de 10 milhões de m²."),
  askingPrice: money,
  purchasePrice: money.positive("Informe um preço de compra maior que zero."),
  itbi: money,
  registry: money,
  advisory: money,
  acquisitionOther: money,
  renovation: money,
  contingencyPercent: percentage,
  furniture: money,
  renovationOther: money,
  months: z
    .number({ error: "Informe um prazo válido." })
    .int("Use um número inteiro de meses.")
    .min(1, "O prazo mínimo é de 1 mês.")
    .max(600, "O prazo máximo é de 600 meses."),
  condoMonthly: money,
  iptuMonthly: money,
  utilitiesMonthly: money,
  holdingOtherMonthly: money,
  resalePrice: money.positive("Informe um preço de revenda maior que zero."),
  brokeragePercent: percentage.lt(100, "A corretagem deve ser menor que 100%."),
  saleOther: money,
  saleTaxes: money,
});

const scenarioAdjustmentSchema = z.object({
  resalePercent: z
    .number({ error: "Informe uma variação válida." })
    .finite("Informe uma variação válida.")
    .min(-100, "A variação mínima é -100%.")
    .max(1_000, "A variação máxima é 1.000%."),
  renovationPercent: z
    .number({ error: "Informe uma variação válida." })
    .finite("Informe uma variação válida.")
    .min(-100, "A variação mínima é -100%.")
    .max(1_000, "A variação máxima é 1.000%."),
  monthsDelta: z
    .number({ error: "Informe um prazo válido." })
    .int("Use um número inteiro de meses.")
    .min(-600, "A variação mínima é de -600 meses.")
    .max(600, "A variação máxima é de 600 meses."),
});

export const assumptionsSchema = z.object({
  conservative: scenarioAdjustmentSchema,
  optimistic: scenarioAdjustmentSchema,
});

export const defaultAssumptions: ScenarioAssumptions = {
  conservative: { resalePercent: -5, renovationPercent: 15, monthsDelta: 2 },
  optimistic: { resalePercent: 5, renovationPercent: -5, monthsDelta: -1 },
};
