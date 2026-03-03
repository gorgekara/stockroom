import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JsonStore } from "../../src/store/json-store.ts";
import type { Database, Item } from "../../src/types.ts";

const EMPTY: Database = { items: [], movements: [], stockTakes: [] };

/** A store backed by a throwaway file, so nothing in a test touches data/. */
export function tempStore(seed: Partial<Database> = {}): JsonStore {
  const dir = mkdtempSync(join(tmpdir(), "stockroom-"));
  const file = join(dir, "db.json");
  writeFileSync(file, JSON.stringify({ ...EMPTY, ...seed }), "utf8");
  return new JsonStore(file);
}

export const BOLT: Item = {
  sku: "BOLT-M8",
  name: "M8 hex bolt, 40mm",
  unit: "each",
  unitCost: 42,
  reorderLevel: 100,
  tags: ["fasteners"],
  bin: "A-04-2",
  discontinued: false,
};

export const ROPE: Item = {
  sku: "ROPE-12",
  name: "12mm polyester rope",
  unit: "metre",
  unitCost: 315,
  reorderLevel: 50,
  tags: ["rigging"],
  bin: "C-01-1",
  discontinued: false,
};

/** A store with the two standard items and nothing moved. */
export function storeWithItems(): JsonStore {
  return tempStore({ items: [structuredClone(BOLT), structuredClone(ROPE)] });
}
