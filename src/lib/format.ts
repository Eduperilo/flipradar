const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const preciseCurrency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
});
const percentage = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const scientificPercentage = new Intl.NumberFormat("pt-BR", {
  notation: "scientific",
  maximumFractionDigits: 2,
});
export function formatCurrency(value: number, precise = false) {
  // Keep whole amounts concise, but never discard monetary cents or display -R$ 0.
  const normalized = Object.is(value, -0) ? 0 : value;
  return (precise || !Number.isInteger(normalized) ? preciseCurrency : currency).format(normalized);
}
export function formatPercent(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "Não definido";
  const normalized = Object.is(value, -0) ? 0 : value;
  const magnitude = Math.abs(normalized);
  const formatter =
    magnitude >= 1_000_000 || (magnitude > 0 && magnitude < 0.05)
      ? scientificPercentage
      : percentage;
  return `${formatter.format(normalized)}%`;
}
export function formatNumber(value: number) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value);
}
export function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
export function formatCompact(value: number) {
  return new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 0 }).format(
    value,
  );
}
