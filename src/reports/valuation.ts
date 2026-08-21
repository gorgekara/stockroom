import type { JsonStore } from "../store/json-store.ts";
import { loadConfig } from "../config.ts";
import { levels } from "../domain/stock.ts";
import { roundCents } from "../util/money.ts";

export interface ValuationRow {
  sku: string;
  name: string;
  onHand: number;
  unitValue: number;
  totalValue: number;
}

export interface Valuation {
  asOf: string;
  method: string;
  rows: ValuationRow[];
  total: number;
}

/**
 * What the stock on the shelf is worth.
 *
 * Returns null rather than throwing when there is nothing to value, because the
 * CLI prints "nothing to value" and the HTTP handler wants a 204, and neither
 * of them wanted a try/catch around a normal Tuesday.
 */
export function valuation(store: JsonStore, asOf?: string): Valuation | null {
  const config = loadConfig();
  const at = asOf ?? new Date().toISOString();
  const items = new Map(store.items().map((i) => [i.sku, i]));

  const rows: ValuationRow[] = [];

  for (const level of levels(store, at)) {
    if (level.onHand <= 0) continue;

    const item = items.get(level.sku)!;
    const unitValue =
      config.valuationMethod === "list" ? item.unitCost : level.averageCost;

    rows.push({
      sku: level.sku,
      name: item.name,
      onHand: level.onHand,
      unitValue,
      totalValue: roundCents(level.onHand * unitValue),
    });
  }

  if (rows.length === 0) return null;

  return {
    asOf: at,
    method: config.valuationMethod,
    rows,
    total: rows.reduce((sum, r) => sum + r.totalValue, 0),
  };
}
