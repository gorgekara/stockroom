/**
 * Stock levels, derived from the movement ledger rather than stored.
 *
 * Nothing writes a balance down. Every number in the reports is the sum of the
 * movements up to some moment, which means a stock take that disagrees with the
 * ledger is a fact about the warehouse rather than a bug in here - and it also
 * means the whole history is replayable, which is what made the March
 * reconciliation possible at all.
 */

import type { Movement } from "../types.ts";
import type { JsonStore } from "../store/json-store.ts";
import { atOrBefore, byTime } from "../util/dates.ts";
import { roundCents } from "../util/money.ts";

export interface Level {
  sku: string;
  onHand: number;
  /** Weighted average cost per unit, in cents. */
  averageCost: number;
}

/** Balance for one sku, as at `asOf` if given. */
export function onHand(store: JsonStore, sku: string, asOf?: string): number {
  return store
    .movementsFor(sku)
    .filter((m) => (asOf ? atOrBefore(m.at, asOf) : true))
    .reduce((sum, m) => sum + m.quantity, 0);
}

/**
 * Weighted average cost.
 *
 * Receipts move the average. Picks consume at the average and leave it where it
 * is, which is the whole point of the method: what you paid for the units still
 * on the shelf does not change because some of them left.
 */
export function averageCost(movements: Movement[]): number {
  let units = 0;
  let value = 0;

  for (const movement of [...movements].sort(byTime)) {
    if (movement.quantity > 0) {
      units += movement.quantity;
      value += movement.quantity * movement.unitCost;
    } else {
      const average = units > 0 ? value / units : 0;
      units += movement.quantity;
      value += movement.quantity * average;
    }

    if (units <= 0) {
      units = 0;
      value = 0;
    }
  }

  return units > 0 ? roundCents(value / units) : 0;
}

/** Every sku with a balance, in sku order. */
export function levels(store: JsonStore, asOf?: string): Level[] {
  return store
    .items()
    .map((item) => {
      const movements = store
        .movementsFor(item.sku)
        .filter((m) => (asOf ? atOrBefore(m.at, asOf) : true));

      return {
        sku: item.sku,
        onHand: movements.reduce((sum, m) => sum + m.quantity, 0),
        averageCost: averageCost(movements),
      };
    })
    .sort((a, b) => a.sku.localeCompare(b.sku));
}

/** Skus at or below their reorder level, worst first. */
export function belowReorder(store: JsonStore): Level[] {
  const byLevel = new Map(levels(store).map((l) => [l.sku, l]));

  return store
    .items()
    .filter((item) => !item.discontinued)
    .map((item) => ({ item, level: byLevel.get(item.sku)! }))
    .filter(({ item, level }) => level.onHand <= item.reorderLevel)
    .sort((a, b) => a.level.onHand - b.level.onHand)
    .map(({ level }) => level);
}
