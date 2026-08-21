#!/usr/bin/env node

import { loadConfig } from "../config.ts";
import { JsonStore } from "../store/json-store.ts";
import { createItem, discontinue, searchItems, ValidationError } from "../domain/items.ts";
import { record, pick } from "../domain/movements.ts";
import { onHand, levels } from "../domain/stock.ts";
import {
  lowStock,
  valuation,
  variance,
  history,
  ageing,
  toCsv,
  renderLowStock,
  renderValuation,
  renderVariance,
} from "../reports/index.ts";
import { formatMoney } from "../util/money.ts";
import { parseArgs, flagNumber } from "./args.ts";

const USAGE = `stockroom - inventory for a small warehouse

  stockroom items [query]              list or search items
  stockroom add <sku> <name>           add an item (--unit --cost --bin --reorder)
  stockroom discontinue <sku>          stop reordering an item
  stockroom receive <sku> <qty>        record a receipt (--ref --cost)
  stockroom pick <sku> <qty>           record a pick (--ref)
  stockroom writeoff <sku> <qty>       write stock off (--reason)
  stockroom onhand <sku>               balance for one sku
  stockroom levels                     balance for everything
  stockroom low                        below reorder level (--page)
  stockroom value                      what the stock is worth (--as-of)
  stockroom stocktake <take-id>        variance for a stock take
  stockroom history <sku>              movements for one sku (--page)
  stockroom ageing                     stock that has not moved
  stockroom export <report>            csv to stdout: low, value, ageing
`;

function main(argv: string[]): number {
  const { command, positional, flags } = parseArgs(argv);
  const config = loadConfig();
  const store = new JsonStore(config.dataFile);

  switch (command) {
    case "items": {
      const rows = searchItems(store, positional[0] ?? "");
      if (rows.length === 0) {
        console.log("No items match.");
        return 0;
      }
      for (const item of rows) {
        console.log(
          `${item.sku.padEnd(12)} ${item.name.slice(0, 34).padEnd(36)} ${item.bin.padEnd(8)} ${formatMoney(item.unitCost).padStart(10)}${item.discontinued ? "  (discontinued)" : ""}`,
        );
      }
      return 0;
    }

    case "add": {
      const item = createItem(store, {
        sku: positional[0],
        name: positional.slice(1).join(" "),
        unit: String(flags.unit ?? "each"),
        unitCost: flagNumber(flags, "cost", 0),
        reorderLevel: flagNumber(flags, "reorder", 0),
        bin: String(flags.bin ?? ""),
        tags: typeof flags.tags === "string" ? flags.tags.split(",") : [],
      });
      store.save();
      console.log(`Added ${item.sku}.`);
      return 0;
    }

    case "discontinue": {
      const item = discontinue(store, positional[0]);
      store.save();
      console.log(`${item.sku} discontinued.`);
      return 0;
    }

    case "receive": {
      const movement = record(store, {
        sku: positional[0],
        kind: "receipt",
        quantity: Number(positional[1]),
        unitCost: typeof flags.cost === "string" ? Number(flags.cost) : undefined,
        reference: String(flags.ref ?? "manual"),
      });
      store.save();
      console.log(`${movement.id}: received ${movement.quantity} of ${movement.sku}.`);
      return 0;
    }

    case "pick": {
      const movement = pick(store, {
        sku: positional[0],
        quantity: Number(positional[1]),
        reference: String(flags.ref ?? "manual"),
      });
      store.save();
      console.log(`${movement.id}: picked ${-movement.quantity} of ${movement.sku}.`);
      return 0;
    }

    case "writeoff": {
      const quantity = Number(positional[1]);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        console.error("quantity: write off a positive number of units");
        return 2;
      }
      /*
       * Negated here, not by the caller. `writeoff BOLT-M8 5` reads the way a
       * person says it, and the ledger is the only place the sign belongs.
       */
      const movement = record(store, {
        sku: positional[0],
        kind: "adjustment",
        quantity: -quantity,
        reference: String(flags.ref ?? "writeoff"),
        note: typeof flags.reason === "string" ? flags.reason : undefined,
      });
      store.save();
      console.log(
        `${movement.id}: wrote off ${-movement.quantity} of ${movement.sku}` +
          (movement.note ? ` (${movement.note})` : ""),
      );
      return 0;
    }

    case "onhand": {
      console.log(String(onHand(store, positional[0])));
      return 0;
    }

    case "levels": {
      for (const level of levels(store)) {
        console.log(
          `${level.sku.padEnd(12)} ${String(level.onHand).padStart(8)} @ ${formatMoney(level.averageCost)}`,
        );
      }
      return 0;
    }

    case "low":
      console.log(renderLowStock(lowStock(store, flagNumber(flags, "page", 1))));
      return 0;

    case "value":
      console.log(
        renderValuation(
          valuation(store, typeof flags["as-of"] === "string" ? flags["as-of"] : undefined),
        ),
      );
      return 0;

    case "stocktake": {
      const result = variance(store, positional[0]);
      console.log(renderVariance(result));
      return result.ok ? 0 : 1;
    }

    case "history": {
      const page = history(store, positional[0], flagNumber(flags, "page", 1));
      for (const row of page.rows) {
        console.log(
          `${row.at.padEnd(26)} ${row.kind.padEnd(11)} ${String(row.quantity).padStart(7)} -> ${String(row.balance).padStart(7)}  ${row.reference}`,
        );
      }
      console.log(`\npage ${page.page} of ${page.totalPages}, ${page.total} movements`);
      return 0;
    }

    case "ageing": {
      for (const row of ageing(store)) {
        console.log(
          `${row.sku.padEnd(12)} ${String(row.onHand).padStart(8)} ${String(row.daysSinceMovement).padStart(5)}d  ${row.bucket}`,
        );
      }
      return 0;
    }

    case "export": {
      const which = positional[0];
      if (which === "low") process.stdout.write(toCsv(lowStock(store, 1).rows));
      else if (which === "value") process.stdout.write(toCsv(valuation(store)?.rows ?? []));
      else if (which === "ageing") process.stdout.write(toCsv(ageing(store)));
      else {
        console.error(`Unknown report: ${which}. Try low, value or ageing.`);
        return 1;
      }
      return 0;
    }

    default:
      console.log(USAGE);
      return command === "help" ? 0 : 1;
  }
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  if (error instanceof ValidationError) {
    console.error(`${error.field}: ${error.message}`);
    process.exitCode = 2;
  } else {
    console.error(String(error instanceof Error ? error.message : error));
    process.exitCode = 1;
  }
}
