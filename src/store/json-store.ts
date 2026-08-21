/**
 * The database, which is a JSON file.
 *
 * It is a JSON file because the warehouse has four thousand SKUs and one user,
 * and every alternative was a server somebody would have to keep running. If
 * this ever grows a second concurrent writer it needs replacing, and the place
 * to start is `save()`, which happily clobbers whatever is on disk.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Database, Item, Movement, StockTake } from "../types.ts";

const EMPTY: Database = { items: [], movements: [], stockTakes: [] };

export class StoreError extends Error {
  readonly file: string;

  constructor(message: string, file: string) {
    super(message);
    this.name = "StoreError";
    this.file = file;
  }
}

export class JsonStore {
  private db: Database;
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
    this.db = load(file);
  }

  items(): Item[] {
    return this.db.items;
  }

  item(sku: string): Item | undefined {
    return this.db.items.find((i) => i.sku === sku);
  }

  movements(): Movement[] {
    return this.db.movements;
  }

  movementsFor(sku: string): Movement[] {
    return this.db.movements.filter((m) => m.sku === sku);
  }

  stockTakes(): StockTake[] {
    return this.db.stockTakes;
  }

  addItem(item: Item): void {
    if (this.item(item.sku)) {
      throw new StoreError(`sku ${item.sku} already exists`, this.file);
    }
    this.db.items.push(item);
  }

  addMovement(movement: Movement): void {
    this.db.movements.push(movement);
  }

  addStockTake(take: StockTake): void {
    this.db.stockTakes.push(take);
  }

  save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.db, null, 2) + "\n", "utf8");
  }
}

function load(file: string): Database {
  if (!existsSync(file)) return structuredClone(EMPTY);

  let raw: any;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new StoreError(
      `${file} is not valid JSON: ${error instanceof Error ? error.message : error}`,
      file,
    );
  }

  // Presence is not enough: an older file can carry `items: null`, and mapping
  // over that fails the same way with a worse message.
  if (!Array.isArray(raw.items) || !Array.isArray(raw.movements)) {
    throw new StoreError(`${file} is missing items or movements`, file);
  }

  return {
    items: raw.items.map(readItem),
    movements: raw.movements.map(readMovement),
    stockTakes: raw.stockTakes ?? [],
  };
}

function readItem(raw: any): Item {
  return {
    sku: raw.sku,
    name: raw.name,
    unit: raw.unit,
    unitCost: raw.unitCost,
    reorderLevel: raw.reorderLevel ?? 0,
    tags: raw.tags ?? [],
    bin: raw.bin,
    discontinued: raw.discontinued ?? false,
  };
}

function readMovement(raw: any): Movement {
  return {
    id: raw.id,
    sku: raw.sku,
    kind: raw.kind,
    quantity: raw.quantity,
    unitCost: raw.unitCost,
    at: raw.at,
    reference: raw.reference,
    note: raw.note,
  };
}
