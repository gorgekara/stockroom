import type { JsonStore } from "../store/json-store.ts";
import { levels } from "../domain/stock.ts";
import { byTime, daysBetween } from "../util/dates.ts";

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
