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

export interface Level {
  sku: string;
  onHand: number;
}

/** Balance for one sku, as at `asOf` if given. */
export function onHand(store: JsonStore, sku: string, asOf?: string): number {
  return store
    .movementsFor(sku)
    .filter((m) => (asOf ? atOrBefore(m.at, asOf) : true))
    .reduce((sum, m) => sum + m.quantity, 0);
}

/** Every sku with a balance, in sku order. */
export function levels(store: JsonStore, asOf?: string): Level[] {
  return store
    .items()
    .map((item) => ({
      sku: item.sku,
      onHand: store
        .movementsFor(item.sku)
        .filter((m) => (asOf ? atOrBefore(m.at, asOf) : true))
        .reduce((sum, m) => sum + m.quantity, 0),
    }))
    .sort((a, b) => a.sku.localeCompare(b.sku));
}
