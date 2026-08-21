import type { Page } from "../util/paginate.ts";
import { formatMoney } from "../util/money.ts";
import type { LowStockRow } from "./low-stock.ts";
import type { Valuation } from "./valuation.ts";
import type { VarianceResult } from "./variance.ts";

export function renderLowStock(page: Page<LowStockRow>): string {
  if (page.rows.length === 0) return "Nothing below its reorder level.";

  const lines = page.rows.map(
    (r) =>
      `${r.sku.padEnd(12)} ${r.name.slice(0, 28).padEnd(30)} ${String(r.onHand).padStart(6)} / ${String(r.reorderLevel).padEnd(6)} short ${r.shortBy}`,
  );

  lines.push("", `page ${page.page} of ${page.totalPages}, ${page.total} rows`);
  return lines.join("\n");
}

export function renderValuation(result: Valuation | null): string {
  if (!result) return "Nothing to value.";

  const lines = result.rows.map(
    (r) =>
      `${r.sku.padEnd(12)} ${String(r.onHand).padStart(6)} @ ${formatMoney(r.unitValue).padStart(10)} = ${formatMoney(r.totalValue).padStart(12)}`,
  );

  lines.push("", `${result.rows.length} skus, total ${formatMoney(result.total)} (${result.method})`);
  return lines.join("\n");
}

export function renderVariance(result: VarianceResult): string {
  if (!result.ok) return `Cannot report: ${result.error}`;
  if (result.rows!.length === 0) return `Stock take ${result.takeId}: no variance.`;

  const lines = result.rows!.map(
    (r) =>
      `${r.sku.padEnd(12)} expected ${String(r.expected).padStart(6)} counted ${String(r.counted).padStart(6)} ${r.variance > 0 ? "+" : ""}${r.variance} (${formatMoney(r.valueAtRisk)})`,
  );

  lines.push(
    "",
    `${result.rows!.length} skus adrift on ${result.day}, net ${result.netVariance} units, ${formatMoney(result.netValue!)}`,
  );
  return lines.join("\n");
}
