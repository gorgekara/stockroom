import type { JsonStore } from "../store/json-store.ts";
import { onHand, averageCost } from "../domain/stock.ts";
import { roundCents } from "../util/money.ts";
import { dayKey, atOrBefore } from "../util/dates.ts";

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
