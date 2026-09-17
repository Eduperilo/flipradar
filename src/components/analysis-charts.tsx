"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency, formatPercent } from "@/lib/format";
import type { AnalysisResult, ScenarioResult } from "@/types/analysis";

const palette = {
  acquisition: "#244d43",
  renovation: "#6c9380",
  holding: "#e5ad78",
  sale: "#cedbcf",
};

const tooltipStyle = {
  background: "#ffffff",
  border: "1px solid #e3e9e4",
  borderRadius: 12,
  padding: "10px 14px",
  color: "#23382f",
  fontSize: 12,
  boxShadow: "0 8px 24px rgba(25, 52, 39, 0.08)",
};

export function CapitalChart({ result }: { result: AnalysisResult }) {
  const data = [
    { name: "Aquisição", value: result.acquisition, color: palette.acquisition },
    { name: "Reforma", value: result.renovation, color: palette.renovation },
    { name: "Carregamento", value: result.holding, color: palette.holding },
    { name: "Venda", value: result.saleCosts, color: palette.sale },
  ];

  return (
    <div className="chart-container capital-chart">
      <div
        className="chart-donut-wrap"
        role="img"
        aria-label={`Composição do capital necessário: ${data.map((item) => `${item.name}, ${formatCurrency(item.value)}`).join("; ")}. Total: ${formatCurrency(result.capitalRequired)}.`}
      >
        {result.capitalRequired > 0 ? (
          <ResponsiveContainer
            width="100%"
            height={230}
            minWidth={0}
            minHeight={230}
            initialDimension={{ width: 320, height: 230 }}
          >
            <PieChart accessibilityLayer>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius="67%"
                outerRadius="89%"
                paddingAngle={3}
                cornerRadius={5}
                stroke="none"
                startAngle={90}
                endAngle={-270}
                isAnimationActive={false}
              >
                {data.map((item) => (
                  <Cell key={item.name} fill={item.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value, name) => [formatCurrency(Number(value)), name]}
                isAnimationActive={false}
              />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="chart-empty-ring" aria-hidden="true" />
        )}
        <div className="chart-donut-center" aria-hidden="true">
          <span>Capital necessário</span>
          <strong>{formatCurrency(result.capitalRequired)}</strong>
        </div>
      </div>

      <ul className="chart-legend" aria-label="Custos por categoria">
        {data.map((item) => (
          <li key={item.name}>
            <span className="chart-legend-label">
              <span
                className="chart-legend-dot"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              {item.name}
            </span>
            <strong>{formatCurrency(item.value)}</strong>
          </li>
        ))}
      </ul>
      <p className="chart-footnote">
        O capital necessário inclui os custos da venda. O investimento total considera aquisição,
        reforma e carregamento.
      </p>
    </div>
  );
}

type ScenarioTooltipProps = {
  active?: boolean;
  payload?: readonly { payload?: { name: string; roi: number | null; profit: number } }[];
};

function ScenarioTooltip({ active, payload }: ScenarioTooltipProps) {
  const scenario = payload?.[0]?.payload;
  if (!active || !scenario) return null;
  return (
    <div className="chart-tooltip" style={tooltipStyle}>
      <strong>{scenario.name}</strong>
      <p>ROI: {formatPercent(scenario.roi)}</p>
      <p>Lucro estimado: {formatCurrency(scenario.profit)}</p>
    </div>
  );
}

export function ScenarioChart({ scenarios }: { scenarios: ScenarioResult[] }) {
  const scenarioColors = {
    conservative: palette.holding,
    base: palette.acquisition,
    optimistic: palette.renovation,
  };
  const data = scenarios.map((scenario) => ({
    name: scenario.label,
    roi: scenario.result.roi,
    profit: scenario.result.profit,
    color: scenarioColors[scenario.key],
  }));

  return (
    <div className="chart-container scenario-chart">
      <p className="chart-axis-label">ROI estimado por cenário</p>
      <div
        role="img"
        aria-label={`Comparação de ROI: ${data.map((scenario) => `${scenario.name}, ${formatPercent(scenario.roi)}`).join("; ")}.`}
      >
        <ResponsiveContainer
          width="100%"
          height={250}
          minWidth={0}
          minHeight={250}
          initialDimension={{ width: 420, height: 250 }}
        >
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 12, right: 22, bottom: 8, left: 0 }}
            barSize={27}
            accessibilityLayer
          >
            <CartesianGrid horizontal={false} stroke="#e8eee9" strokeDasharray="4 4" />
            <XAxis
              type="number"
              tickFormatter={(value: number) => formatPercent(value)}
              tick={{ fill: "#77837c", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickCount={5}
              tickMargin={10}
            />
            <YAxis
              dataKey="name"
              type="category"
              tick={{ fill: "#5b6b62", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={92}
              tickMargin={8}
            />
            <ReferenceLine x={0} stroke="#b8c8bd" />
            <Tooltip
              content={<ScenarioTooltip />}
              cursor={{ fill: "#f3f6f2" }}
              isAnimationActive={false}
            />
            <Bar dataKey="roi" name="ROI" radius={[0, 5, 5, 0]} isAnimationActive={false}>
              {data.map((scenario) => (
                <Cell key={scenario.name} fill={scenario.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Retorno e lucro por cenário</caption>
        <thead>
          <tr>
            <th scope="col">Cenário</th>
            <th scope="col">ROI</th>
            <th scope="col">Lucro estimado</th>
          </tr>
        </thead>
        <tbody>
          {data.map((scenario) => (
            <tr key={scenario.name}>
              <th scope="row">{scenario.name}</th>
              <td>{formatPercent(scenario.roi)}</td>
              <td>{formatCurrency(scenario.profit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="chart-footnote">
        As premissas de cada cenário podem ser ajustadas. Os retornos apresentados são estimativas
        da operação.
      </p>
    </div>
  );
}
