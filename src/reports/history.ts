import type { JsonStore } from "../store/json-store.ts";
import { loadConfig } from "../config.ts";
import { paginate, type Page } from "../util/paginate.ts";
import { dayKey, byTime } from "../util/dates.ts";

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
