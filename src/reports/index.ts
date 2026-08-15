/**
 * Reports.
 *
 * All of them, in one file. It was two functions in March.
 */

import type { Item, Movement, StockTake } from "../types.ts";
import type { JsonStore } from "../store/json-store.ts";
import { loadConfig } from "../config.ts";
import { levels, onHand, averageCost, belowReorder } from "../domain/stock.ts";
import { paginate, type Page } from "../util/paginate.ts";
import { formatMoney, roundCents } from "../util/money.ts";
import { dayKey, byTime, daysBetween, atOrBefore } from "../util/dates.ts";

/* ------------------------------------------------------------------ */
/* low stock                                                           */
/* ------------------------------------------------------------------ */

export interface LowStockRow {
  sku: string;
  name: string;
  bin: string;
  onHand: number;
  reorderLevel: number;
  shortBy: number;
  lastReceived: string | null;
}

export function lowStock(store: JsonStore, page = 1): Page<LowStockRow> {
  const config = loadConfig();
  const items = new Map(store.items().map((i) => [i.sku, i]));

  const rows = belowReorder(store).map((level) => {
    const item = items.get(level.sku)!;
    const receipts = store
      .movementsFor(level.sku)
      .filter((m) => m.kind === "receipt")
      .sort(byTime);

    return {
      sku: item.sku,
      name: item.name,
      bin: item.bin,
      onHand: level.onHand,
      reorderLevel: item.reorderLevel,
      shortBy: item.reorderLevel - level.onHand,
      lastReceived: receipts.length ? receipts[receipts.length - 1].at : null,
    };
  });

  return paginate(rows, page, config.pageSize);
}

/* ------------------------------------------------------------------ */
/* valuation                                                           */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* stock take variance                                                 */
/* ------------------------------------------------------------------ */

export interface VarianceRow {
  sku: string;
  name: string;
  expected: number;
  counted: number;
  variance: number;
  valueAtRisk: number;
}

export interface VarianceResult {
  ok: boolean;
  error?: string;
  takeId?: string;
  /** The day the count was taken, as "YYYY-MM-DD". */
  day?: string;
  rows?: VarianceRow[];
  netVariance?: number;
  netValue?: number;
}

/**
 * What the count found against what the ledger says should be there.
 *
 * This one reports failure in the return value instead of throwing, which is a
 * third convention in a file that already has two. It is the newest of the
 * three and the one the HTTP layer is easiest to write against; the other two
 * have not been changed to match because every caller would have to change with
 * them.
 */
export function variance(store: JsonStore, takeId: string): VarianceResult {
  const take = store.stockTakes().find((t) => t.id === takeId);
  if (!take) return { ok: false, error: `no such stock take: ${takeId}` };
  if (take.lines.length === 0) {
    return { ok: false, error: `stock take ${takeId} counted nothing` };
  }

  const items = new Map(store.items().map((i) => [i.sku, i]));
  const rows: VarianceRow[] = [];

  for (const line of take.lines) {
    const item = items.get(line.sku);
    if (!item) {
      return { ok: false, error: `stock take ${takeId} counted unknown sku ${line.sku}` };
    }

    const expected = onHand(store, line.sku, take.at);
    const drift = line.counted - expected;
    const cost = averageCost(
      store.movementsFor(line.sku).filter((m) => atOrBefore(m.at, take.at)),
    );

    rows.push({
      sku: line.sku,
      name: item.name,
      expected,
      counted: line.counted,
      variance: drift,
      valueAtRisk: roundCents(drift * cost),
    });
  }

  const withDrift = rows.filter((r) => r.variance !== 0);

  return {
    ok: true,
    takeId,
    day: dayKey(take.at),
    rows: withDrift.sort((a, b) => Math.abs(b.valueAtRisk) - Math.abs(a.valueAtRisk)),
    netVariance: withDrift.reduce((sum, r) => sum + r.variance, 0),
    netValue: withDrift.reduce((sum, r) => sum + r.valueAtRisk, 0),
  };
}

/* ------------------------------------------------------------------ */
/* movement history                                                    */
/* ------------------------------------------------------------------ */

export interface HistoryRow {
  id: string;
  at: string;
  day: string;
  kind: string;
  quantity: number;
  balance: number;
  reference: string;
}

/**
 * Every movement for one sku, oldest first, with the running balance.
 *
 * Throws on an unknown sku. That is the oldest convention in the file.
 */
export function history(store: JsonStore, sku: string, page = 1): Page<HistoryRow> {
  const config = loadConfig();
  if (!store.item(sku)) throw new Error(`no such sku: ${sku}`);

  let balance = 0;
  const rows = store
    .movementsFor(sku)
    .sort(byTime)
    .map((m) => {
      balance += m.quantity;
      return {
        id: m.id,
        at: m.at,
        day: dayKey(m.at),
        kind: m.kind,
        quantity: m.quantity,
        balance,
        reference: m.reference,
      };
    });

  return paginate(rows, page, config.pageSize);
}

/* ------------------------------------------------------------------ */
/* ageing                                                              */
/* ------------------------------------------------------------------ */

export interface AgeingRow {
  sku: string;
  name: string;
  onHand: number;
  daysSinceMovement: number;
  bucket: "0-30" | "31-90" | "91-180" | "180+";
}

/** Stock that has not moved. The buckets are the ones the auditor asked for. */
export function ageing(store: JsonStore, asOf?: string): AgeingRow[] {
  const at = asOf ?? new Date().toISOString();
  const items = new Map(store.items().map((i) => [i.sku, i]));
  const rows: AgeingRow[] = [];

  for (const level of levels(store, at)) {
    if (level.onHand <= 0) continue;

    const item = items.get(level.sku)!;
    const moves = store.movementsFor(level.sku).sort(byTime);
    const last = moves.length ? moves[moves.length - 1].at : at;
    const days = daysBetween(last, at);

    rows.push({
      sku: level.sku,
      name: item.name,
      onHand: level.onHand,
      daysSinceMovement: days,
      bucket: days <= 30 ? "0-30" : days <= 90 ? "31-90" : days <= 180 ? "91-180" : "180+",
    });
  }

  return rows.sort((a, b) => b.daysSinceMovement - a.daysSinceMovement);
}

/* ------------------------------------------------------------------ */
/* csv                                                                 */
/* ------------------------------------------------------------------ */

function escapeCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv<T extends object>(rows: T[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(",")];

  for (const row of rows) {
    const cells = row as Record<string, unknown>;
    lines.push(headers.map((h) => escapeCell(cells[h])).join(","));
  }

  return lines.join("\n") + "\n";
}

/* ------------------------------------------------------------------ */
/* text rendering, for the cli                                         */
/* ------------------------------------------------------------------ */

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
