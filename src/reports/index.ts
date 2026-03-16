/**
 * Reports.
 */

import type { Item } from "../types.ts";
import type { JsonStore } from "../store/json-store.ts";
import { loadConfig } from "../config.ts";
import { levels, onHand } from "../domain/stock.ts";
import { paginate, type Page } from "../util/paginate.ts";
import { byTime } from "../util/dates.ts";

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

